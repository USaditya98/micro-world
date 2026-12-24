import * as THREE from 'three';
import { seasonOf } from '../simulation/weather.js';
import { ball, merge } from './models.js';
import { inWeather } from './wet.js';

// Small birds that sit in the trees and fly from branch to branch. They are only there
// to be seen: the simulation does not know them, so nothing hunts or counts them.

const COATS = [
  { back: '#6b5a48', breast: '#d9623a' }, // robin
  { back: '#4f7fa8', breast: '#f0d65c' }, // blue tit
  { back: '#8a7358', breast: '#d8c4a2' }, // sparrow
  { back: '#5f7a4a', breast: '#cfd66a' }, // greenfinch
];
const SIZE = 0.5;
const PER_COAT = 5;
// They shelter in wind and rain stronger than this.
const TOO_WINDY = 0.6, TOO_WET = 0.55;

function shapes({ back, breast }) {
  const wing = (s) => merge([[ball(0.13, 1.25, 0.16, 0.72), back, s * 0.13, 0, -0.03], [ball(0.08, 1.2, 0.14, 0.6), '#3b332c', s * 0.25, 0, -0.06]]);
  return {
    body: merge([
      [ball(0.13, 0.85, 0.9, 1.25), back, 0, 0.14, 0],
      [ball(0.105, 0.86, 0.9, 1), breast, 0, 0.125, 0.065],
      [ball(0.085), back, 0, 0.26, 0.11],
      [new THREE.ConeGeometry(0.022, 0.07, 4).rotateX(Math.PI / 2), '#3a3028', 0, 0.255, 0.21],
      [new THREE.BoxGeometry(0.07, 0.016, 0.2), '#3b332c', 0, 0.15, -0.23],
      ...[-1, 1].flatMap((s) => [
        [ball(0.014), '#15110f', s * 0.062, 0.28, 0.155],
        [new THREE.CylinderGeometry(0.007, 0.007, 0.07, 3), '#5a4636', s * 0.035, 0.02, 0.01],
      ]),
    ]),
    left: wing(-1),
    right: wing(1),
  };
}

export function createSongbirds({ detail }) {
  const group = new THREE.Group();
  const flocks = COATS.map((coat) => {
    const { body, left, right } = shapes(coat);
    const make = (geometry) => {
      const mesh = new THREE.InstancedMesh(geometry, inWeather(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 })), PER_COAT);
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.count = 0;
      group.add(mesh);
      return mesh;
    };
    return { body: make(body), wings: [make(left), make(right)] };
  });
  const total = Math.round(COATS.length * PER_COAT * (detail > 0.7 ? 1 : 0.5));
  const birds = Array.from({ length: total }, (_, i) => ({ coat: i % COATS.length, needs: (i + 0.5) / total, spot: null, from: null, t: 0, wait: Math.random() * 6, heading: Math.random() * 6.28, look: 0, phase: Math.random() * 40, shown: 0, at: new THREE.Vector3() }));
  const root = new THREE.Object3D(), wing = new THREE.Object3D();
  root.rotation.order = 'YXZ';
  root.add(wing);
  const goal = new THREE.Vector3(), before = new THREE.Vector3();

  // near: the point the camera looks at, so that some birds are always in view.
  function update(world, trees, dt, time, { wind, night, near }) {
    const { weather, clock } = world;
    const wild = wind > TOO_WINDY || weather.rain > TOO_WET;
    const share = wild ? 0 : seasonOf(clock.day, world).id === 'winter' ? 0.45 : 1;
    const counts = flocks.map(() => 0);
    for (const bird of birds) {
      const wanted = bird.needs < share;
      // A tree that fell or was removed is no place to sit.
      if (bird.spot && !trees.branchAt(bird.spot, goal)) bird.spot = null;
      if (!bird.spot) {
        bird.spot = trees.branch(near, 24);
        if (!bird.spot) continue;
        trees.branchAt(bird.spot, goal);
        if (bird.shown > 0.05) { bird.from = bird.at.clone(); bird.t = 0; } else bird.from = null;
      }
      bird.shown += ((wanted ? 1 : 0) - bird.shown) * Math.min(1, dt * (bird.from ? 0.5 : 3));
      if (!bird.from) {
        bird.at.copy(goal);
        // By night they sleep where they are.
        if (night < 0.5) bird.wait -= dt;
        if (bird.wait <= 0 && bird.shown > 0.5) {
          const next = trees.branch(bird.at, 11);
          bird.wait = 3 + Math.random() * 12;
          if (next && next.tree !== bird.spot.tree) {
            bird.from = bird.at.clone();
            bird.spot = next;
            bird.t = 0;
            trees.branchAt(next, goal);
          } else bird.heading += (Math.random() - 0.5) * 2.5;
        }
      }
      let flying = false;
      if (bird.from) {
        flying = true;
        const far = Math.max(1, bird.from.distanceTo(goal));
        bird.t = Math.min(1, bird.t + (dt * 5.2) / far);
        before.copy(bird.at);
        // Up, over and down, with the dips of a small bird's flight.
        const t = bird.t * bird.t * (3 - 2 * bird.t);
        bird.at.lerpVectors(bird.from, goal, t);
        bird.at.y += Math.sin(Math.PI * t) * (0.5 + far * 0.13) + Math.sin(time * 5 + bird.phase) * 0.08 * Math.sin(Math.PI * t);
        const dx = goal.x - bird.from.x, dz = goal.z - bird.from.z;
        const turn = Math.atan2(dx, dz) - bird.heading;
        bird.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 8);
        if (bird.t >= 1) bird.from = null;
      }
      if (bird.shown < 0.03) continue;
      const singing = !flying && night < 0.4 && Math.sin(time * 0.31 + bird.phase) > 0.75;
      const hop = !flying && night < 0.5 ? Math.max(0, Math.sin(time * 1.1 + bird.phase * 3) - 0.96) * 1.6 : 0;
      root.position.copy(bird.at);
      root.position.y += hop;
      // Its head and body turn in quick little moves.
      bird.look = Math.round(Math.sin(time * 0.7 + bird.phase) * 2) * 0.35;
      const climb = flying ? Math.max(-0.5, Math.min(0.5, (before.y - bird.at.y) / Math.max(0.02, dt * 5))) : 0;
      root.rotation.set(flying ? climb : singing ? -0.3 + Math.sin(time * 15) * 0.05 : night > 0.5 ? 0.18 : 0, bird.heading + (flying ? 0 : bird.look), 0);
      root.scale.setScalar(SIZE * bird.shown);
      const { body, wings } = flocks[bird.coat], n = counts[bird.coat]++;
      root.updateMatrix();
      body.setMatrixAt(n, root.matrix);
      const flap = Math.sin(time * 30 + bird.phase) * 0.95;
      wings.forEach((mesh, i) => {
        const s = i ? 1 : -1;
        wing.position.set(s * (flying ? 0.05 : 0.095), 0.18, 0);
        wing.rotation.set(0, flying ? 0 : s * 1.25, flying ? s * flap : -s * 0.95);
        wing.scale.setScalar(flying ? 1.15 : 0.72);
        root.updateMatrixWorld(true);
        mesh.setMatrixAt(n, wing.matrixWorld);
      });
    }
    flocks.forEach(({ body, wings }, i) => {
      for (const mesh of [body, ...wings]) {
        mesh.count = counts[i];
        mesh.instanceMatrix.needsUpdate = true;
      }
    });
  }

  return { group, update, reset: () => { for (const bird of birds) Object.assign(bird, { spot: null, from: null, shown: 0 }); } };
}
