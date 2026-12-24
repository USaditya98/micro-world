import * as THREE from 'three';
import { WATER_LEVEL } from '../config.js';
import { surfaceHeight } from './terrain.js';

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
    const x = Math.random() * world.size, z = Math.random() * world.size;
    drop.x = x - world.size / 2;
    drop.z = z - world.size / 2;
    drop.floor = Math.max(WATER_LEVEL, surfaceHeight(world, x, z));
    drop.y = y;
  }

  // target is how hard it is falling, 0..1. dt is seconds of running simulation.
  function update(world, target, snowing, dt, time) {
    amount += (target - amount) * Math.min(1, dt * 1.5);
    if (target === 0 && amount < 0.01) amount = 0;
    const count = Math.round(DROPS * amount);
    rain.visible = count > 0 && !snowing;
    snow.visible = count > 0 && snowing;
    if (!count) return;
    const speed = snowing ? SNOW.speed : RAIN.speed;
    const { position } = (snowing ? snow : rain).geometry.attributes;
    for (let i = 0; i < count; i++) {
      const drop = drops[i];
      if (drop.y < -50) respawn(world, drop, Math.random() * TOP);
      drop.y -= speed * dt * (0.85 + (drop.phase / 6.28) * 0.3);
      if (drop.y < drop.floor) respawn(world, drop, TOP - Math.random() * 2);
      if (snowing) {
        position.setXYZ(i, drop.x + Math.sin(time * 1.3 + drop.phase) * SNOW.sway, drop.y, drop.z + Math.cos(time + drop.phase) * SNOW.sway);
      } else {
        position.setXYZ(i * 2, drop.x, drop.y, drop.z);
        position.setXYZ(i * 2 + 1, drop.x + 0.08, drop.y + RAIN.length, drop.z);
      }
    }
    (snowing ? snow : rain).geometry.setDrawRange(0, snowing ? count : count * 2);
    position.needsUpdate = true;
  }

  return { group, update, clear: () => { amount = 0; } };
}
