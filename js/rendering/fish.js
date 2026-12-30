import * as THREE from 'three';
import { biomeOf } from '../data/biomes.js';
import { FISH } from '../data/fish.js';
import { ball, merge } from './models.js';
import { NATIVE_FISH_LOOKS } from './native-colours.js';
import { surfaceHeight } from './terrain.js';
import { cellAt, isWet } from '../world/grid.js';
import { waterUniforms } from './water-light.js';

const CAPACITY = 220;
// Seconds between leaps, a little less often than this many fish would make them.
const LEAP_EVERY = [3, 9];
const LEAP_SECONDS = 0.95;
const fin = (width, height, length) => new THREE.ConeGeometry(0.5, 1, 4).rotateY(Math.PI / 4).scale(width, height, length);
const tail = (size) => new THREE.ConeGeometry(0.5, 1, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2).scale(0.08, size, size * 0.9);
const eyes = (x, y, z) => [-1, 1].map((s) => [new THREE.IcosahedronGeometry(0.035, 0), '#1b1a1c', s * x, y, z]);

// Each fish is one unit long and faces +Z.
// Relatives of these that live elsewhere are in native-colours.js.
const MODELS = {
  minnow: {
    size: 0.33,
    tints: ['#ffffff', '#cfe9ff', '#e8ffe9'],
    parts: () => [
      [ball(0.4, 0.3, 0.42, 1), '#b9d3dc', 0, 0, 0.08],
      [ball(0.34, 0.32, 0.26, 0.95), '#f4f7f2', 0, -0.05, 0.08],
      [ball(0.3, 0.2, 0.2, 1.1), '#4b8fa6', 0, 0.1, 0.02],
      [tail(0.34), '#7fb2c0', 0, 0, -0.42],
      ...eyes(0.09, 0.04, 0.32),
    ],
  },
  carp: {
    size: 0.64,
    tints: ['#ffffff', '#ffd9b0', '#ffb48a', '#fff0d8'],
    parts: () => [
      [ball(0.4, 0.44, 0.52, 1), '#f08a3c', 0, 0, 0.08],
      [ball(0.3, 0.46, 0.4, 0.8), '#fff1e0', 0, -0.05, 0.22],
      [ball(0.2, 0.62, 0.5, 0.9), '#fff6ea', 0, 0.12, -0.08],
      [fin(0.05, 0.2, 0.36), '#e0672c', 0, 0.25, 0.04],
      [tail(0.4), '#f6a35c', 0, 0, -0.44],
      ...[-1, 1].map((s) => [fin(0.05, 0.22, 0.14).rotateZ(s * 1.9), '#f6a35c', s * 0.2, -0.1, 0.2]),
      ...eyes(0.13, 0.05, 0.36),
    ],
  },
  perch: {
    size: 0.54,
    tints: ['#ffffff', '#e6f2c8'],
    parts: () => [
      [ball(0.4, 0.36, 0.52, 1), '#93a548', 0, 0, 0.08],
      [ball(0.33, 0.36, 0.34, 1), '#eee7b8', 0, -0.08, 0.1],
      ...[-0.16, 0.02, 0.2].map((z) => [ball(0.19, 0.72 - Math.abs(z), 1, 0.2), '#3f5426', 0, 0.03, z]),
      [fin(0.05, 0.24, 0.42), '#54662f', 0, 0.24, 0.05],
      [tail(0.36), '#dd5a35', 0, 0, -0.43],
      ...[-1, 1].map((s) => [fin(0.05, 0.18, 0.13).rotateZ(s * 2.1), '#dd5a35', s * 0.15, -0.15, 0.15]),
      ...eyes(0.11, 0.05, 0.36),
    ],
  },
};

const lookOf = (id) => {
  const look = NATIVE_FISH_LOOKS[id];
  if (!look) return { ...MODELS[id], parts: MODELS[id].parts() };
  const { like, colours, body = [1, 1, 1], whiskers } = look;
  const model = MODELS[like], used = [];
  const parts = model.parts().map(([geometry, hex, x, y, z]) => {
    if (hex !== '#1b1a1c' && !used.includes(hex)) used.push(hex);
    return [geometry.scale(...body), hex === '#1b1a1c' ? hex : colours[used.indexOf(hex)], x * body[0], y * body[1], z * body[2]];
  });
  if (whiskers) for (const s of [-1, 1]) for (const turn of [0.5, 1]) parts.push([new THREE.CylinderGeometry(0.008, 0.012, 0.24, 3).rotateZ(-s * turn).rotateX(0.5), colours[0], s * 0.13, -0.08 * body[1], 0.4 * body[2]]);
  return { size: look.size ?? model.size, tints: ['#ffffff', '#f2f2ea', '#e6ecec'], parts };
};

