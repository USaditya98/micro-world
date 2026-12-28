import * as THREE from 'three';
import { isLand, landBounds } from '../world/grid.js';
import { biomeOf } from '../data/biomes.js';
import { landOf } from '../data/land.js';
import { dryness, steepness, surfaceHeight } from './terrain.js';
import { wetStone } from './wet.js';
import { swayInWind } from './wind.js';

// Shapes and materials are shared by every rebuild, so editing stays quick.
const materials = new Map();
// flex is how easily the plant bends. Rocks have none.
const material = (color, flex = 0) => {
  if (!materials.has(color)) {
    const made = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 1 });
    materials.set(color, flex ? swayInWind(made, flex, { low: true }) : wetStone(made));
  }
  return materials.get(color);
};
let faint = false;
// Lets the land show through rocks.
export function fadeRocks(on) {
  if (on === faint) return;
  faint = on;
  Object.assign(material(ROCK[0][1]), { transparent: on, opacity: on ? 0.18 : 1, depthWrite: !on, needsUpdate: true });
}
const GRASS_FLEX = 3.5;
const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

const ROCK = [[new THREE.DodecahedronGeometry(0.46, 0).scale(1, 0.75, 0.9).translate(0, 0.18, 0), '#9aa09b']];

const GRASS_COLOR = '#6fa544';

const SNOW = new THREE.Color('#eef4f7');
const STRAW = new THREE.Color('#cdb364');
const blade = new THREE.Color(), tip = new THREE.Color();
// Recolours plants for drought and snow.
export function tintPlants(world) {
  const { weather } = world, { ground } = biomeOf(world).look;
  material(ROCK[0][1]).color.set(ground.rock ?? ROCK[0][1]).lerp(SNOW, weather.snow * 0.7);
  material(GRASS_COLOR, GRASS_FLEX).color.set(ground.grassHigh ? blade.set(ground.grassHigh).lerp(tip.set(ground.grassLow ?? GRASS_COLOR), 0.35) : GRASS_COLOR).lerp(STRAW, dryness(weather) * 0.8).lerp(SNOW, weather.snow * 0.6);
}

