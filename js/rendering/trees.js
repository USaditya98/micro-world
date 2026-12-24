import * as THREE from 'three';
import { SEASON_DAYS, SEASONS } from '../data/climate.js';
import { FOREST, TREES, WIND } from '../data/trees.js';
import { leafage } from '../simulation/trees.js';
import { isLand } from '../world/grid.js';
import { surfaceHeight } from './terrain.js';
import { swayInWind } from './wind.js';

// Draws the forest as the simulation describes it: size from growth, leaves from
// the season and health, and colour from kind, thirst, disease and decay.

const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const WIDTH = 1.25, HEIGHT = 1.7;
const TRUNK_FLEX = 0.05;
const LEAF_FLUTTER = 0.035;

const flat = () => new THREE.MeshStandardMaterial({ flatShading: true, roughness: 1 });
// Shared by every rebuild, so editing stays quick. Each tree brings its own colour.
const WOOD = swayInWind(flat(), TRUNK_FLEX);
const LEAVES = swayInWind(flat(), TRUNK_FLEX, LEAF_FLUTTER);
// Shadows have to bend along with the trees that cast them.
const SHADOW = swayInWind(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), TRUNK_FLEX);

let faint = false;
export function fadeTrees(on) {
  if (on === faint) return;
  faint = on;
  for (const material of [WOOD, LEAVES]) {
    Object.assign(material, { transparent: on, opacity: on ? 0.18 : 1, depthWrite: !on, needsUpdate: true });
  }
}

const loose = (geometry) => (geometry.index ? geometry.toNonIndexed() : geometry);
const cone = (radius, height, y, sides = 7) => [new THREE.ConeGeometry(radius, height, sides), [0, y, 0]];
const ball = (radius, x, y, z, tall = 1) => [new THREE.IcosahedronGeometry(radius, 0).scale(1, tall, 1), [x, y, z]];