// Bends the body from side to side, more towards the tail, on the graphics card.
function swimming() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.55 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 swim; // phase, strength, turn')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float back = 0.5 - position.z;
        transformed.x += sin(swim.x + position.z * 4.0) * swim.y * back * back + swim.z * back * back;`);
  };
  material.customProgramCacheKey = () => 'fish';
  return material;
}

const hash = (text, salt) => {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  return (Math.imul(h, 2246822519) >>> 0) / 4294967296;
};

// One fish on its own, for pictures.
export const fishShape = (id) => merge(lookOf(id).parts);

export function createFishView({ onSplash }) {
  const group = new THREE.Group();
  let kinds = {};
  const add = (id) => {
    const { size, tints, parts } = lookOf(id);
    const geometry = merge(parts);
    const swim = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('swim', swim);
    const mesh = new THREE.InstancedMesh(geometry, swimming(), CAPACITY);
    mesh.setColorAt(0, new THREE.Color());
    mesh.frustumCulled = false;
    group.add(mesh);
    kinds[id] = { mesh, swim, size, tints: tints.map((hex) => new THREE.Color(hex)), count: 0 };
  };
  const seen = new Map();
  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  let frame = 0, last = 0, nextLeap = 4;

  // Now and then a fish jumps clear of the water, most often at dawn and dusk.
  function leap(world, dt) {
    nextLeap -= dt;
    if (nextLeap > 0 || world.water.ice > 0.1) return;
    const { hour } = world.clock;
    const busy = (hour >= 5 && hour < 9) || (hour >= 17 && hour < 21);
    nextLeap = (LEAP_EVERY[0] + Math.random() * (LEAP_EVERY[1] - LEAP_EVERY[0])) * (busy ? 0.6 : 1.3);
    for (let tries = 0; tries < 12; tries++) {
      const fish = world.fish[Math.floor(Math.random() * world.fish.length)];
      const entry = fish?.alive && fish.state !== 'rest' ? seen.get(fish.id) : null;
      if (!entry || entry.leap) continue;
      const far = 0.5 + Math.random() * 0.4;
      const x = entry.position.x + world.size / 2, y = entry.position.z + world.size / 2;
      const landing = [x + Math.sin(entry.heading) * far, y + Math.cos(entry.heading) * far];
      // It has to come down in water as deep as where it left.
      if (surfaceHeight(world, ...landing) > waterUniforms.waterHeight.value - 0.12 || !isWet(world, cellAt(world, Math.floor(landing[0]), Math.floor(landing[1])))) continue;
      entry.leap = { t: 0, x: entry.position.x, z: entry.position.z, far, high: 0.4 + Math.random() * 0.4, heading: entry.heading };
      onSplash(entry.position.x, entry.position.z, 0.7);
      return;
    }
  }

  function update(world, progress, time, still) {
    const dt = Math.max(0, Math.min(0.1, time - last));
    last = time;
    frame += 1;
    if (dt > 0 && !still) leap(world, dt);
    for (const kind of Object.values(kinds)) kind.count = 0;
    for (const fish of world.fish) {
      const kind = kinds[fish.speciesId];
      if (kind?.count < CAPACITY) place(world, fish, kind, progress, time, dt);
    }
    for (const { mesh, swim, count } of Object.values(kinds)) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
      swim.needsUpdate = true;
    }
    for (const [id, entry] of seen) if (entry.frame !== frame) seen.delete(id);
  }

  function place(world, fish, kind, progress, time, dt) {
    const { id } = fish, trail = trails.get(id) ?? fish.trail;
    const legs = trail.length - 1;
    const along = Math.min(progress * legs, legs);
    const i = Math.min(Math.floor(along), Math.max(0, legs - 1));
    const a = trail[i], b = trail[Math.min(i + 1, legs)];
    let entry = seen.get(id);
    if (!entry) {
      const h = hash(id, 1);
      entry = { h, x: a.x, y: a.y, heading: h * 6.28, turn: 0, phase: h * 30, rate: 0, tint: kind.tints[Math.floor(hash(id, 2) * kind.tints.length)], position: new THREE.Vector3(), markerAt: 0.5 };
      seen.set(id, entry);
    }
    entry.frame = frame;

    // The fish chases a point that moves along its route while wandering a
    // little, so it curves through turns and never quite stops.
    const roam = fish.alive ? 0.24 : 0.05;
    const goalX = a.x + (b.x - a.x) * (along - i) + roam * Math.sin(time * 0.7 + entry.h * 60);
    const goalY = a.y + (b.y - a.y) * (along - i) + roam * Math.cos(time * 0.53 + entry.h * 90);
    const pull = 1 - Math.exp(-dt * 2.6 * Math.max(1, world.speed * 0.8));
    const dx = (goalX - entry.x) * pull, dy = (goalY - entry.y) * pull;
    entry.x += dx;
    entry.y += dy;
    if (dt > 0) {
      const speed = Math.hypot(dx, dy) / dt;
      entry.rate += (speed - entry.rate) * 0.1;
      if (fish.alive && speed > 0.04) {
        let turn = Math.atan2(dx, dy) - entry.heading;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        const step = turn * (1 - Math.exp(-dt * 5));
        entry.heading += step;
        entry.turn += (Math.max(-0.35, Math.min(0.35, turn * 0.3)) - entry.turn) * 0.12;
      } else entry.turn *= 0.95;
      if (fish.alive) entry.phase += dt * (3 + Math.min(16, entry.rate * 7));
    }

    const grown = 0.45 + 0.55 * Math.min(1, fish.age / FISH[fish.speciesId].maturity);
    const size = kind.size * grown * (0.9 + entry.h * 0.2);
    const surface = waterUniforms.waterHeight.value;
    let x = entry.x + 0.5, y = entry.y + 0.5;
    let bed = surfaceHeight(world, x, y);
    if (bed > surface - size * 0.35) {
      // Too close to the bank: keep to the middle of the square instead.
      x += (b.x + 0.5 - x) * 0.6;
      y += (b.y + 0.5 - y) * 0.6;
      bed = surfaceHeight(world, x, y);
      // And from there on to where the water is deep enough for it.
      const edge = world.size - 0.4, h = (px, py) => surfaceHeight(world, Math.max(0.1, Math.min(edge, px)), Math.max(0.1, Math.min(edge, py)));
      for (let k = 0; k < 7 && bed > surface - size * 0.5; k++) {
        const sx = h(x - 0.3, y) - h(x + 0.3, y), sy = h(x, y - 0.3) - h(x, y + 0.3), steep = Math.hypot(sx, sy);
        if (steep < 0.002) break;
        x += (sx / steep) * 0.2;
        y += (sy / steep) * 0.2;
        bed = h(x, y);
      }
    }
    const low = bed + size * 0.24, high = surface - size * 0.2;
    const level = 0.35 + 0.5 * hash(id, 3) + 0.12 * Math.sin(time * 0.4 + entry.h * 20);
    let height = high > low ? low + (high - low) * level : Math.max(bed + size * 0.12, (low + high) / 2);
    if (!fish.alive) height = Math.max(bed + size * 0.1, surface - size * 0.03);
    entry.position.set(x - world.size / 2, height, y - world.size / 2);
    dummy.position.copy(entry.position);
    // A dead fish floats on its side.
    dummy.rotation.set(0, entry.heading, fish.alive ? -entry.turn * 0.6 : Math.PI / 2);
    if (entry.leap) {
      const { leap } = entry;
      leap.t += dt / LEAP_SECONDS;
      const t = Math.min(1, leap.t), out = t * leap.far;
      const nx = Math.sin(leap.heading), nz = Math.cos(leap.heading);
      entry.position.set(leap.x + nx * out, surface - 0.08 + 4 * leap.high * t * (1 - t), leap.z + nz * out);
      dummy.position.copy(entry.position);
      // Nose up on the way out, nose down on the way in, with a twist.
      dummy.rotation.set(-(1 - 2 * t) * 1.05, leap.heading, Math.sin(t * Math.PI) * 0.5);
      if (leap.t >= 1) {
        onSplash(entry.position.x, entry.position.z, 1);
        entry.x = entry.position.x + world.size / 2 - 0.5;
        entry.y = entry.position.z + world.size / 2 - 0.5;
        entry.leap = null;
      }
    }
    dummy.scale.setScalar(size);
    dummy.updateMatrix();
    const n = kind.count++;
    kind.mesh.setMatrixAt(n, dummy.matrix);
    kind.mesh.setColorAt(n, entry.tint);
    kind.swim.setXYZ(n, entry.phase, fish.alive ? 0.07 + Math.min(0.1, entry.rate * 0.05) : 0, entry.turn);
  }

  // The way of each fish in the hour that is shown, while the next one is already being worked out.
  const trails = new Map();
  function turn(world) {
    trails.clear();
    for (const { id, trail } of world.fish) trails.set(id, trail);
  }

  return { group, update, turn, positionOf: (id) => seen.get(id)?.position ?? null,
    markerHeight: (id) => seen.get(id)?.markerAt ?? 0, entries: () => seen.entries(),
    // Swaps in the fish that live where this world is.
    setWorld(world) {
      seen.clear();
      trails.clear();
      const wanted = biomeOf(world).fish;
      if (wanted.every((id) => kinds[id])) return;
      for (const { mesh } of Object.values(kinds)) { group.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); mesh.dispose(); }
      kinds = {};
      wanted.forEach(add);
    } };
}
