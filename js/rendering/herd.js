import * as THREE from 'three';
import { WATER_LEVEL } from '../config.js';
import { SPECIES } from '../data/species.js';
import { bodyOf } from '../simulation/soil.js';
import { isInside } from '../simulation/nests.js';
import { isAdult } from '../simulation/organism.js';
import { cellAt, isIce, isWet } from '../world/grid.js';
import { MODELS } from './models.js';
import { FOREST } from '../data/trees.js';
import { perchOf } from './trees.js';
import { surfaceHeight } from './terrain.js';
import { waterUniforms } from './water-light.js';
import { PRINTS } from './tracks.js';

const hash = (text) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};

const FLYING_HEIGHT = 4.6;
// States that look like another one.
const LOOKS = { sleep: 'rest', hide: 'rest', nurse: 'eat', build: 'eat', guard: 'hunt', swim: 'idle' };

// Draws every animal. Each species has one rig that is posed for each animal in
// turn and copied into instanced meshes, so draw calls do not grow with numbers.
export function createHerd(tracks) {
  const group = new THREE.Group();
  const kinds = {};
  for (const id of Object.keys(SPECIES)) {
    const model = MODELS[id]();
    // Room for the living plus bodies that are still decomposing.
    const capacity = SPECIES[id].maxPopulation * 2;
    const parts = [];
    model.root.traverse((node) => {
      if (!node.userData.geometry) return;
      const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 });
      const mesh = new THREE.InstancedMesh(node.userData.geometry, material, capacity);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      group.add(mesh);
      parts.push({ node, mesh });
    });
    kinds[id] = { model, parts, capacity, count: 0 };
  }

  const seen = new Map();
  let frame = 0;

  // progress runs 0..1 across the last tick; time is seconds of running simulation.
  function update(world, progress, time) {
    frame += 1;
    for (const kind of Object.values(kinds)) kind.count = 0;
    for (const animal of world.organisms) {
      const kind = kinds[animal.speciesId];
      if (kind.count < kind.capacity) place(world, animal, kind, progress, time);
    }
    for (const kind of Object.values(kinds)) {
      for (const { mesh } of kind.parts) {
        mesh.count = kind.count;
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    for (const [id, entry] of seen) if (entry.frame !== frame) seen.delete(id);
  }

  function place(world, animal, kind, progress, time) {
    let entry = seen.get(animal.id);
    if (!entry) {
      const h = hash(animal.id);
      // A small personal offset keeps animals sharing a cell apart.
      entry = { heading: h * 6.28, phase: h * 40, dx: Math.cos(h * 50) * 0.22, dy: Math.sin(h * 50) * 0.22, position: new THREE.Vector3(), lift: null };
      seen.set(animal.id, entry);
    }
    entry.frame = frame;

    const { trail } = animal;
    const legs = trail.length - 1;
    const along = Math.min(progress * legs, legs);
    const i = Math.min(Math.floor(along), Math.max(0, legs - 1));
    const stride = along - i;
    const a = trail[i], b = trail[Math.min(i + 1, legs)];
    const x = a.x + (b.x - a.x) * stride + 0.5 + entry.dx;
    const y = a.y + (b.y - a.y) * stride + 0.5 + entry.dy;
    const moving = legs > 0;
    if (moving) {
      const turn = Math.atan2(b.x - a.x, b.y - a.y) - entry.heading;
      entry.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.25;
    }

    // Out of sight below ground.
    if (!moving && animal.alive && isInside(world, animal)) {
      entry.position.set(x - world.size / 2, surfaceHeight(world, x, y), y - world.size / 2);
      entry.markerAt = 0.7;
      return;
    }

    const { model } = kind;
    const { root } = model;
    const grown = Math.min(1, animal.age / SPECIES[animal.speciesId].maturity);
    let ground = surfaceHeight(world, x, y);
    // Standing on the ice rather than the lake bed.
    if (world.water.frozen && isIce(world, Math.floor(x), Math.floor(y))) ground = Math.max(ground, waterUniforms.waterHeight.value);
    if (moving && animal.alive && PRINTS[animal.speciesId] && tracks.deep(world)) {
      const { print } = entry;
      if (!print || Math.hypot(print.x - x, print.y - y) >= PRINTS[animal.speciesId].step) {
        tracks.add(world, animal.speciesId, x, y, ground, entry.heading);
        entry.print = { x, y };
      }
    }
    let flying = false;
    if (SPECIES[animal.speciesId].swims) {
      const cell = cellAt(world, animal.x, animal.y);
      const afloat = isWet(world, cell) || animal.state === 'swim';
      flying = animal.alive && moving && animal.state !== 'swim';
      if (afloat && !flying) ground = Math.max(ground, (cell?.river ?? waterUniforms.waterHeight.value) - (world.water.frozen ? 0 : 0.06));
      const lift = flying ? FLYING_HEIGHT * 0.45 : 0;
      entry.lift = entry.lift === null ? lift : entry.lift + (lift - entry.lift) * 0.08;
      ground = Math.max(ground, WATER_LEVEL) + entry.lift;
    } else if (SPECIES[animal.speciesId].flies) {
      // Crossing a gap between pieces of land counts as open water.
      const { tree, type } = cellAt(world, animal.x, animal.y) ?? { tree: null, type: 'water' };
      flying = animal.alive && (moving || (type === 'water' && !tree));
      const perch = tree?.growth >= FOREST.blocks && animal.alive && animal.state !== 'eat' ? perchOf(tree) : 0;
      const lift = flying ? FLYING_HEIGHT : perch;
      // Birds climb and settle smoothly instead of jumping between heights.
      entry.lift = entry.lift === null ? lift : entry.lift + (lift - entry.lift) * 0.08;
      ground = Math.max(ground, WATER_LEVEL) + entry.lift;
    }
    entry.position.set(x - world.size / 2, ground, y - world.size / 2);
    entry.markerAt = model.markerAt;
    root.position.copy(entry.position);
    root.position.y += moving ? Math.sin(Math.PI * stride) * model.hop : 0;
    // Bodies shrink into the ground as they fall apart.
    const left = animal.alive ? 1 : 0.45 + 0.55 * Math.min(1, animal.remains / bodyOf(animal));
    if (!animal.alive) root.position.y += 0.12 * model.size * left;
    root.rotation.set(0, entry.heading, animal.alive ? 0 : Math.PI / 2);
    root.scale.setScalar(model.size * (0.45 + 0.55 * grown) * left);
    model.pose({ state: LOOKS[animal.state] ?? animal.state, moving, stride, flying, antlered: animal.sex === 'male' && isAdult(animal), time: time + entry.phase });
    root.updateMatrixWorld(true);
    for (const { node, mesh } of kind.parts) mesh.setMatrixAt(kind.count, node.matrixWorld);
    kind.count += 1;
  }

  return { group, update, positionOf: (id) => seen.get(id)?.position ?? null,
    markerHeight: (id) => seen.get(id)?.markerAt ?? 0, entries: () => seen.entries() };
}
