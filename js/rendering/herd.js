import * as THREE from 'three';
import { SPECIES } from '../data/species.js';
import { MODELS } from './models.js';
import { surfaceHeight } from './terrain.js';

const hash = (text) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};

// Draws every animal. Each species has one rig that is posed for each animal in
// turn and copied into instanced meshes, so draw calls do not grow with numbers.
export function createHerd() {
  const group = new THREE.Group();
  const kinds = {};
  for (const id of Object.keys(SPECIES)) {
    const model = MODELS[id]();
    // Room for the living plus remains that have not faded yet.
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
      entry = { heading: h * 6.28, phase: h * 40, dx: Math.cos(h * 50) * 0.22, dy: Math.sin(h * 50) * 0.22, position: new THREE.Vector3() };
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

    const { model } = kind;
    const { root } = model;
    const grown = Math.min(1, animal.age / SPECIES[animal.speciesId].maturity);
    const ground = surfaceHeight(world, x, y);
    entry.position.set(x - world.size / 2, ground, y - world.size / 2);
    root.position.copy(entry.position);
    root.position.y += moving ? Math.sin(Math.PI * stride) * model.hop : 0;
    if (!animal.alive) root.position.y += 0.15;
    root.rotation.set(0, entry.heading, animal.alive ? 0 : Math.PI / 2);
    root.scale.setScalar(model.size * (0.45 + 0.55 * grown));
    model.pose({ state: animal.state, moving, stride, time: time + entry.phase });
    root.updateMatrixWorld(true);
    for (const { node, mesh } of kind.parts) mesh.setMatrixAt(kind.count, node.matrixWorld);
    kind.count += 1;
  }

  return { group, update, positionOf: (id) => seen.get(id)?.position ?? null, entries: () => seen.entries() };
}
