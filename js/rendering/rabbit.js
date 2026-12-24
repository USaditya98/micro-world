import * as THREE from 'three';
import { surfaceHeight } from './terrain.js';

const FUR = '#c9a27c', PALE = '#f6ead9', PINK = '#dc9b92', DARK = '#2b211c';

function part(parent, geometry, color, x, y, z) {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 1 }));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

const ball = (r, sx = 1, sy = 1, sz = 1) => new THREE.IcosahedronGeometry(r, 1).scale(sx, sy, sz);

// Built facing +Z, with the ground at y = 0.
export function createRabbit() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  part(body, ball(0.26, 0.85, 0.9, 1.2), FUR, 0, 0.29, -0.06);
  part(body, ball(0.2, 0.85, 0.9, 1), FUR, 0, 0.3, 0.17);
  part(body, ball(0.1), PALE, 0, 0.33, -0.39);
  for (const side of [-1, 1]) {
    part(body, ball(0.13, 0.6, 1, 1.2), FUR, side * 0.18, 0.18, -0.14);
    part(body, ball(0.07, 0.8, 0.55, 1.9), PALE, side * 0.15, 0.05, -0.06);
    part(body, ball(0.055, 0.9, 1.6, 1), PALE, side * 0.09, 0.09, 0.27);
  }

  const head = new THREE.Group();
  head.position.set(0, 0.46, 0.28);
  body.add(head);
  part(head, ball(0.17, 0.9, 0.95, 1.1), FUR, 0, 0.04, 0.05);
  part(head, ball(0.085, 1.1, 0.8, 1), PALE, 0, -0.03, 0.19);
  part(head, ball(0.025), PINK, 0, 0.01, 0.275);
  const ears = [];
  for (const side of [-1, 1]) {
    part(head, ball(0.028), DARK, side * 0.135, 0.075, 0.13);
    const ear = new THREE.Group();
    ear.position.set(side * 0.07, 0.17, 0);
    ear.rotation.set(-0.2, 0, -side * 0.16);
    part(ear, ball(0.17, 0.32, 1, 0.2), FUR, 0, 0.14, 0);
    part(ear, ball(0.12, 0.28, 1, 0.12), PINK, 0, 0.14, 0.028);
    head.add(ear);
    ears.push(ear);
  }
  root.scale.setScalar(1.25);

  let heading = 0.6;
  // progress runs 0..1 across the last tick; time is seconds of running simulation.
  const update = (world, animal, progress, time) => {
    const trail = animal.trail;
    const legs = trail.length - 1;
    const along = Math.min(progress * legs, legs);
    const i = Math.min(Math.floor(along), Math.max(0, legs - 1));
    const f = along - i;
    const a = trail[i], b = trail[Math.min(i + 1, legs)];
    const x = a.x + (b.x - a.x) * f + 0.5;
    const y = a.y + (b.y - a.y) * f + 0.5;
    const hop = legs ? Math.sin(Math.PI * f) : 0;
    root.position.set(x - world.size / 2, surfaceHeight(world, x, y) + hop * 0.3, y - world.size / 2);

    if (legs && (a.x !== b.x || a.y !== b.y)) {
      const target = Math.atan2(b.x - a.x, b.y - a.y);
      heading += Math.atan2(Math.sin(target - heading), Math.cos(target - heading)) * 0.25;
    }
    root.rotation.set(0, heading, animal.alive ? 0 : Math.PI / 2);
    const state = animal.state;
    const resting = state === 'rest';
    body.rotation.x = legs ? Math.cos(Math.PI * f) * -0.22 : 0;
    body.scale.y = resting ? 0.78 + Math.sin(time * 2) * 0.015 : 1;
    head.rotation.x = state === 'eat' ? 0.65 + Math.sin(time * 14) * 0.07 : 0;
    head.position.y = state === 'eat' ? 0.3 : 0.46;
    const twitch = Math.max(0, Math.sin(time * 1.7) - 0.93) * 4;
    ears.forEach((ear, k) => { ear.rotation.x = (resting || legs ? -1 : -0.2) - (k ? twitch : 0); });
    return root.position;
  };
  return { group: root, update };
}
