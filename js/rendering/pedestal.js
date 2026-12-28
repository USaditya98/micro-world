import * as THREE from 'three';
import { createRng } from '../core/rng.js';

// The piece of ground on which an animal stands to be looked at: grass on top of soil, with
// a few tufts and stones. colour is the ground of the place where it lives.
export function createPedestal(colour, radius = 1.4) {
  const rng = createRng(17), group = new THREE.Group(), sides = 11;
  const grass = new THREE.Color(colour).multiplyScalar(0.74), soil = new THREE.Color('#7a5136'), rock = new THREE.Color('#5a4031'), tone = new THREE.Color();
  const spots = [], paints = [];
  const face = (a, b, c, paint, light) => {
    tone.copy(paint).multiplyScalar(light);
    for (const v of [a, b, c]) { spots.push(v.x, v.y, v.z); paints.push(tone.r, tone.g, tone.b); }
  };
  const ring = (wide, y, rough) => Array.from({ length: sides }, (_, i) => {
    const a = ((i + (rng.next() - 0.5) * 0.35) / sides) * Math.PI * 2, r = radius * wide * (1 + (rng.next() - 0.5) * rough);
    return new THREE.Vector3(Math.cos(a) * r, y + (rng.next() - 0.5) * rough * 0.4, Math.sin(a) * r);
  });
  const rings = [ring(0.55, 0, 0), ring(1, 0, 0.06)];
  // The lower rings follow the rim, so that the sides look cut from the ground.
  const under = [[1.005, -0.09], [0.95, -0.2], [0.8, -0.36], [0.48, -0.5]].map(([wide, y], n) => rings[1].map((v) => new THREE.Vector3(v.x * wide * (1 + (rng.next() - 0.5) * 0.08 * n), y + (rng.next() - 0.5) * 0.05 * n, v.z * wide * (1 + (rng.next() - 0.5) * 0.08 * n))));
  const middle = new THREE.Vector3(), tip = new THREE.Vector3(0, -0.56, 0);
  const walls = [rings[1], ...under], tones = [grass, soil, soil, rock];
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides, light = () => 0.93 + rng.next() * 0.14;
    face(middle, rings[0][j], rings[0][i], grass, light());
    face(rings[0][i], rings[0][j], rings[1][i], grass, light());
    face(rings[0][j], rings[1][j], rings[1][i], grass, light());
    for (let n = 0; n < walls.length - 1; n++) {
      const shade = n === 0 ? 0.8 : light();
      face(walls[n][i], walls[n][j], walls[n + 1][i], tones[n], shade);
      face(walls[n][j], walls[n + 1][j], walls[n + 1][i], tones[n], shade);
    }
    face(walls.at(-1)[i], walls.at(-1)[j], tip, rock, 0.85);
  }
  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, side: THREE.DoubleSide });
  const mesh = (at, colours) => {
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)).setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    geometry.computeVertexNormals();
    const made = new THREE.Mesh(geometry, solid);
    made.castShadow = made.receiveShadow = true;
    group.add(made);
  };
  mesh(spots.splice(0), paints.splice(0));

  // Blades of grass near the rim, where they hide no feet.
  const base = new THREE.Vector3(), left = new THREE.Vector3(), right = new THREE.Vector3(), top = new THREE.Vector3();
  for (let n = 0; n < 17; n++) {
    const a = rng.next() * Math.PI * 2, far = radius * (0.72 + rng.next() * 0.2);
    base.set(Math.cos(a) * far, 0, Math.sin(a) * far);
    for (let k = 0; k < 5; k++) {
      const turn = rng.next() * Math.PI * 2, high = 0.09 + rng.next() * 0.13;
      left.set(Math.cos(turn) * 0.016, 0, Math.sin(turn) * 0.016).add(base);
      right.set(-Math.cos(turn) * 0.016, 0, -Math.sin(turn) * 0.016).add(base);
      top.set((rng.next() - 0.5) * 0.12, high, (rng.next() - 0.5) * 0.12).add(base);
      face(left, right, top, grass, 0.72 + rng.next() * 0.5);
    }
  }
  mesh(spots, paints);
  const stone = new THREE.MeshStandardMaterial({ color: '#8d9094', flatShading: true, roughness: 1 });
  for (const [x, z, size] of [[0.62, 0.62, 0.12], [0.78, 0.44, 0.07], [-0.7, 0.42, 0.08]]) {
    const pebble = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 0), stone);
    pebble.position.set(x * radius, size * 0.4, z * radius);
    pebble.rotation.set(size * 40, size * 90, 0);
    pebble.scale.y = 0.7;
    pebble.castShadow = pebble.receiveShadow = true;
    group.add(pebble);
  }
  return group;
}
