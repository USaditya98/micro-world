import * as THREE from 'three';
import { NESTS } from '../data/nests.js';
import { nicheOf } from '../data/species.js';
import { cellAt } from '../world/grid.js';
import { ball, merge } from './models.js';
import { surfaceHeight } from './terrain.js';
import { inWeather } from './wet.js';
import { perchOf } from './trees.js';

const EARTH = '#7a5638', LOOSE = '#94704a', HOLE = '#1d130d', TWIG = '#7c5b3a', PALE = '#a37f55';
const hash = (n) => { const s = Math.sin(n * 91.7) * 43758.5453; return s - Math.floor(s); };

// A mound with a dark way in, facing +Z.
const mound = (size) => merge([
  [ball(0.4 * size, 1.15, 0.62, 1), EARTH, 0, 0.02, -0.08],
  [ball(0.2 * size, 1.5, 0.4, 1), LOOSE, 0.05, 0.02, 0.36 * size],
  [new THREE.CircleGeometry(0.17 * size, 9).rotateX(-0.42), HOLE, 0, 0.16 * size, 0.335 * size],
]);
const ring = (radius, thick, color, y) => [new THREE.TorusGeometry(radius, thick, 5, 9).rotateX(Math.PI / 2), color, 0, y, 0];
const SHAPES = {
  rabbit: mound(0.8),
  fox: merge([
    [ball(0.55, 1.2, 0.7, 1), EARTH, 0, 0.04, -0.12],
    [ball(0.24, 1.5, 0.4, 1), LOOSE, 0.06, 0.02, 0.5],
    [new THREE.DodecahedronGeometry(0.2, 0), '#8b938c', -0.42, 0.12, 0.24],
    [new THREE.DodecahedronGeometry(0.15, 0), '#9aa09b', 0.44, 0.08, 0.26],
    [new THREE.CircleGeometry(0.23, 9).rotateX(-0.42), HOLE, 0, 0.23, 0.46],
  ]),
  wolf: merge([
    [ball(0.72, 1.25, 0.7, 1), EARTH, 0, 0.04, -0.16],
    [ball(0.3, 1.5, 0.4, 1), LOOSE, 0.06, 0.02, 0.62],
    [new THREE.DodecahedronGeometry(0.3, 0), '#80878a', -0.56, 0.16, 0.28],
    [new THREE.DodecahedronGeometry(0.24, 0), '#9aa09b', 0.58, 0.12, 0.3],
    [new THREE.DodecahedronGeometry(0.26, 0), '#8b938c', 0.1, 0.5, 0.2],
    [new THREE.CircleGeometry(0.3, 9).rotateX(-0.42), HOLE, 0, 0.28, 0.58],
  ]),
  owl: merge([ring(0.3, 0.075, TWIG, 0), ring(0.25, 0.07, PALE, 0.07), [new THREE.CylinderGeometry(0.26, 0.16, 0.1, 9), TWIG, 0, -0.04, 0]]),
};
const MOST = 40;

// Burrows, dens and nests, growing as they are built.
export function createNestView() {
  const group = new THREE.Group();
  const material = inWeather(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
  const meshes = Object.fromEntries(Object.keys(SHAPES).map((id) => {
    const mesh = new THREE.InstancedMesh(SHAPES[id], material, MOST);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    group.add(mesh);
    return [id, mesh];
  }));
  const dummy = new THREE.Object3D();

  function update(world) {
    for (const mesh of Object.values(meshes)) mesh.count = 0;
    for (const { speciesId, x, y, built } of world.nests) {
      const mesh = meshes[nicheOf(speciesId)];
      if (!built || mesh.count >= MOST) continue;
      const { tree } = cellAt(world, x, y) ?? {};
      const high = NESTS[speciesId].tree && tree ? perchOf(tree) - 0.12 : 0;
      dummy.position.set(x + 0.5 - world.size / 2, surfaceHeight(world, x + 0.5, y + 0.5) + high, y + 0.5 - world.size / 2);
      dummy.rotation.y = hash(x * 57 + y) * 6.28;
      dummy.scale.set(0.5 + built * 0.5, 0.2 + built * 0.8, 0.5 + built * 0.5);
      dummy.updateMatrix();
      mesh.setMatrixAt(mesh.count++, dummy.matrix);
    }
    for (const mesh of Object.values(meshes)) mesh.instanceMatrix.needsUpdate = true;
  }

  return { group, update };
}
