import * as THREE from 'three';
import { SEASON_DAYS, SEASONS } from '../data/climate.js';
import { isLand } from '../world/grid.js';
import { dryness, surfaceHeight } from './terrain.js';
import { swayInWind } from './wind.js';

// Shapes and materials are shared by every rebuild, so editing stays quick.
const materials = new Map();
// flex is how easily the plant bends. Rocks have none.
const material = (color, flex = 0) => {
  if (!materials.has(color)) {
    const made = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 1 });
    materials.set(color, flex ? swayInWind(made, flex) : made);
  }
  return materials.get(color);
};
const TREE_FLEX = 0.05;
const GRASS_FLEX = 3.5;
// Shadows have to bend along with the trees that cast them.
const TREE_SHADOW = swayInWind(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), TREE_FLEX);
const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

const TREES = {
  pine: [
    [new THREE.CylinderGeometry(0.09, 0.13, 0.6, 5).translate(0, 0.25, 0), '#6b4630'],
    [new THREE.ConeGeometry(0.62, 1.0, 7).translate(0, 0.95, 0), '#2f6448'],
    [new THREE.ConeGeometry(0.48, 0.9, 7).translate(0, 1.5, 0), '#397455'],
    [new THREE.ConeGeometry(0.32, 0.8, 7).translate(0, 2.05, 0), '#468462'],
  ],
  oak: [
    [new THREE.CylinderGeometry(0.1, 0.16, 0.9, 5).translate(0, 0.4, 0), '#7a5236'],
    [new THREE.IcosahedronGeometry(0.66, 0).translate(0, 1.3, 0), '#6f9c3d'],
    [new THREE.IcosahedronGeometry(0.44, 0).translate(0.38, 1.05, 0.2), '#7fab47'],
    [new THREE.IcosahedronGeometry(0.4, 0).translate(-0.3, 1.65, -0.12), '#8ab651'],
  ],
};
// Trees stand well above every animal.
export const TREE_HEIGHT = 1.7;
const TREE_WIDTH = 1.25;
for (const [geometry] of [...TREES.pine, ...TREES.oak]) geometry.scale(TREE_WIDTH, TREE_HEIGHT, TREE_WIDTH);

const ROCK = [[new THREE.DodecahedronGeometry(0.46, 0).scale(1, 0.75, 0.9).translate(0, 0.18, 0), '#9aa09b']];

const GRASS_COLOR = '#6fa544';

// Oak leaves by season, one colour per clump. Pines stay green all year.
const OAK_LEAVES = {
  spring: ['#7fb04a', '#90bf58', '#9ccb62'],
  summer: ['#6f9c3d', '#7fab47', '#8ab651'],
  autumn: ['#c9772f', '#d99236', '#e0a83f'],
  winter: ['#8a7658', '#978363', '#a08c6c'],
};
const TURN_DAYS = 4;
const SNOW = new THREE.Color('#eef4f7');
const STRAW = new THREE.Color('#cdb364');
const from = new THREE.Color();
const to = new THREE.Color();

// Recolours plants for the season, drought and snow.
export function tintPlants(world) {
  const { clock, weather } = world;
  const days = clock.day - 1 + clock.hour / 24;
  const at = Math.floor(days / SEASON_DAYS);
  const turned = Math.min(1, (days - at * SEASON_DAYS) / TURN_DAYS);
  const now = OAK_LEAVES[SEASONS[at % SEASONS.length].id];
  const before = OAK_LEAVES[SEASONS[(at + SEASONS.length - 1) % SEASONS.length].id];
  TREES.oak.slice(1).forEach(([, key], i) => {
    // A new world starts in full spring colour, with no winter before it.
    from.set(at === 0 ? now[i] : before[i]).lerp(to.set(now[i]), turned);
    material(key, TREE_FLEX).color.copy(from).lerp(SNOW, weather.snow * 0.55);
  });
  for (const [, key] of TREES.pine.slice(1)) material(key, TREE_FLEX).color.set(key).lerp(SNOW, weather.snow * 0.55);
  material(ROCK[0][1]).color.set(ROCK[0][1]).lerp(SNOW, weather.snow * 0.7);
  material(GRASS_COLOR, GRASS_FLEX).color.set(GRASS_COLOR).lerp(STRAW, dryness(weather) * 0.8).lerp(SNOW, weather.snow * 0.6);
}

// One instanced mesh per part: hundreds of trees cost only a few draw calls.
function scatter(parts, items, flex = 0) {
  const group = new THREE.Group();
  const dummy = new THREE.Object3D();
  for (const [geometry, color] of parts) {
    const mesh = new THREE.InstancedMesh(geometry, material(color, flex), items.length);
    if (flex) mesh.customDepthMaterial = TREE_SHADOW;
    items.forEach((item, i) => {
      dummy.position.set(item.x, item.h, item.z);
      dummy.rotation.y = item.turn;
      dummy.scale.setScalar(item.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.cells = items.map((item) => item.cell);
    group.add(mesh);
  }
  return group;
}

export function createScenery(world) {
  const items = { pine: [], oak: [], rock: [] };
  world.cells.forEach((cell, i) => {
    if (!isLand(world, i)) return;
    const x = (i % world.size) + 0.5, y = Math.floor(i / world.size) + 0.5;
    const place = { cell: { x: x - 0.5, y: y - 0.5 }, x: x - world.size / 2, z: y - world.size / 2, h: surfaceHeight(world, x, y) };
    if (cell.tree) items[cell.tree.kind].push({ ...place, scale: cell.tree.scale, turn: cell.tree.turn });
    if (cell.type === 'rock') items.rock.push({ ...place, scale: 0.7 + hash(i) * 0.7, turn: hash(i + 0.5) * 6.28 });
  });
  const group = new THREE.Group();
  group.add(scatter(TREES.pine, items.pine, TREE_FLEX), scatter(TREES.oak, items.oak, TREE_FLEX), scatter(ROCK, items.rock));
  return group;
}

const TUFTS_PER_CELL = 3;

function createTuft() {
  const blades = [];
  for (const [x, z, height, lean] of [[0, 0, 0.34, 0.1], [0.07, 0.04, 0.26, -0.3], [-0.06, 0.05, 0.24, 0.35]]) {
    const blade = new THREE.ConeGeometry(0.035, height, 3).translate(0, height / 2, 0).rotateZ(lean).translate(x, 0, z).toNonIndexed();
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
  world.cells.forEach((cell, i) => {
    if (cell.grassMax === 0 || !isLand(world, i)) return;
    for (let k = 0; k < TUFTS_PER_CELL; k++) {
      const seed = i * TUFTS_PER_CELL + k;
      const x = (i % world.size) + 0.12 + hash(seed) * 0.76;
      const y = Math.floor(i / world.size) + 0.12 + hash(seed + 0.31) * 0.76;
      tufts.push({ cell, x: x - world.size / 2, z: y - world.size / 2, h: surfaceHeight(world, x, y), turn: hash(seed + 0.7) * 6.28, size: 0.8 + hash(seed + 0.9) * 0.6 });
    }
  });

  const mesh = new THREE.InstancedMesh(TUFT, material(GRASS_COLOR, GRASS_FLEX), tufts.length);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  const update = () => {
    tufts.forEach((t, i) => {
      dummy.position.set(t.x, t.h, t.z);
      dummy.rotation.y = t.turn;
      dummy.scale.setScalar(t.cell.grass < 0.08 ? 0 : t.size * (0.35 + t.cell.grass));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  update();
  return { group: mesh, update };
}
