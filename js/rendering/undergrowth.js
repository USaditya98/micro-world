import * as THREE from 'three';
import { biomeOf } from '../data/biomes.js';
import { seasonOf } from '../simulation/weather.js';
import { cellAt, isLand, isWet } from '../world/grid.js';
import { cellOf, leafMaterial, leafShadow } from './leaf-cards.js';
import { stony } from './stone.js';
import { dryness, steepness, surfaceHeight } from './terrain.js';
import { BARK_NOISE } from './bark.js';
import { inWeather } from './wet.js';
import { swayInWind } from './wind.js';

// What grows and lies on the forest floor around someone on foot: ferns, bushes, herbs, long
// grass, fallen logs, twigs, pebbles and dead leaves. It is only there during a walk, always in
// the same places, and no part of the world: nothing eats it, and it is never saved.
const REACH = 16, MOVED = 2.2;
const roll = (i, k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
const TURN = Math.PI * 2;
// Ferns need damp woods. Where the land is dry or cold, only grass, twigs and stones lie about.
const LUSH = { savanna: 0.12, australia: 0.3, tundra: 0.05, desert: 0, ghats: 1.25, amazon: 1.4 };

function shape(faces) {
  const data = { position: [], normal: [], uv: [] };
  for (const { at, uv, normal } of faces) for (const k of [0, 1, 2, 1, 3, 2]) {
    data.position.push(...at[k]); data.normal.push(...normal); data.uv.push(...uv[k]);
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, list] of Object.entries(data)) geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, name === 'uv' ? 2 : 3));
  return geometry;
}
const cut = (name, [u0, v0, u1, v1]) => { const { u, v, wide, high } = cellOf(name); return [[u0, v0], [u0, v1], [u1, v0], [u1, v1]].map(([x, y]) => [u + x * wide, v + y * high]); };

// Fronds in a ring, each arching up and out and hanging at its tip.
function fern(fronds = 8, steps = 4) {
  const faces = [];
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * TURN + roll(i, 1) * 0.5, long = 0.62 + roll(i, 2) * 0.24, rise = 0.85 + roll(i, 3) * 0.45, out = [Math.cos(a), Math.sin(a)], side = [-out[1], out[0]];
    const spine = (t) => [out[0] * long * (t * 0.95), long * (rise * t - 0.95 * t * t), out[1] * long * (t * 0.95)];
    for (let k = 0; k < steps; k++) for (const s of [-1, 1]) {
      const p = spine(k / steps), q = spine((k + 1) / steps), wide = 0.2 * long * 1.5, edge = ([x, y, z]) => [x + side[0] * wide * s, y - wide * 0.24, z + side[1] * wide * s];
      faces.push({ at: [p, edge(p), q, edge(q)], uv: cut('fern', [k / steps, 0.5, (k + 1) / steps, s < 0 ? 0 : 1]), normal: [out[0] * 0.3 + side[0] * s * 0.2, 0.9, out[1] * 0.3 + side[1] * s * 0.2] });
    }
  }
  return shape(faces);
}
// Upright pictures of blades that cross each other.
export function tuft(cards = 3, wide = 0.34, high = 0.42) {
  return shape(Array.from({ length: cards }, (_, i) => {
    const a = (i / cards) * Math.PI + 0.3, x = Math.cos(a) * wide, z = Math.sin(a) * wide, lean = (roll(i, 5) - 0.5) * 0.12;
    return { at: [[-x, 0, -z], [-x + lean, high, -z + lean], [x, 0, z], [x + lean, high, z + lean]], uv: cut('grass', [0, 1, 1, 0]), normal: [0, 1, 0] };
  }));
}
const herb = () => shape([0, 1, 2].map((i) => {
  const a = i * 2.1, r = 0.17, h = 0.035 + i * 0.03, x = Math.cos(a) * 0.09, z = Math.sin(a) * 0.09, tilt = 0.03;
  return { at: [[x - r, h + tilt, z - r], [x - r, h - tilt, z + r], [x + r, h + tilt, z - r], [x + r, h - tilt, z + r]], uv: cut('herb', [0, 0, 1, 1]), normal: [0, 1, 0] };
}));
function bush() {
  return shape(Array.from({ length: 34 }, (_, i) => {
    const up = 1 - ((i + 0.5) / 34) * 1.35, flat = Math.sqrt(Math.max(0, 1 - up * up)), a = i * 2.39996, out = new THREE.Vector3(Math.cos(a) * flat, up, Math.sin(a) * flat);
    const middle = [out.x * 0.33, 0.33 + out.y * 0.3, out.z * 0.33], lean = out.clone().add(new THREE.Vector3(roll(i, 1) - 0.5, roll(i, 2), roll(i, 3) - 0.5)).normalize();
    const one = new THREE.Vector3(roll(i, 4) - 0.5, roll(i, 5) - 0.5, roll(i, 6) - 0.5).cross(lean).normalize().multiplyScalar(0.24), two = one.clone().cross(lean);
    const put = (x, y) => [0, 1, 2].map((k) => middle[k] + one.getComponent(k) * x + two.getComponent(k) * y);
    return { at: [put(-1, -1), put(-1, 1), put(1, -1), put(1, 1)], uv: cut(i % 3 ? 'broad' : 'fine', [0, 0, 1, 1]), normal: [out.x, out.y * 0.8 + 0.4, out.z] };
  }));
}

