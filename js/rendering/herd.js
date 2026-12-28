import * as THREE from 'three';
import { WATER_LEVEL } from '../config.js';
import { biomeOf } from '../data/biomes.js';
import { SPECIES } from '../data/species.js';
import { bodyOf } from '../simulation/soil.js';
import { isInside } from '../simulation/nests.js';
import { isAdult } from '../simulation/organism.js';
import { natureOf, oldness } from '../simulation/traits.js';
import { cellAt, isIce, isWet } from '../world/grid.js';
import { MODELS } from './home-models.js';
import { NATIVE_MODELS } from './native-models.js';
import { HEREDITY } from '../data/traits.js';
import { FOREST } from '../data/trees.js';
import { perchOf } from './trees.js';
import { surfaceHeight } from './terrain.js';
import { inWeather } from './wet.js';
import { waterUniforms } from './water-light.js';
import { PRINTS } from './tracks.js';

const hash = (text) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};

const FLYING_HEIGHT = 4.6;
// How quickly animals follow their route, change what they do, and turn, per second.
const FOLLOWS = 7, CHANGES = 6, TURNS = 9;
// States that look like another one.
const LOOKS = { alert: 'idle', sleep: 'rest', hide: 'rest', nurse: 'eat', build: 'eat', guard: 'hunt', swim: 'idle' };

// Old coats turn grey. A colour can only be multiplied, so each part gets the tint that
// takes its own average colour most of the way to grey.
function greyOf(geometry) {
  const colours = geometry.attributes.color, mean = [0, 0, 0];
  if (!colours) return new THREE.Color(1, 1, 1);
  for (let i = 0; i < colours.count; i++) for (let k = 0; k < 3; k++) mean[k] += colours.array[i * colours.itemSize + k] / colours.count;
  const grey = (mean[0] * 0.3 + mean[1] * 0.55 + mean[2] * 0.15) * 1.25 + 0.06;
  return new THREE.Color(...mean.map((v) => Math.min(3, grey / Math.max(0.02, v))));
}
const tint = new THREE.Color();