export function createRocks(world) {
  const rocks = [];
  const LAND = landOf(world);
  world.cells.forEach((cell, i) => {
    if (cell.type !== 'rock' || !isLand(world, i)) return;
    // Cliffs are bare rock already.
    if (steepness(world, i % world.size, Math.floor(i / world.size)) > LAND.cliff * 0.6) return;
    const x = (i % world.size) + 0.5, y = Math.floor(i / world.size) + 0.5;
    rocks.push({ cell: { x: x - 0.5, y: y - 0.5 }, x: x - world.size / 2, z: y - world.size / 2, h: surfaceHeight(world, x, y), scale: 0.7 + hash(i) * 0.7, turn: hash(i + 0.5) * 6.28 });
  });
  const group = new THREE.Group();
  const dummy = new THREE.Object3D();
  for (const [geometry, color] of ROCK) {
    const mesh = new THREE.InstancedMesh(geometry, material(color), rocks.length);
    rocks.forEach((rock, i) => {
      dummy.position.set(rock.x, rock.h, rock.z);
      dummy.rotation.y = rock.turn;
      dummy.scale.setScalar(rock.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // Drawn after the heatmap, for when rocks are see-through.
    mesh.renderOrder = 3;
    mesh.userData.cells = rocks.map((rock) => rock.cell);
    group.add(mesh);
  }
  group.userData.shades = rocks.map((rock) => [rock.x, rock.z, 0.85 * rock.scale, 0.5]);
  return group;
}

const TUFTS_PER_CELL = 3;

function createTuft() {
  const blades = [];
  for (const [x, z, height, lean] of [[0, 0, 0.34, 0.1], [0.07, 0.04, 0.26, -0.3], [-0.06, 0.05, 0.24, 0.35]]) {
    const blade = new THREE.ConeGeometry(0.035, height, 3, 1, true).translate(0, height / 2, 0).rotateZ(lean).translate(x, 0, z).toNonIndexed();
    blades.push(...blade.getAttribute('position').array);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3));
  geometry.computeVertexNormals();
  return geometry;
}
const TUFT = createTuft().scale(0.8, 0.6, 0.8);

export function createGrass(world) {
  const tufts = [];
  // First one tuft for every square, then the others, so that a part of the list still
  // covers all the land.
  const wide = landBounds(world).radius > 43;
  for (const part of wide ? [0, 1, 2] : [null]) world.cells.forEach((cell, i) => {
    if (cell.grassMax === 0 || !isLand(world, i)) return;
    for (let k = 0; k < TUFTS_PER_CELL; k++) {
      if (part !== null && k !== part) continue;
      const seed = i * TUFTS_PER_CELL + k;
      const x = (i % world.size) + 0.12 + hash(seed) * 0.76;
      const y = Math.floor(i / world.size) + 0.12 + hash(seed + 0.31) * 0.76;
      tufts.push({ cell, x: x - world.size / 2, z: y - world.size / 2, h: surfaceHeight(world, x, y), turn: hash(seed + 0.7) * 6.28, size: 0.8 + hash(seed + 0.9) * 0.6 });
    }
  });

  const mesh = new THREE.InstancedMesh(TUFT, material(GRASS_COLOR, GRASS_FLEX), tufts.length);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  // Written straight into the list of matrices: there are tens of thousands of tufts, and
  // only their size changes from hour to hour.
  const { array } = mesh.instanceMatrix;
  tufts.forEach((t, i) => {
    t.cos = Math.cos(t.turn);
    t.sin = Math.sin(t.turn);
    array.set([t.x, t.h, t.z, 1], i * 16 + 12);
  });
  const update = () => {
    for (let i = 0, at = 0; i < tufts.length; i++, at += 16) {
      const t = tufts[i], { grass } = t.cell;
      const scale = grass < 0.08 ? 0 : t.size * (0.35 + grass);
      array[at] = array[at + 10] = t.cos * scale;
      array[at + 2] = -t.sin * scale;
      array[at + 5] = scale;
      array[at + 8] = t.sin * scale;
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  update();
  // From far away on wide lands nobody can tell single tufts apart.
  const lookFrom = (far) => { if (wide) mesh.count = Math.ceil(tufts.length * (far > 150 ? 1 / 3 : far > 90 ? 2 / 3 : 1)); };
  return { group: mesh, update, lookFrom };
}

const MUSHROOM = [
  [new THREE.CylinderGeometry(0.022, 0.032, 0.13, 5).translate(0, 0.065, 0), '#efe3cb'],
  [new THREE.ConeGeometry(0.085, 0.09, 7).translate(0, 0.16, 0), '#c4553b'],
];
const MUSHROOMS_PER_CELL = 3;
// Decomposers show above ground once they are doing well.
const FRUITING = 0.3;

// Mushrooms mark the places where fungi are breaking down dead matter.
export function createMushrooms(world) {
  const spots = [];
  world.cells.forEach((cell, i) => {
    if (cell.type !== 'soil' || !isLand(world, i)) return;
    for (let k = 0; k < MUSHROOMS_PER_CELL; k++) {
      const seed = i * MUSHROOMS_PER_CELL + k + 0.17;
      const x = (i % world.size) + 0.15 + hash(seed) * 0.7;
      const y = Math.floor(i / world.size) + 0.15 + hash(seed + 0.43) * 0.7;
      spots.push({ cell, needs: FRUITING + k * 0.2, x: x - world.size / 2, z: y - world.size / 2, h: surfaceHeight(world, x, y), size: 0.8 + hash(seed + 0.61) * 0.7 });
    }
  });
  const group = new THREE.Group();
  const meshes = MUSHROOM.map(([geometry, color]) => {
    const mesh = new THREE.InstancedMesh(geometry, material(color), Math.max(1, spots.length));
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  });
  const dummy = new THREE.Object3D();
  const update = () => {
    let count = 0;
    for (const { cell, needs, x, z, h, size } of spots) {
      if (cell.fungi < needs) continue;
      dummy.position.set(x, h, z);
      dummy.scale.setScalar(size * Math.min(1, 0.4 + (cell.fungi - needs) * 4));
      dummy.updateMatrix();
      for (const mesh of meshes) mesh.setMatrixAt(count, dummy.matrix);
      count += 1;
    }
    for (const mesh of meshes) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
  update();
  return { group, update };
}