const BARKED = '#6d5442';
// A round piece of wood along +X, bent through some points: [x, y, z, radius]. Its colours say
// where it is bark (white) and where it is cut or broken (tan).
export function wood(points, sides = 12) {
  const position = [], normal = [], color = [], uv = [];
  const ring = (i) => Array.from({ length: sides + 1 }, (_, k) => {
    const [x, y, z, r] = points[i], a = (k / sides) * TURN, uneven = 1 + 0.07 * Math.sin(k * 2.7 + i * 1.9);
    return { at: [x, y + Math.cos(a) * r * uneven, z + Math.sin(a) * r * uneven], n: [0, Math.cos(a), Math.sin(a)], uv: [a * r, x] };
  });
  const push = (v, tone, n) => { position.push(...v.at); normal.push(...(n ?? v.n)); color.push(...tone); uv.push(...v.uv); };
  for (let i = 1; i < points.length; i++) {
    const a = ring(i - 1), b = ring(i);
    for (let k = 0; k < sides; k++) for (const v of [a[k], a[k + 1], b[k], b[k], a[k + 1], b[k + 1]]) push(v, [1, 1, 1]);
  }
  for (const [i, face] of [[0, -1], [points.length - 1, 1]]) {
    const [x, y, z] = points[i], middle = { at: [x + face * 0.012, y, z], uv: [0, 0] }, rim = ring(i);
    for (let k = 0; k < sides; k++) for (const v of face > 0 ? [middle, rim[k], rim[k + 1]] : [middle, rim[k + 1], rim[k]]) push(v, [2.1, 1.75, 1.3], [face, 0, 0]);
  }
  return { position, normal, color, uv };
}
export function joined(parts) {
  const geometry = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color', 'uv']) geometry.setAttribute(name, new THREE.Float32BufferAttribute(parts.flatMap((part) => part[name]), name === 'uv' ? 2 : 3));
  return geometry;
}
export const turned = (part, turn) => {
  const v = new THREE.Vector3();
  for (const name of ['position', 'normal']) for (let i = 0; i < part[name].length; i += 3) v.fromArray(part[name], i).applyMatrix4(name === 'normal' ? new THREE.Matrix4().extractRotation(turn) : turn).toArray(part[name], i);
  return part;
};
export const place = (x, y, z, rx, ry, rz) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);
const log = () => joined([
  wood([[-1.05, 0.13, 0, 0.17], [-0.6, 0.12, 0.02, 0.175], [0, 0.13, -0.02, 0.16], [0.55, 0.12, 0, 0.15], [1.1, 0.11, 0.03, 0.13]]),
  turned(wood([[0, 0, 0, 0.055], [0.2, 0.01, 0, 0.045], [0.4, 0.03, 0, 0.03]], 8), place(-0.35, 0.22, 0.02, 0, 0.3, 1.05)),
  turned(wood([[0, 0, 0, 0.045], [0.24, 0, 0, 0.028]], 7), place(0.45, 0.16, 0.08, 0.2, -1.2, 0.5)),
]);
const twig = () => joined([
  wood([[-0.26, 0.012, 0, 0.011], [0, 0.02, 0.02, 0.01], [0.28, 0.014, -0.02, 0.005]], 5),
  turned(wood([[0, 0, 0, 0.007], [0.17, 0, 0, 0.003]], 4), place(0.02, 0.02, 0.02, 0, 0.75, 0.06)),
  turned(wood([[0, 0, 0, 0.006], [0.12, 0, 0, 0.003]], 4), place(-0.1, 0.016, 0.01, 0, -0.8, 0.08)),
]);
// Bark that lies down: moss gathers on its upper side.
export function woody() {
  const material = inWeather(new THREE.MeshStandardMaterial({ color: BARKED, vertexColors: true, roughness: 1 }));
  const weather = material.onBeforeCompile;
  material.onBeforeCompile = (shader) => {
    weather(shader);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGrain;\nvarying vec3 vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrain = uv;\nvUp = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vGrain;\nvarying vec3 vUp;${BARK_NOISE}\nfloat plates = 1.0;`)
      .replace('#include <color_fragment>', `float isBark = 1.0 - smoothstep(1.02, 1.25, vColor.r);
        #include <color_fragment>
        plates = mix(0.8 + 0.2 * barkNoise(vGrain * 60.0), barkAt(vGrain), isBark);
        diffuseColor.rgb *= mix(vec3(0.4, 0.36, 0.32), vec3(1.15), plates);
        float mossy = isBark * smoothstep(0.35, 0.7, vUp.y * 0.55 + barkNoise(vAir.xz * 3.5) * 0.55 - 0.12);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.2, 0.05) * (0.7 + 0.6 * barkNoise(vGrain * 40.0)), mossy * 0.75);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 across = dFdx(-vViewPosition), down = dFdy(-vViewPosition), r1 = cross(down, normal), r2 = cross(normal, across);
        float size = dot(across, r1);
        normal = normalize(abs(size) * normal - sign(size) * (dFdx(plates) * r1 + dFdy(plates) * r2) * 0.018);`);
  };
  material.customProgramCacheKey = () => 'woody';
  return material;
}

function toadstool() {
  const cap = new THREE.LatheGeometry([[0.001, 0.2], [0.045, 0.195], [0.085, 0.165], [0.1, 0.128], [0.094, 0.118], [0.03, 0.128]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 14);
  const foot = new THREE.LatheGeometry([[0.028, 0], [0.02, 0.05], [0.018, 0.13]].map(([x, y]) => new THREE.Vector2(x, y)), 9);
  const paint = (geometry, tint) => { const c = new THREE.Color(), list = [], at = geometry.getAttribute('position'); for (let i = 0; i < at.count; i++) list.push(...c.set(tint(at.getY(i))).toArray()); return geometry.setAttribute('color', new THREE.Float32BufferAttribute(list, 3)); };
  return [paint(cap, (y) => (y < 0.127 ? '#d9c6a0' : y > 0.18 ? '#c98048' : '#b0592c')), paint(foot, () => '#e4d8bd')];
}

// Each thing that can stand or lie about: its shape, how many at most, and what throws shade.
const DETAIL = globalThis.matchMedia?.('(pointer: coarse)').matches ? 0.5 : 1;
let shapes = null;
function kindsOfThings() {
  if (shapes) return shapes;
  const plant = (flex) => swayInWind(leafMaterial(), flex, { low: true, cut: true }), shade = (flex) => swayInWind(leafShadow(), flex, { low: true });
  const bark = woody(), stone = stony(new THREE.MeshStandardMaterial({ roughness: 1 }), 5);
  const dead = inWeather(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 }));
  const [cap, foot] = toadstool(), fungus = inWeather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }));
  shapes = {
    fern: { geometry: fern(), material: plant(0.5), shadow: shade(0.5), most: 700 },
    bush: { geometry: bush(), material: plant(0.25), shadow: shade(0.25), most: 220 },
    grass: { geometry: tuft(3, 0.27, 0.5), material: plant(1.1), most: 1500 },
    herb: { geometry: herb(), material: plant(0.2), most: 900 },
    log: { geometry: log(), material: bark, shadow: true, most: 60 },
    twig: { geometry: twig(), material: bark, most: 500 },
    stone: { geometry: new THREE.IcosahedronGeometry(0.075, 2).scale(1.15, 0.62, 0.9), material: stone, shadow: true, most: 800 },
    leaf: { geometry: new THREE.CircleGeometry(0.046, 6).scale(1, 0.58, 1).rotateX(-Math.PI / 2), material: dead, most: 2600 },
    cap: { geometry: cap, material: fungus, shadow: true, most: 160 }, foot: { geometry: foot, material: fungus, most: 160 },
  };
  // Dead leaves curl a little.
  const { geometry } = shapes.leaf, at = geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) at.setY(i, 0.012 + Math.abs(at.getX(i)) * 0.35);
  geometry.computeVertexNormals();
  return shapes;
}

const GREEN = { fern: ['#7fa945', '#6d9a3f'], bush: ['#6f9444', '#587d38'], grass: ['#8fb14f', '#a3b85c'], herb: ['#6f9d45', '#86ad52'] };
const DEAD = ['#8a5a30', '#a8743c', '#6f4a2c', '#b98a4a', '#94683a'].map((hex) => new THREE.Color(hex));
const PEBBLE = new THREE.Color('#8f918b');
const TURNED = new THREE.Color('#a98645'), STRAW = new THREE.Color('#c9b06a'), SNOW = new THREE.Color('#eef4f7');

export function createUndergrowth() {
  const group = new THREE.Group();
  group.visible = false;
  let world = null, wooded = null, trail = null, meshes = null, from = null, logs = [];
  const dummy = new THREE.Object3D(), color = new THREE.Color(), tones = {};

  function prepare() {
    meshes = {};
    for (const [name, { geometry, material, shadow, most }] of Object.entries(kindsOfThings())) {
      const mesh = new THREE.InstancedMesh(geometry, material, Math.ceil(most * DETAIL));
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count * 3).fill(1), 3);
      mesh.receiveShadow = true;
      mesh.castShadow = Boolean(shadow);
      if (shadow?.isMaterial) mesh.customDepthMaterial = shadow;
      mesh.frustumCulled = false;
      group.add(mesh);
      meshes[name] = mesh;
    }
  }

  // Logs lie beside living trees, where hardly anyone walks.
  function findLogs() {
    logs = [];
    world.cells.forEach((cell, i) => {
      if (!cell.tree || cell.tree.growth < 0.5 || !isLand(world, i) || wooded[i] < 0.2 || roll(i, 41) > 0.075) return;
      const x = (i % world.size) + 0.5, y = Math.floor(i / world.size) + 0.5;
      // The side with the most level ground that is free of trees and paths.
      let best = null;
      for (let k = 0; k < 8; k++) {
        const turn = (k / 8) * Math.PI + roll(i, 42), side = turn + Math.PI / 2, size = 0.85 + roll(i, 43) * 0.5;
        const cx = x + Math.cos(side) * 0.62, cy = y + Math.sin(side) * 0.62;
        const spots = [-1, -0.5, 0, 0.5, 1].map((t) => [cx + Math.cos(turn) * t * size, cy + Math.sin(turn) * t * size]);
        if (spots.some(([px, py]) => { const at = cellAt(world, Math.floor(px), Math.floor(py)); return !at || at.type !== 'soil' || trail.at(px, py) > 0.05 || (at.tree && at !== cell && at.tree.growth > 0.2); })) continue;
        const h = spots.map(([px, py]) => surfaceHeight(world, px, py)), bent = Math.abs(h[2] - (h[0] + h[4]) / 2) + Math.abs(h[1] - h[3]) * 0.1;
        if (bent < 0.12 && !(bent >= best?.bent)) best = { bent, x: cx, y: cy, turn, size, h: h[2], tilt: Math.atan2(h[4] - h[0], 2 * size), spots };
      }
      if (best) logs.push({ ...best, i });
    });
  }

  // path: where people walk, and nothing grows.
  function build(next, path) {
    world = next;
    trail = path;
    from = null;
    if (!meshes) prepare();
    const { size, cells } = world;
    wooded = new Float32Array(cells.length);
    cells.forEach((cell, i) => {
      if (!cell.tree || cell.tree.growth < 0.3) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const x = (i % size) + dx, y = Math.floor(i / size) + dy;
        if (x >= 0 && y >= 0 && x < size && y < size) wooded[y * size + x] = Math.min(1, wooded[y * size + x] + 0.13 / (1 + Math.hypot(dx, dy) * 0.5));
      }
    });
    findLogs();
  }

  function paint() {
    const { weather } = world, season = seasonOf(world.clock.day, world).id, dry = dryness(weather), snow = weather.snow;
    for (const [name, pair] of Object.entries(GREEN)) tones[name] = pair.map((hex) => new THREE.Color(hex).lerp(TURNED, season === 'autumn' ? 0.4 : season === 'winter' ? 0.55 : 0).lerp(STRAW, dry * 0.7).lerp(SNOW, snow * 0.65));
  }

  // Puts everything around x, y in its place, once they have moved on a little.
  function follow(x, y, force = false) {
    if (!world || (!force && from && Math.hypot(x - from.x, y - from.y) < MOVED && from.tick === world.clock.tick)) return;
    from = { x, y, tick: world.clock.tick };
    paint();
    const reach = REACH * (DETAIL < 1 ? 0.62 : 1), counts = Object.fromEntries(Object.keys(meshes).map((name) => [name, 0]));
    const lush = LUSH[world.biome] ?? 1, half = world.size / 2, buried = world.weather.snow;
    const put = (name, px, py, size, turn, tint, { lift = 0, tilt = 0, roll: over = 0, tall = 1, h = null } = {}) => {
      const mesh = meshes[name], k = counts[name];
      if (k >= mesh.instanceMatrix.count) return;
      // Things grow out of the ground at the edge of what is shown, instead of popping up.
      const far = Math.hypot(px - x, py - y), shown = Math.min(1, (reach - far) / 3);
      if (shown <= 0.02) return;
      dummy.position.set(px - half, (h ?? surfaceHeight(world, px, py)) + lift, py - half);
      dummy.rotation.set(over, turn, tilt, 'YXZ');
      dummy.scale.set(size * shown, size * tall * shown, size * shown);
      dummy.updateMatrix();
      mesh.setMatrixAt(k, dummy.matrix);
      mesh.setColorAt(k, tint);
      counts[name] = k + 1;
    };
    const green = (name, seed) => color.copy(tones[name][0]).lerp(tones[name][1], roll(seed, 31)).multiplyScalar(0.8 + roll(seed, 32) * 0.4);
    for (let cy = Math.floor(y - reach); cy <= y + reach; cy++) for (let cx = Math.floor(x - reach); cx <= x + reach; cx++) {
      const cell = cellAt(world, cx, cy);
      if (!cell || isWet(world, cell)) continue;
      const i = cy * world.size + cx, woods = wooded[i], growing = cell.type === 'soil' ? Math.max(0, 1 - (cell.ash ?? 0) * 2) * (1 - Math.min(1, buried * 1.2)) : 0, damp = Math.min(1.2, 0.35 + cell.moisture);
      const spread = (many, seed, act) => {
        const count = Math.floor(many + roll(i, seed));
        for (let k = 0; k < count; k++) {
          const px = cx + roll(i + k * 0.37, seed + 1), py = cy + roll(i + k * 0.53, seed + 2), path = trail.at(px, py);
          act(px, py, i * 7.3 + k * 1.7 + seed, path);
        }
      };
      if (growing > 0.05) {
        spread(woods * damp * lush * growing * 1.7, 1, (px, py, seed, path) => { if (path < 0.08) put('fern', px, py, 0.5 + roll(seed, 4) * 0.55, roll(seed, 5) * TURN, green('fern', seed)); });
        spread(lush * growing * (woods > 0.1 && woods < 0.85 ? 0.075 : 0.012), 5, (px, py, seed, path) => { if (path < 0.02 && !cell.tree) put('bush', px, py, 0.5 + roll(seed, 4) * 0.5, roll(seed, 5) * TURN, green('bush', seed), { tall: 0.8 + roll(seed, 6) * 0.4 }); });
        spread(cell.grass * growing * 1.6, 9, (px, py, seed, path) => { if (path < 0.25) put('grass', px, py, 0.42 + roll(seed, 4) * 0.5 * (0.5 + cell.grass * 0.5), roll(seed, 5) * TURN, green('grass', seed)); });
        spread(damp * growing * (0.35 + woods * 0.9) * Math.min(1, lush + 0.2), 13, (px, py, seed, path) => { if (path < 0.5) put('herb', px, py, 0.7 + roll(seed, 4) * 0.8, roll(seed, 5) * TURN, green('herb', seed)); });
      }
      // Nothing stays lying on a steep slope.
      const lies = Math.min(1, Math.max(0, 1.9 - steepness(world, cx, cy) * 1.3));
      if (buried < 0.5) {
        spread(woods * 0.75 * lies, 17, (px, py, seed) => put('twig', px, py, 0.6 + roll(seed, 4) * 0.9, roll(seed, 5) * TURN, color.setScalar(0.75 + roll(seed, 6) * 0.4), { lift: 0.004 }));
        spread(woods * 2.6 + Math.min(2, (cell.litter ?? 0) * 8), 21, (px, py, seed) => put('leaf', px, py, 0.8 + roll(seed, 4) * 0.8, roll(seed, 5) * TURN, color.copy(DEAD[Math.floor(roll(seed, 6) * DEAD.length)]), { tilt: (roll(seed, 7) - 0.5) * 0.5, roll: (roll(seed, 8) - 0.5) * 0.5 }));
      }
      const path = trail.at(cx + 0.5, cy + 0.5);
      spread((cell.type === 'rock' ? 1.6 : cell.type === 'sand' ? 0.7 : 0.28 + path * 1.8) * lies, 25, (px, py, seed) => put('stone', px, py, 0.35 + roll(seed, 4) ** 3 * 1.7, roll(seed, 5) * TURN, color.copy(PEBBLE).lerp(DEAD[2], roll(seed, 6) * 0.35).lerp(SNOW, buried * 0.7), { tilt: (roll(seed, 7) - 0.5) * 0.5 }));
    }
    for (const it of logs) {
      put('log', it.x, it.y, it.size, -it.turn, color.setScalar(0.85 + roll(it.i, 44) * 0.3).lerp(SNOW, buried * 0.7), { h: it.h - 0.02, tilt: it.tilt });
      if (buried < 0.3) for (let k = 0; k < 4; k++) {
        const t = (roll(it.i, 50 + k) - 0.5) * 1.6 * it.size, away = (roll(it.i, 60 + k) < 0.5 ? -1 : 1) * (0.24 + roll(it.i, 70 + k) * 0.12), size = 0.45 + roll(it.i, 80 + k) * 0.6;
        for (const part of ['cap', 'foot']) put(part, it.x + Math.cos(it.turn) * t - Math.sin(it.turn) * away, it.y + Math.sin(it.turn) * t + Math.cos(it.turn) * away, size, k, color.setScalar(1), { lift: -0.01 });
      }
    }
    for (const [name, mesh] of Object.entries(meshes)) {
      mesh.count = counts[name];
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
  }

  return {
    group, build, follow,
    // Places that a log takes up, so that nobody walks through it.
    blocks: () => logs.flatMap(({ spots }) => spots.map(([x, y]) => ({ x, y, r: 0.12, h: 0 }))),
  };
}
