import * as THREE from 'three';
import { CARRION, scavengersOf } from '../data/scavengers.js';
import { ball, merge } from './models.js';
import { surfaceHeight } from './terrain.js';
import { inWeather } from './wet.js';

// The birds that feed on bodies. The simulation says how many are on each body, and here
// they circle down from the sky, hop about, peck, and fly off again.
const SKY = 9;

function shapes({ coat, wing, head, beak }) {
  const side = (s) => merge([[ball(0.16, 1.5, 0.14, 0.7), wing, s * 0.2, 0, -0.02], [ball(0.11, 1.4, 0.12, 0.6), wing, s * 0.42, 0, -0.06]]);
  return {
    body: merge([
      [ball(0.15, 0.85, 0.85, 1.4), coat, 0, 0.2, 0],
      [ball(0.085), head, 0, 0.35, 0.18],
      [new THREE.ConeGeometry(0.03, 0.12, 4).rotateX(Math.PI / 2), beak, 0, 0.34, 0.3],
      [new THREE.BoxGeometry(0.12, 0.02, 0.22), wing, 0, 0.2, -0.27],
      ...[-1, 1].map((s) => [new THREE.CylinderGeometry(0.011, 0.011, 0.12, 3), beak, s * 0.05, 0.06, 0.01]),
    ]),
    left: side(-1),
    right: side(1),
  };
}

export function createCrows() {
  const group = new THREE.Group();
  const meshes = ['body', 'left', 'right'].map(() => {
    const mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), inWeather(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 })), CARRION.all * 2);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.count = 0;
    group.add(mesh);
    return mesh;
  });
  let look = null, birds = [];
  const root = new THREE.Object3D(), wing = new THREE.Object3D();
  root.rotation.order = 'YXZ';
  root.add(wing);
  const goal = new THREE.Vector3();

  function dress(world) {
    const next = scavengersOf(world);
    if (next === look) return;
    look = next;
    const { body, left, right } = shapes(look);
    [body, left, right].forEach((geometry, i) => { meshes[i].geometry.dispose(); meshes[i].geometry = geometry; });
  }

  function update(world, dt, time) {
    const wanted = new Map();
    for (const body of world.organisms) if (body.crows) for (let k = 0; k < body.crows; k++) wanted.set(`${body.id}:${k}`, body);
    for (const bird of birds) if (!wanted.delete(bird.seat)) bird.leaving = true;
    const half = world.size / 2;
    for (const [seat, body] of wanted) {
      if (birds.length >= CARRION.all * 2) break;
      const turn = Math.random() * 6.28;
      const x = body.x + 0.5 - half, z = body.y + 0.5 - half;
      birds.push({ seat, x, z, ground: surfaceHeight(world, body.x + 0.5, body.y + 0.5), side: Number(seat.split(':')[1]) * 1.65 + body.x, turn, height: SKY, out: 7, phase: Math.random() * 40, leaving: false });
    }
    birds = birds.filter((bird) => !bird.leaving || bird.height < SKY);
    let n = 0;
    for (const bird of birds) {
      // Down in a spiral, and straight up and away again.
      bird.height = bird.leaving ? bird.height + dt * 4 : Math.max(0, bird.height - dt * (bird.height > 1 ? 2.6 : 1.5));
      const flying = bird.height > 0.02;
      const far = bird.leaving ? bird.out + dt * 5 : 0.5 + Math.min(6, bird.height * 0.75);
      bird.out = far;
      if (flying && !bird.leaving) bird.turn += dt * (1.3 + 1 / far);
      const around = flying ? bird.turn : bird.turn + Math.round(Math.sin(time * 0.5 + bird.phase)) * 0.35;
      goal.set(bird.x + Math.cos(around + bird.side) * far, bird.ground + bird.height, bird.z + Math.sin(around + bird.side) * far);
      const hop = flying ? 0 : Math.max(0, Math.sin(time * 1.4 + bird.phase * 3) - 0.93) * 1.6;
      root.position.copy(goal);
      root.position.y += hop;
      const angle = around + bird.side;
      const heading = flying && !bird.leaving ? Math.atan2(-Math.sin(angle), Math.cos(angle)) : Math.atan2(Math.cos(angle), Math.sin(angle)) + (bird.leaving ? 0 : Math.PI);
      const pecks = !flying && Math.sin(time * 0.9 + bird.phase) > -0.2;
      root.rotation.set(pecks ? 0.55 + Math.max(0, Math.sin(time * 9 + bird.phase)) * 0.4 : flying ? 0.05 : -0.1, heading, flying && !bird.leaving ? -0.3 : 0);
      const near = Math.min(1, (SKY - bird.height) / 1.5);
      root.scale.setScalar(look.size * Math.max(0.01, near));
      root.updateMatrixWorld(true);
      meshes[0].setMatrixAt(n, root.matrixWorld);
      // Mostly gliding, with a few strokes now and then.
      const flap = bird.leaving || bird.height < 1.6 ? Math.sin(time * 15 + bird.phase) * 0.8 : Math.sin(time * 11 + bird.phase) * 0.45 * Math.max(0, Math.sin(time * 0.8 + bird.phase)) + 0.12;
      for (const s of [-1, 1]) {
        wing.position.set(s * (flying ? 0.08 : 0.11), 0.25, 0);
        wing.rotation.set(0, flying ? 0 : s * 1.3, flying ? s * flap : -s * 0.7);
        wing.scale.setScalar(flying ? 1.15 : 0.7);
        wing.updateMatrixWorld(true);
        meshes[s < 0 ? 1 : 2].setMatrixAt(n, wing.matrixWorld);
      }
      n += 1;
    }
    for (const mesh of meshes) { mesh.count = n; mesh.instanceMatrix.needsUpdate = true; }
  }

  return { group, update, reset(world) { birds = []; dress(world); for (const mesh of meshes) mesh.count = 0; } };
}
