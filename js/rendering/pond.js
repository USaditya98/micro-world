import * as THREE from 'three';
import { WATER_LEVEL } from '../config.js';
import { cellAt, inside } from '../world/grid.js';
import { ball, merge } from './models.js';
import { refine } from './close-up.js';
import { nearAndFar } from './near-far.js';
import { drawnLevel } from './bed.js';
import { surfaceHeight } from './terrain.js';
import { waterUniforms } from './water-light.js';
import { swayInWind } from './wind.js';
import { inWeather } from './wet.js';

const hash = (n) => { const s = Math.sin(n * 91.7 + 3.1) * 43758.5453; return s - Math.floor(s); };
const BUBBLES = 40;

function ribbons(color, tip) {
  const parts = [];
  for (const [x, z, height, lean] of [[0, 0, 1, 0.06], [0.1, 0.05, 0.78, -0.22], [-0.09, 0.06, 0.7, 0.26], [0.02, -0.1, 0.86, 0.12]]) {
    parts.push([new THREE.ConeGeometry(0.075, height, 3).scale(1, 1, 0.35).translate(0, height / 2, 0).rotateZ(lean), height > 0.8 ? tip : color, x, 0, z]);
  }
  return merge(parts);
}

// Weed leans to and fro in the water, whatever the wind is doing.
function swayInWater(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.waterTime = waterUniforms.waterTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float waterTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 root = instanceMatrix[3].xyz;
        transformed.x += 0.2 * position.y * sin(waterTime * 1.1 + root.x * 1.7 + position.y * 2.5);
        transformed.z += 0.14 * position.y * cos(waterTime * 0.9 + root.z * 1.9 + position.y * 2.0);`);
  };
  material.customProgramCacheKey = () => 'weed';
  return material;
}

const flat = () => inWeather(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
const WEED = { geometry: ribbons('#3f8f45', '#7fbf4f'), material: swayInWater(flat()) };
const STONE = { geometry: merge([[new THREE.DodecahedronGeometry(0.5, 0).scale(1, 0.62, 0.85), '#8b938c', 0, 0.1, 0]]), material: flat() };
const LILY = {
  geometry: merge([
    [new THREE.CylinderGeometry(0.2, 0.19, 0.018, 9, 1, false, 0.35, 5.6), '#5fa24a', 0, 0, 0],
    [new THREE.CylinderGeometry(0.13, 0.12, 0.018, 8, 1, false, 2.2, 5.6), '#79b657', 0.27, 0, 0.13],
    [ball(0.055, 1, 0.8, 1), '#f7dfe8', 0.02, 0.05, 0.02],
  ]),
  material: flat(),
};
const REED = {
  geometry: merge([[0, 0, 0.95, 0.05], [0.09, 0.05, 0.75, -0.12], [-0.08, 0.07, 0.82, 0.14], [0.03, -0.09, 0.66, 0.1]].flatMap(([x, z, height, lean], i) => [
    [new THREE.ConeGeometry(0.02, height, 3).translate(0, height / 2, 0).rotateZ(lean), '#7f9d4a', x, 0, z],
    ...(i < 2 ? [[new THREE.CylinderGeometry(0.03, 0.03, 0.15, 5).translate(0, height * 0.86, 0).rotateZ(lean), '#7a4d2c', x, 0, z]] : []),
  ])),
  material: swayInWind(flat(), 0.22),
};

// The same for someone who stands on the bank, made when it is first needed.
let fine = null;
function closeUps() {
  if (fine) return fine;
  const round = () => inWeather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));
  // A long leaf that bends over at its tip.
  const leaf = (long, turn, out, wide = 0.022) => {
    const strip = new THREE.PlaneGeometry(wide, long, 1, 7).translate(0, long / 2, 0), at = strip.getAttribute('position');
    for (let i = 0; i < at.count; i++) { const t = at.getY(i) / long; at.setXYZ(i, at.getX(i) * (1 - t ** 3), at.getY(i) - long * 0.3 * out * t ** 3, long * out * t * t * 0.7 + Math.abs(at.getX(i)) * 0.4); }
    return strip.rotateY(turn);
  };
  const reed = merge([
    ...[[0, 0, 0.95, 0.05], [0.09, 0.05, 0.78, -0.1], [-0.08, 0.07, 0.86, 0.12]].flatMap(([x, z, high, lean]) => [
      [new THREE.CylinderGeometry(0.0055, 0.009, high, 7, 1, true).translate(0, high / 2, 0).rotateZ(lean), '#8a9a4c', x, 0, z],
      [new THREE.CapsuleGeometry(0.024, 0.13, 5, 12).translate(0, high * 0.9, 0).rotateZ(lean), '#5a3820', x, 0, z],
      [new THREE.ConeGeometry(0.005, 0.12, 6).translate(0, high * 0.9 + 0.14, 0).rotateZ(lean), '#b09a5c', x, 0, z],
    ]),
    ...Array.from({ length: 13 }, (_, i) => [leaf(0.62 + hash(i) * 0.42, i * 2.4, 0.18 + hash(i + 9) * 0.5), ['#6f9140', '#86a34c', '#5d8038', '#a39a55'][i % 4], (hash(i + 3) - 0.5) * 0.17, 0, (hash(i + 5) - 0.5) * 0.17]),
  ]);
  const pad = (r, turn) => { const flat = new THREE.CylinderGeometry(r, r * 0.97, 0.01, 36, 1, false, turn, 5.95), at = flat.getAttribute('position'); for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) + (Math.hypot(at.getX(i), at.getZ(i)) / r) ** 4 * 0.012); return flat; };
  const petals = [[9, 0.075, 0.95, '#f3cfdd'], [8, 0.062, 0.6, '#f9e2ea'], [6, 0.05, 0.3, '#fdf2f5']].flatMap(([many, long, open, tint], ring) => Array.from({ length: many }, (_, i) => [new THREE.SphereGeometry(1, 8, 6).scale(0.017, long / 2, 0.006).translate(0, long / 2, 0).rotateX(open).rotateY((i / many) * 6.283 + ring * 0.3), tint, 0.02, 0.018, 0.02]));
  const lily = merge([[pad(0.2, 0.35), '#4f8f3f', 0, 0, 0], [pad(0.13, 2.2), '#6aa64a', 0.27, 0, 0.13], [pad(0.1, 4.1), '#5c9a45', -0.19, 0, 0.2], ...petals, [new THREE.SphereGeometry(0.014, 10, 8), '#e8b93a', 0.02, 0.035, 0.02]]);
  fine = { reed: { geometry: refine(reed, 0), material: swayInWind(round(), 0.22) }, lily: { geometry: refine(lily, 0), material: round() }, stone: { geometry: refine(STONE.geometry, 2), material: round() } };
  return fine;
}

// Everything that grows or lies in the water: weed, stones, lilies, reeds along
// the banks, and bubbles rising from the weed.
export function createPond(world) {
  const group = new THREE.Group();
  const weeds = [], stones = [], lilies = [], reeds = [];
  world.cells.forEach((cell, i) => {
    const cx = i % world.size, cy = Math.floor(i / world.size);
    if (!inside(world, cx, cy)) return;
    const place = (k) => {
      const x = cx + 0.15 + hash(i * 7 + k) * 0.7, y = cy + 0.15 + hash(i * 7 + k + 0.5) * 0.7;
      return { cell, x: x - world.size / 2, z: y - world.size / 2, h: surfaceHeight(world, x, y), turn: hash(i + k * 3.3) * 6.28, roll: hash(i * 3 + k * 1.7) };
    };
    if (cell.type === 'water') {
      const depth = WATER_LEVEL - cell.elevation;
      if (depth > 0.1) for (let k = 0; k < 2; k++) if (hash(i + k * 0.37) < 0.5) weeds.push(place(k));
      if (hash(i + 0.71) < 0.16) stones.push({ ...place(3), size: 0.22 + hash(i + 0.13) * 0.36 });
      // Lilies grow in loose patches near the banks.
      const patch = Math.sin(cx * 0.55 + world.seed % 7) * Math.sin(cy * 0.6 + world.seed % 5);
      if (depth > 0.08 && depth < 0.42 && patch > 0.35 && hash(i + 0.29) < 0.5) lilies.push({ ...place(4), size: 0.75 + hash(i + 0.9) * 0.5 });
    } else if (cell.type === 'sand' && hash(i + 0.53) < 0.4) {
      const beside = [[0, 1], [1, 0], [0, -1], [-1, 0]].some(([dx, dy]) => cellAt(world, cx + dx, cy + dy)?.type === 'water');
      if (beside) for (let k = 0; k < 2; k++) reeds.push({ ...place(5 + k), size: 0.75 + hash(i + k) * 0.45 });
    }
  });

  const dummy = new THREE.Object3D();
  const add = ({ geometry, material }, items, shadow) => {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, items.length));
    mesh.count = items.length;
    mesh.frustumCulled = false;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    items.forEach((item, i) => {
      dummy.position.set(item.x, item.y ?? item.h, item.z);
      dummy.rotation.y = item.turn;
      dummy.scale.setScalar(item.size ?? 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    group.add(mesh);
    return mesh;
  };
  const weed = add(WEED, weeds, false);
  const stone = add(STONE, stones, false);
  const lily = add(LILY, lilies.map((item) => ({ ...item, y: 0 })), false);
  const reed = add(REED, reeds, true);
  const both = [[reed, 'reed', 11], [lily, 'lily', 11], [stone, 'stone', 8]].map(([mesh, name, reach]) => { const split = nearAndFar(mesh); split.placed(); return { split, name, reach }; });
  // x, z: where someone stands who sees the water from close by. Nobody does without them.
  const closer = (x, z) => { for (const { split, name, reach } of both) if (x === undefined) split.nowhere(); else split.around(x, z, reach, closeUps()[name]); };

  // Weed is as tall as it has grown, but never breaks the surface.
  const update = () => {
    const surface = drawnLevel(world.water.level);
    weeds.forEach((item, i) => {
      const height = Math.min((0.15 + item.cell.algae * 0.55) * (0.7 + item.roll * 0.6), (surface - item.h) * 0.92);
      dummy.position.set(item.x, item.h, item.z);
      dummy.rotation.y = item.turn;
      dummy.scale.set(0.75, Math.max(0, height), 0.75);
      dummy.updateMatrix();
      weed.setMatrixAt(i, dummy.matrix);
    });
    weed.instanceMatrix.needsUpdate = true;
  };
  update();

  const spots = new Float32Array(BUBBLES * 3).fill(-99);
  const bubbles = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(spots, 3)),
    new THREE.PointsMaterial({ color: '#e6fbff', size: 0.055 }),
  );
  bubbles.frustumCulled = false;
  bubbles.visible = weeds.length > 0;
  group.add(bubbles);
  const rising = Array.from({ length: BUBBLES }, (_, i) => ({ from: null, y: 0, wait: 0.1 + (i / BUBBLES) * 6, drift: Math.random() * 6 }));
  let last = null;

  function animate(time) {
    const surface = waterUniforms.waterHeight.value;
    lily.position.y = surface + 0.012 + Math.sin(waterUniforms.waterTime.value * 1.3) * 0.004;
    const dt = last === null ? 0 : Math.max(0, Math.min(0.1, time - last));
    last = time;
    if (!dt || !weeds.length) return;
    rising.forEach((bubble, i) => {
      if (bubble.wait > 0) {
        bubble.wait -= dt;
        if (bubble.wait > 0) return;
        bubble.from = weeds[Math.floor(Math.random() * weeds.length)];
        bubble.y = bubble.from.h + 0.1;
      }
      bubble.y += dt * 0.22;
      if (bubble.y > surface - 0.02) {
        bubble.y = -99;
        bubble.wait = 1 + Math.random() * 5;
      }
      spots[i * 3] = bubble.from.x + Math.sin(bubble.y * 14 + bubble.drift) * 0.03;
      spots[i * 3 + 1] = bubble.y;
      spots[i * 3 + 2] = bubble.from.z;
    });
    bubbles.geometry.attributes.position.needsUpdate = true;
  }

  function dispose() {
    for (const mesh of group.children) if (mesh.isInstancedMesh) mesh.dispose();
    bubbles.geometry.dispose();
    bubbles.material.dispose();
  }
  // light: from 0 to 1. Bubbles would shine in the dark without it.
  const BUBBLE = bubbles.material.color.clone();
  const shade = (light) => bubbles.material.color.copy(BUBBLE).multiplyScalar(light);

  return { group, closer, update, animate, shade, dispose };
}
