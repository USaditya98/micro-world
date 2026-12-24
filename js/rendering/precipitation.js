import * as THREE from 'three';
import { WATER_LEVEL } from '../config.js';
import { BOARD, LEVELS, PIECE } from '../data/levels.js';
import { surfaceHeight } from './terrain.js';
import { WIND_DIRECTION } from './wind.js';

const DROPS = 1500;
const TOP = 15;
const RAIN = { speed: 21, length: 0.7 };
const SNOW = { speed: 2.4, sway: 0.5 };

// Rain and snow falling onto the slab. Drops stop at the ground beneath them.
export function createPrecipitation() {
  const group = new THREE.Group();
  const drops = Array.from({ length: DROPS }, () => ({ x: 0, y: -99, z: 0, floor: 0, phase: Math.random() * 6.28 }));
  const rain = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * 6), 3)),
    new THREE.LineBasicMaterial({ color: '#dcebf2', transparent: true, opacity: 0.55 }),
  );
  const snow = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * 3), 3)),
    new THREE.PointsMaterial({ color: '#ffffff', size: 0.2 }),
  );
  rain.frustumCulled = false;
  snow.frustumCulled = false;
  group.add(rain, snow);
  let amount = 0;

  function respawn(world, drop, y) {
    let x = Math.random() * world.size, z = Math.random() * world.size;
    if (world.levels) {
      const { owned } = world.levels;
      const piece = owned[Math.floor(Math.random() * owned.length)];
      x = ((piece % BOARD) + Math.random()) * PIECE;
      z = (Math.floor(piece / BOARD) + Math.random()) * PIECE;
    }
    drop.x = x - world.size / 2;
    drop.z = z - world.size / 2;
    drop.floor = Math.max(WATER_LEVEL, surfaceHeight(world, x, z));
    drop.y = y;
  }

  // target is how hard it is falling, 0..1. dt is seconds of running simulation.
  // wind slants the fall, from 0 (straight down) to 1.
  function update(world, target, snowing, dt, time, wind) {
    amount += (target - amount) * Math.min(1, dt * 1.5);
    if (target === 0 && amount < 0.01) amount = 0;
    // Rain is as dense over a small map as over a full one.
    const share = world.levels ? world.levels.owned.length / LEVELS.length : 1;
    const count = Math.round(DROPS * amount * share);
    rain.visible = count > 0 && !snowing;
    snow.visible = count > 0 && snowing;
    if (!count) return;
    const slant = wind * (snowing ? 1.1 : 0.55);
    const speed = snowing ? SNOW.speed : RAIN.speed;
    const { position } = (snowing ? snow : rain).geometry.attributes;
    for (let i = 0; i < count; i++) {
      const drop = drops[i];
      if (drop.y < -50) respawn(world, drop, Math.random() * TOP);
      drop.y -= speed * dt * (0.85 + (drop.phase / 6.28) * 0.3);
      if (drop.y < drop.floor) respawn(world, drop, TOP - Math.random() * 2);
      // Drops start upwind, so they still land on the ground below them.
      const upwind = (drop.y - drop.floor) * slant;
      const x = drop.x - WIND_DIRECTION.x * upwind, z = drop.z - WIND_DIRECTION.y * upwind;
      if (snowing) {
        position.setXYZ(i, x + Math.sin(time * 1.3 + drop.phase) * SNOW.sway, drop.y, z + Math.cos(time + drop.phase) * SNOW.sway);
      } else {
        position.setXYZ(i * 2, x, drop.y, z);
        const lean = RAIN.length * slant;
        position.setXYZ(i * 2 + 1, x - WIND_DIRECTION.x * lean, drop.y + RAIN.length, z - WIND_DIRECTION.y * lean);
      }
    }
    (snowing ? snow : rain).geometry.setDrawRange(0, snowing ? count : count * 2);
    position.needsUpdate = true;
  }

  return { group, update, clear: () => { amount = 0; } };
}