// A trunk with bare branches, which show when the leaves are gone.
function skeleton(low, high, height, branches) {
  const pieces = [new THREE.CylinderGeometry(high, low, height, 5).translate(0, height / 2 - 0.05, 0)];
  for (const [y, length, turn, lean] of branches) {
    pieces.push(new THREE.CylinderGeometry(high * 0.25, high * 0.6, length, 4).translate(0, length / 2, 0).rotateZ(lean).rotateY(turn).translate(0, y, 0));
  }
  const positions = pieces.flatMap((piece) => [...loose(piece).getAttribute('position').array]);
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// wood is the trunk. Each clump of leaves is a shape and the point it grows from.
// perch is where a bird sits.
const SHAPES = {
  maple: {
    bark: '#6d5240', perch: 1.9,
    wood: skeleton(0.15, 0.08, 1.2, [[0.7, 0.8, 0.3, 0.8], [0.8, 0.75, 2.4, 0.75], [0.95, 0.75, 4.3, 0.5], [1.05, 0.7, 1.2, 0.2]]),
    leaves: [ball(0.72, 0, 1.25, 0, 0.85), ball(0.5, -0.34, 1.5, 0.18, 0.9), ball(0.46, 0.3, 1.72, -0.1, 0.95)],
  },
  larch: {
    bark: '#7b5a45', perch: 2.4,
    wood: skeleton(0.12, 0.04, 2.4, [[0.6, 0.44, 0.4, 1.35], [0.95, 0.4, 2.6, 1.3], [1.3, 0.33, 4.6, 1.25], [1.6, 0.26, 1.4, 1.2], [1.9, 0.18, 3.4, 1.15]]),
    leaves: [cone(0.46, 1.1, 1, 6), cone(0.36, 0.95, 1.62, 6), cone(0.22, 0.8, 2.2, 6)],
  },
  alder: {
    bark: '#55493f', perch: 1.9,
    wood: skeleton(0.1, 0.05, 1.65, [[0.7, 0.5, 0.2, 0.7], [0.95, 0.46, 2.3, 0.65], [1.2, 0.4, 4.2, 0.6], [1.4, 0.32, 1, 0.4]]),
    leaves: [ball(0.46, 0, 1, 0, 1.05), ball(0.4, 0.06, 1.45, -0.05, 1.1), ball(0.26, -0.02, 1.9, 0.04, 1.2)],
  },
  pine: {
    bark: '#6b4630', perch: 2.3,
    wood: skeleton(0.13, 0.05, 2.2, [[0.7, 0.42, 0, 1.2], [0.95, 0.4, 2.2, 1.2], [1.25, 0.34, 4.1, 1.15], [1.5, 0.28, 1.1, 1.1], [1.75, 0.22, 3.2, 1.05]]),
    leaves: [cone(0.62, 1, 0.95), cone(0.48, 0.9, 1.5), cone(0.32, 0.8, 2.05)],
  },
  oak: {
    bark: '#7a5236', perch: 1.85,
    wood: skeleton(0.16, 0.09, 1.1, [[0.75, 0.75, 0.5, 0.75], [0.85, 0.7, 2.6, 0.7], [0.95, 0.8, 4.5, 0.45], [1, 0.75, 1.4, 0.2]]),
    leaves: [ball(0.66, 0, 1.3, 0), ball(0.44, 0.38, 1.05, 0.2), ball(0.4, -0.3, 1.65, -0.12)],
  },
  birch: {
    bark: '#e4e0d4', perch: 2.05,
    wood: skeleton(0.085, 0.045, 1.85, [[0.9, 0.5, 0.4, 0.55], [1.15, 0.48, 2.5, 0.5], [1.4, 0.4, 4.4, 0.45], [1.6, 0.35, 1.3, 0.35]]),
    leaves: [ball(0.38, 0, 1.15, 0, 1.25), ball(0.34, 0.1, 1.62, 0.06, 1.25), ball(0.24, -0.04, 2.05, -0.03, 1.3)],
  },
  willow: {
    bark: '#6f6046', perch: 1.7,
    wood: skeleton(0.19, 0.1, 1, [[0.8, 0.75, 0.2, 0.95], [0.85, 0.75, 2.3, 0.95], [0.85, 0.75, 4.4, 0.9], [0.95, 0.6, 1.3, 0.3]]),
    // A dome over a skirt of hanging twigs.
    leaves: [
      [new THREE.CylinderGeometry(0.52, 0.8, 0.85, 8, 1), [0, 0.98, 0]],
      [new THREE.IcosahedronGeometry(0.62, 0).scale(1, 0.72, 1), [0, 1.42, 0]],
      [new THREE.CylinderGeometry(0.2, 0.34, 0.75, 6, 1), [0.55, 0.78, 0.3]],
    ],
  },
};
for (const shape of Object.values(SHAPES)) {
  shape.wood.scale(WIDTH, HEIGHT, WIDTH);
  shape.leaves = shape.leaves.map(([geometry, [x, y, z]]) => ({
    geometry: loose(geometry).scale(WIDTH, HEIGHT, WIDTH).translate(x * WIDTH, y * HEIGHT, z * WIDTH),
    from: new THREE.Vector3(x * WIDTH, y * HEIGHT, z * WIDTH),
  }));
}

// Leaf colours by season, one for each clump.
const PALETTE = {
  maple: { spring: ['#8dbb4e', '#9cc75b', '#a8d166'], summer: ['#5f9a45', '#6da74e', '#7ab257'], autumn: ['#c2402c', '#d6552f', '#e0713a'], winter: ['#8a6658', '#8a6658', '#8a6658'] },
  larch: { spring: ['#8fc06a', '#9bcb75', '#a7d480'], summer: ['#6c9f5d', '#77aa66', '#82b46f'], autumn: ['#d9a233', '#e4b140', '#edc155'], winter: ['#a08a5a', '#a08a5a', '#a08a5a'] },
  alder: { spring: ['#6fa552', '#7bb05c', '#87ba66'], summer: ['#4d8147', '#598c50', '#649659'], autumn: ['#8f9a4a', '#9ba553', '#a7af5c'], winter: ['#7d7358', '#7d7358', '#7d7358'] },
  oak: { spring: ['#7fb04a', '#90bf58', '#9ccb62'], summer: ['#6f9c3d', '#7fab47', '#8ab651'], autumn: ['#c9772f', '#d99236', '#e0a83f'], winter: ['#8a7658', '#978363', '#a08c6c'] },
  birch: { spring: ['#a3cc5c', '#b0d568', '#bddd78'], summer: ['#86b850', '#93c25a', '#a2cd66'], autumn: ['#e2b93b', '#ecc84c', '#f2d566'], winter: ['#b59b5a', '#b59b5a', '#b59b5a'] },
  willow: { spring: ['#9fbf6a', '#abc976', '#a5c470'], summer: ['#7fa35c', '#8bae66', '#85a861'], autumn: ['#c2b04a', '#cdbb56', '#c8b650'], winter: ['#9a8d58', '#9a8d58', '#9a8d58'] },
  pine: { spring: ['#2f6448', '#397455', '#468462'] },
};
PALETTE.pine.summer = PALETTE.pine.spring;
PALETTE.pine.autumn = PALETTE.pine.spring;
PALETTE.pine.winter = PALETTE.pine.spring;
for (const seasons of Object.values(PALETTE)) for (const id of Object.keys(seasons)) seasons[id] = seasons[id].map((hex) => new THREE.Color(hex));
const TURN_DAYS = 6;
const SNOW = new THREE.Color('#eef4f7');
const PARCHED = new THREE.Color('#b08d4a');
const SICKLY = new THREE.Color('#8f8a45');
const DEADWOOD = new THREE.Color('#8b8378');
const ROTTEN = new THREE.Color('#5a4636');

// Colours of each kind today, before a tree's own health is counted.
function coloursOf(world, kind) {
  const days = world.clock.day - 1 + world.clock.hour / 24;
  const at = Math.floor(days / SEASON_DAYS);
  const turned = Math.min(1, (days - at * SEASON_DAYS) / TURN_DAYS);
  const now = PALETTE[kind][SEASONS[at % SEASONS.length].id];
  // A new world starts in full spring colour, with no winter before it.
  const before = at === 0 ? now : PALETTE[kind][SEASONS[(at + SEASONS.length - 1) % SEASONS.length].id];
  return now.map((color, i) => before[i].clone().lerp(color, turned));
}

// The drawn size of a tree. Saplings start as slender shoots.
const sizeOf = (growth, build) => build * (0.1 + 0.9 * growth ** 0.8);
export const perchOf = (tree) => SHAPES[tree.kind].perch * HEIGHT * sizeOf(tree.growth, tree.build);

const SPARE = 60;
const EASE = 2.2;

export function createTrees(world) {
  const group = new THREE.Group();
  const cells = [];
  world.cells.forEach((cell, i) => { if (cell.type === 'soil' && isLand(world, i)) cells.push(i); });
  const kinds = {};
  for (const [kind, shape] of Object.entries(SHAPES)) {
    const capacity = Math.min(cells.length, cells.filter((i) => world.cells[i].tree?.kind === kind).length + SPARE);
    const make = (geometry, material) => {
      const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, capacity));
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, capacity) * 3).fill(1), 3);
      mesh.customDepthMaterial = SHADOW;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      // Drawn after the heatmap, for when trees are see-through.
      mesh.renderOrder = 3;
      mesh.userData.cells = [];
      group.add(mesh);
      return mesh;
    };
    kinds[kind] = { shape, capacity, trees: [], wood: make(shape.wood, WOOD), leaves: shape.leaves.map(({ geometry }) => make(geometry, LEAVES)) };
  }

  // What each tree looks like now, easing towards what the simulation says.
  let views = new Map();
  let full = false;
  const dummy = new THREE.Object3D();
  const clump = new THREE.Matrix4();
  const color = new THREE.Color();
  const axis = new THREE.Vector3();
  const lean = new THREE.Quaternion();

  function goals(tree) {
    const standing = tree.dead && tree.wood <= FOREST.falls ? 1 : 0;
    const health = tree.health / 100;
    return {
      size: sizeOf(tree.growth, tree.build) * (tree.dead ? 0.55 + 0.45 * Math.min(1, tree.wood / FOREST.falls) : 1),
      leaves: tree.dead ? 0 : leafage(tree.kind, world.clock) * Math.min(1, 0.4 + health * 0.85),
      fallen: standing,
    };
  }

  function draw(view, kind, k) {
    const { wood, leaves, shape } = kind;
    dummy.position.set(view.x, view.h, view.z);
    dummy.quaternion.setFromAxisAngle(axis.set(0, 1, 0), view.tree.turn);
    if (view.fallen > 0.001) dummy.quaternion.premultiply(lean.setFromAxisAngle(axis.set(WIND.y, 0, -WIND.x), view.fallen * 1.5));
    dummy.scale.set(view.size * (0.75 + 0.25 * view.tree.growth), view.size, view.size * (0.75 + 0.25 * view.tree.growth));
    dummy.updateMatrix();
    wood.setMatrixAt(k, dummy.matrix);
    leaves.forEach((mesh, c) => {
      const { from } = shape.leaves[c];
      const s = Math.max(0.001, view.leaves);
      clump.makeScale(s, s, s).setPosition(from.x * (1 - s), from.y * (1 - s), from.z * (1 - s));
      mesh.setMatrixAt(k, clump.premultiply(dummy.matrix));
    });
  }

  const touched = ({ wood, leaves }) => { for (const mesh of [wood, ...leaves]) mesh.instanceMatrix.needsUpdate = true; };

  // Reads the simulation. Call after each hour.
  function update() {
    const next = new Map();
    for (const kind of Object.values(kinds)) kind.trees = [];
    full = false;
    for (const i of cells) {
      const { tree } = world.cells[i];
      if (!tree) continue;
      const kind = kinds[tree.kind];
      if (kind.trees.length >= kind.capacity) { full = true; continue; }
      let view = views.get(tree);
      const goal = goals(tree);
      if (!view) {
        const cx = i % world.size, cy = Math.floor(i / world.size);
        // Off the middle a little, so the forest does not look planted in rows.
        const x = cx + 0.5 + (hash(i) - 0.5) * 0.3, y = cy + 0.5 + (hash(i + 0.5) - 0.5) * 0.3;
        view = { tree, cell: { x: cx, y: cy }, x: x - world.size / 2, z: y - world.size / 2, h: surfaceHeight(world, x, y), ...goal };
        // New shoots rise from the ground.
        if (views.size && tree.growth < FOREST.young) view.size = 0;
      }
      view.goal = goal;
      next.set(tree, view);
      kind.trees.push(view);
    }
    views = next;

    const snow = world.weather.snow;
    for (const [id, kind] of Object.entries(kinds)) {
      const today = coloursOf(world, id);
      const bark = new THREE.Color(kind.shape.bark);
      kind.trees.forEach((view, k) => {
        const { tree } = view;
        draw(view, kind, k);
        color.copy(bark);
        if (tree.dead) color.lerp(DEADWOOD, 0.8).lerp(ROTTEN, Math.max(0, 1 - tree.wood) * 0.8);
        kind.wood.setColorAt(k, color.lerp(SNOW, snow * 0.35));
        const dry = Math.min(1, Math.max(0, (70 - tree.health) / 50));
        kind.leaves.forEach((mesh, c) => {
          color.copy(today[c]).lerp(PARCHED, dry * 0.75).lerp(SICKLY, Math.min(0.7, tree.disease * 1.2)).lerp(SNOW, snow * 0.55);
          mesh.setColorAt(k, color.multiplyScalar(0.93 + hash(k * 3.1 + tree.turn) * 0.14));
        });
      });
      for (const mesh of [kind.wood, ...kind.leaves]) {
        mesh.count = kind.trees.length;
        mesh.instanceColor.needsUpdate = true;
        mesh.userData.cells = kind.trees.map((view) => view.cell);
        // Clicks look at where the trees are now.
        mesh.boundingSphere = null;
      }
      touched(kind);
    }
  }

  // Growing, shedding and falling happen smoothly between the hours.
  function animate(dt) {
    const step = 1 - Math.exp(-dt * EASE);
    for (const kind of Object.values(kinds)) {
      let moved = false;
      kind.trees.forEach((view, k) => {
        let moving = false;
        for (const key of ['size', 'leaves', 'fallen']) {
          const gap = view.goal[key] - view[key];
          if (gap === 0) continue;
          view[key] = Math.abs(gap) < 0.002 ? view.goal[key] : view[key] + gap * step;
          moving = true;
        }
        if (moving) { draw(view, kind, k); moved = true; }
      });
      if (moved) touched(kind);
    }
  }

  update();
  return {
    group,
    update,
    animate,
    // True when more trees have grown than there was room for, and a rebuild is due.
    get full() { return full; },
    // A leafy tree picked at random, for leaves to fall from.
    leafyTree() {
      const { trees } = Object.values(kinds)[Math.floor(Math.random() * Object.keys(kinds).length)];
      const view = trees[Math.floor(Math.random() * trees.length)];
      if (!view || view.leaves < 0.05 || view.tree.growth < FOREST.young || view.tree.dead) return null;
      return { x: view.x, y: view.h, z: view.z, height: SHAPES[view.tree.kind].perch * HEIGHT * view.size, reach: 0.7 * view.size, kind: view.tree.kind, colour: coloursOf(world, view.tree.kind)[0] };
    },
    dispose() { for (const mesh of group.children) mesh.dispose(); },
  };
}