// Draws every animal. Each species has one rig that is posed for each animal in
// turn and copied into instanced meshes, so draw calls do not grow with numbers.
// onRun is told where a running animal's feet come down.
export function createHerd(world, tracks, { onRun }) {
  const group = new THREE.Group();
  const kinds = {};
  // Only the animals of the place that is shown.
  for (const id of biomeOf(world).animals) {
    const model = (MODELS[id] ?? NATIVE_MODELS[id])();
    // Room for the living plus bodies that are still decomposing.
    const capacity = SPECIES[id].maxPopulation * 2;
    const parts = [];
    model.root.traverse((node) => {
      if (!node.userData.geometry) return;
      const material = inWeather(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
      const mesh = new THREE.InstancedMesh(node.userData.geometry, material, capacity);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      group.add(mesh);
      parts.push({ node, mesh, grey: greyOf(node.userData.geometry) });
    });
    model.root.rotation.order = 'YXZ';
    kinds[id] = { model, parts, capacity, count: 0 };
  }

  const seen = new Map();
  let frame = 0, last = 0;

  // progress runs 0..1 across the last tick; time is seconds of running simulation.
  function update(world, progress, time) {
    frame += 1;
    const dt = Math.max(0, Math.min(0.1, time - last));
    last = time;
    for (const kind of Object.values(kinds)) kind.count = 0;
    for (const animal of world.organisms) {
      const kind = kinds[animal.speciesId];
      if (!kind) continue;
      if (kind.count < kind.capacity) place(world, animal, kind, progress, time, dt);
    }
    for (const kind of Object.values(kinds)) {
      for (const { mesh } of kind.parts) {
        mesh.count = kind.count;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }
    for (const [id, entry] of seen) if (entry.frame !== frame) seen.delete(id);
  }

  function place(world, animal, kind, progress, time, dt) {
    let entry = seen.get(animal.id);
    if (!entry) {
      const h = hash(animal.id);
      // A small personal offset keeps animals sharing a cell apart.
      entry = { nature: natureOf(animal), heading: h * 6.28, phase: h * 40, dx: Math.cos(h * 50) * 0.22, dy: Math.sin(h * 50) * 0.22, position: new THREE.Vector3(), lift: null, x: null, y: null, gait: h, pace: 0, pitch: 0, roll: 0, tread: 0, does: null };
      seen.set(animal.id, entry);
    }
    entry.frame = frame;

    const { trail } = animal;
    const legs = trail.length - 1;
    const along = Math.min(progress * legs, legs);
    const i = Math.min(Math.floor(along), Math.max(0, legs - 1));
    const stride = along - i;
    const a = trail[i], b = trail[Math.min(i + 1, legs)];
    const goalX = a.x + (b.x - a.x) * stride + 0.5 + entry.dx;
    const goalY = a.y + (b.y - a.y) * stride + 0.5 + entry.dy;
    const moving = legs > 0;
    const quick = Math.max(1, world.speed * 0.8);
    // Follows its route a little behind, which rounds the corners and lets it speed up
    // and slow down. Anything that was moved far away is simply there.
    const fresh = entry.x === null || Math.hypot(goalX - entry.x, goalY - entry.y) > 4;
    const pull = fresh ? 1 : 1 - Math.exp(-dt * FOLLOWS * quick);
    const dx = fresh ? 0 : (goalX - entry.x) * pull, dy = fresh ? 0 : (goalY - entry.y) * pull;
    if (fresh) { entry.x = goalX; entry.y = goalY; } else { entry.x += dx; entry.y += dy; }
    const { x, y } = entry;
    const went = Math.hypot(dx, dy);
    let turned = 0;
    if (dt > 0) {
      entry.pace += (went / dt / quick - entry.pace) * Math.min(1, dt * 12);
      if (animal.alive && entry.pace > 0.12 && went > 0) {
        const turn = Math.atan2(dx, dy) - entry.heading;
        turned = Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * TURNS * quick));
        entry.heading += turned;
      }
    }

    // Looks at whoever is walking by.
    if (animal.state === 'alert' && animal.alive && world.walker && !moving && dt > 0) {
      const turn = Math.atan2(world.walker.x - animal.x, world.walker.y - animal.y) - entry.heading;
      entry.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 5));
    }

    // Out of sight below ground.
    if (!moving && animal.alive && isInside(world, animal)) {
      entry.tread = 0;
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
    const running = moving && ['flee', 'hunt', 'protect', 'play', 'startled'].includes(animal.state);
    if (went > 0 && animal.alive && PRINTS[animal.speciesId]) {
      const { print } = entry;
      if (!print || Math.hypot(print.x - x, print.y - y) >= PRINTS[animal.speciesId].step) {
        if (tracks.marks(world, x, y)) tracks.add(world, animal.speciesId, x, y, ground, entry.heading);
        entry.print = { x, y };
        if (running) onRun(world, x, y, entry.position);
      }
    }
    let flying = false, afloat = false;
    if (SPECIES[animal.speciesId].swims) {
      const cell = cellAt(world, animal.x, animal.y);
      afloat = isWet(world, cell) || animal.state === 'swim';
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
    // How far it is into each thing it does. Changes take a moment.
    const state = LOOKS[animal.state] ?? animal.state;
    const still = state === 'eat' || state === 'drink';
    const walks = Math.min(1, Math.max(0, (entry.pace - 0.1) / 0.6));
    const now = { walk: walks, run: running ? 1 : 0, fly: flying ? 1 : 0, rest: state === 'rest' && !moving ? 1 : 0, down: still && !moving ? 1 : 0, eat: state === 'eat' && !moving ? 1 : 0, stalk: state === 'stalk' ? 1 : state === 'hunt' ? 0.4 : 0 };
    if (!animal.alive) for (const key of Object.keys(now)) now[key] = 0;
    entry.does ??= now;
    const change = 1 - Math.exp(-dt * CHANGES * quick);
    for (const key of Object.keys(now)) entry.does[key] += (now[key] - entry.does[key]) * change;
    const { does } = entry;
    entry.gait += went * model.cadence * (1 - does.run * 0.25);
    root.position.y += Math.sin(Math.PI * (entry.gait % 1)) * model.hop * (1 + does.run * 0.8) * does.walk * (1 - does.fly) * (afloat ? 0 : 1);
    // Walkers stand along the slope, and lean into a turn.
    let pitch = 0;
    if (!flying && !afloat && animal.alive && !entry.lift) {
      const ex = Math.sin(entry.heading) * 0.3, ey = Math.cos(entry.heading) * 0.3;
      pitch = -Math.atan((surfaceHeight(world, x + ex, y + ey) - surfaceHeight(world, x - ex, y - ey)) / 0.6) * 0.8;
      pitch = Math.max(-0.6, Math.min(0.6, pitch));
    }
    if (dt > 0) {
      entry.pitch += (pitch - entry.pitch) * (1 - Math.exp(-dt * 10 * quick));
      const lean = Math.max(-1, Math.min(1, turned / dt / quick / 6)) * (0.05 + 0.13 * does.run + 0.5 * does.fly);
      entry.roll += (-lean - entry.roll) * (1 - Math.exp(-dt * 6));
    }
    entry.tread = flying || afloat || entry.lift > 0.3 ? 0 : 0.14 + model.size * 0.24;
    // Bodies shrink into the ground as they fall apart.
    const left = animal.alive ? 1 : 0.45 + 0.55 * Math.min(1, animal.remains / bodyOf(animal));
    if (!animal.alive) root.position.y += 0.12 * model.size * left;
    root.rotation.set(animal.alive ? entry.pitch : 0, entry.heading, animal.alive ? entry.roll : Math.PI / 2);
    // No two are quite the same size or shade, and the old are a little thinner.
    const age = oldness(animal);
    const size = model.size * (0.45 + 0.55 * grown) * (1 + (entry.nature.size - 0.5) * 2 * HEREDITY.size) * left;
    root.scale.set(size * (1 - age * 0.12), size * (1 - age * 0.04), size);
    model.pose({ ...does, gait: entry.gait, antlered: animal.sex === 'male' && isAdult(animal) ? Math.min(1, 0.35 + 0.65 * (animal.age / SPECIES[animal.speciesId].maturity - 1)) : 0, time: time + entry.phase });
    root.updateMatrixWorld(true);
    const shade = 1 + (entry.nature.shade - 0.5) * 2 * HEREDITY.shade;
    for (const { node, mesh, grey } of kind.parts) {
      mesh.setMatrixAt(kind.count, node.matrixWorld);
      mesh.setColorAt(kind.count, tint.setRGB(1, 1, 1).lerp(grey, age * 0.75).multiplyScalar(shade));
    }
    kind.count += 1;
  }

  return { group, update, positionOf: (id) => seen.get(id)?.position ?? null,
    markerHeight: (id) => seen.get(id)?.markerAt ?? 0, entries: () => seen.entries(), walkers: () => seen.values() };
}