const LEAF_COUNT = 170;
// How many leaves are in the air while each kind of weather blows.
const TORN = { storm: 0.55, rain: 0.06 };

// Leaves drifting down from the trees that are losing them.
export function createFallingLeaves() {
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.13, 0.09), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 }), LEAF_COUNT);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(LEAF_COUNT * 3).fill(1), 3);
  mesh.frustumCulled = false;
  const leaves = Array.from({ length: LEAF_COUNT }, (_, i) => ({ live: false, phase: i * 2.4, x: 0, y: 0, z: 0, floor: 0 }));
  const dummy = new THREE.Object3D();
  let owed = 0;

  function update(world, trees, dt, wind) {
    // In autumn the rate follows how fast the trees are really shedding.
    const day = { day: world.clock.day, hour: world.clock.hour };
    const shedding = Object.keys(TREES).filter((kind) => !TREES[kind].evergreen).some((kind) => { const now = leafage(kind, day); return now > 0 && now < 1 && leafage(kind, { ...day, day: day.day + 1 }) < now; });
    const rate = shedding ? 0.35 + wind * 0.65 : TORN[world.weather.type] ?? 0;
    owed = Math.min(6, owed + dt * rate * LEAF_COUNT * 0.3);
    let count = 0;
    for (const leaf of leaves) {
      if (!leaf.live) {
        if (owed < 1) continue;
        owed -= 1;
        const from = trees.leafyTree();
        if (!from || (!shedding && TREES[from.kind].evergreen)) continue;
        Object.assign(leaf, { live: true, x: from.x + (Math.random() - 0.5) * 2 * from.reach, y: from.y + from.height * (0.5 + Math.random() * 0.45), z: from.z + (Math.random() - 0.5) * 2 * from.reach, floor: from.y - 0.4, colour: from.colour });
      }
      leaf.phase += dt * 3;
      leaf.y -= dt * (0.55 + 0.25 * Math.sin(leaf.phase));
      leaf.x += dt * (WIND.x * wind * 3.2 + Math.sin(leaf.phase * 0.8) * 0.5);
      leaf.z += dt * (WIND.y * wind * 3.2 + Math.cos(leaf.phase * 0.7) * 0.5);
      const half = world.size / 2;
      const over = Math.abs(leaf.x) < half && Math.abs(leaf.z) < half;
      if (leaf.y < (over ? surfaceHeight(world, leaf.x + half, leaf.z + half) + 0.03 : leaf.floor)) { leaf.live = false; continue; }
      dummy.position.set(leaf.x, leaf.y, leaf.z);
      dummy.rotation.set(leaf.phase, leaf.phase * 0.6, Math.sin(leaf.phase));
      dummy.updateMatrix();
      mesh.setMatrixAt(count, dummy.matrix);
      mesh.setColorAt(count, leaf.colour);
      count += 1;
    }
    mesh.count = count;
    mesh.visible = count > 0;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  }
  return { mesh, update, clear: () => { for (const leaf of leaves) leaf.live = false; } };
}
