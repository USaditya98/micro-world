import * as THREE from 'three';
import { biomeOf, BIOMES } from '../data/biomes.js';
import { SEASONS } from '../data/climate.js';
import { seasonAt } from '../simulation/calendar.js';
import { FOREST, TREES, WIND } from '../data/trees.js';
import { leafage, stageOf } from '../simulation/trees.js';
import { cellAt, isLand, isWet, landBounds, streamNear } from '../world/grid.js';
import { NATIVE_BARK, NATIVE_LEAVES } from './native-colours.js';
import { surfaceHeight } from './terrain.js';
import { graphics } from '../core/graphics.js';
import { treeShapes, VARIANTS } from './tree-shapes.js';
import { waterUniforms } from './water-light.js';
import { leafMaterial, leafShadow } from './leaf-cards.js';
import { moveTree, pushedBy } from './wind.js';
import { inWeather } from './wet.js';

// Draws the forest as the simulation describes it: size from growth, leaves from
// the season and health, and colour from kind, thirst, disease and decay.

const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

const flat = (more) => new THREE.MeshStandardMaterial({ flatShading: true, roughness: 1, vertexColors: true, ...more });
const depth = () => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
// Shared by every rebuild, so editing stays quick. Each tree brings its own colour.
const WOOD = moveTree(flat(), { leafy: false });
const LEAVES = moveTree(flat({ side: THREE.DoubleSide }), { leafy: true });
// Shadows have to move along with the trees that cast them.
const WOOD_SHADOW = moveTree(depth(), { leafy: false });
const LEAF_SHADOW = moveTree(depth(), { leafy: true });

// For someone who walks among them: round trunks with bark, and leaves cut from a picture.
// Made when the first walk begins.
let fine = null;
const fineOnes = () => (fine ??= {
  wood: moveTree(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), { leafy: false, bark: true }), woodShadow: WOOD_SHADOW,
  leaves: moveTree(leafMaterial({ vertexColors: true }), { leafy: true, cut: true }), leafShadow: moveTree(leafShadow(), { leafy: true }),
  shapes: [2, 1].map((cards) => new Proxy({}, { get: (made, kind) => (made[kind] ??= treeShapes(kind, 1, cards)) })),
});

let faint = false;
export function fadeTrees(on) {
  if (on === faint) return;
  faint = on;
  for (const material of [WOOD, LEAVES]) {
    Object.assign(material, { transparent: on, opacity: on ? 0.2 : 1, needsUpdate: true });
  }
}

// Shapes are made the first time a kind of tree is needed.
const DETAIL = globalThis.matchMedia?.('(pointer: coarse)').matches ? 0.5 : 1;
const SHAPES = new Proxy({}, { get: (made, kind) => (made[kind] ??= treeShapes(kind, DETAIL)) });
// Lands wider than this draw trees far from the camera with fewer leaves and twigs, and
// leave out those that are well out of sight.
const WIDE = 60;
// Each step further out has a lighter shape. Trees change back a little nearer, so that
// none keeps switching.
const STEPS = [{ from: 0, detail: DETAIL }, { from: 44, detail: 0.5 }, { from: 105, detail: 0.3 }].filter(({ from, detail }) => !from || detail < DETAIL);
const NEARER = 0.87;
// Up to where someone on foot sees every twig, and up to where leaves are cut out at all.
const CLOSE = DETAIL < 1 ? [8, 24] : [17, 44];
// With little detail, only those right beside someone who walks.
const BESIDE = DETAIL < 1 ? 9 : 15;
// And of those no more than this many, as a thick wood holds three times the trees of a thin one.
const AROUND = 44;
// Smaller lands do the same once they carry more trees than this. Others wait until far out.
const MANY = 260, PATIENT = 3;
// The first step that is used, by how much detail is wanted.
const LEAST = [STEPS.length - 1, STEPS.findIndex(({ detail }) => detail <= 0.5), 0].map((step) => Math.max(0, step));
const OUTSIDE = 12;
const LIGHT = STEPS.map(({ from, detail }) => (from ? new Proxy({}, { get: (made, kind) => (made[kind] ??= treeShapes(kind, detail)) }) : SHAPES));
const BARK = { maple: '#7d6350', larch: '#8a6650', alder: '#665a4e', pine: '#7b5340', oak: '#80644c', birch: '#ece8dd', willow: '#7c6c52' };
Object.assign(BARK, NATIVE_BARK);
// Where many kinds grow together, two shapes of each are enough.
const FEWER = new Set(Object.values(BIOMES).filter((biome) => biome.trees.length > 8).flatMap((biome) => biome.trees));
const shapesOf = (kind) => (FEWER.has(kind) ? 2 : VARIANTS);
const variantOf = (tree) => Math.floor(hash(tree.turn) * shapesOf(tree.kind));

// Leaf colours by season. Each tree has its own mix of the three.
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
for (const [kind, looks] of Object.entries(NATIVE_LEAVES)) {
  const [spring, summer = spring, autumn = summer, winter = autumn] = looks.map((list) => list.split(' ').map((hex) => `#${hex}`));
  PALETTE[kind] = { spring, summer, autumn, winter };
}
for (const seasons of Object.values(PALETTE)) for (const id of Object.keys(seasons)) seasons[id] = seasons[id].map((hex) => new THREE.Color(hex));
const TURN_DAYS = 6;
const SNOW = new THREE.Color('#eef4f7');
const PARCHED = new THREE.Color('#b08d4a');
const SICKLY = new THREE.Color('#8f8a45');
const DEADWOOD = new THREE.Color('#8b8378');
const CHARRED = new THREE.Color('#231f1e');
const ROTTEN = new THREE.Color('#5a4636');

// Colours of each kind today, before a tree's own health is counted.
function coloursOf(world, kind) {
  const { count, index, into } = seasonAt(world.clock, world.clock.day, world.clock.hour);
  const turned = Math.min(1, into / TURN_DAYS);
  const now = PALETTE[kind][SEASONS[index].id];
  // A new world starts in full spring colour, with no winter before it.
  const before = count <= 0 ? now : PALETTE[kind][SEASONS[(index + SEASONS.length - 1) % SEASONS.length].id];
  return now.map((color, i) => before[i].clone().lerp(color, turned));
}

// The drawn size of a tree. Saplings start as slender shoots.
const sizeOf = (growth, build) => build * (0.03 + 0.97 * growth ** 0.8);
const tallness = (tree) => 0.92 + 0.16 * hash(tree.turn * 3.3);
export const perchOf = (tree) => SHAPES[tree.kind][variantOf(tree)].perch * tallness(tree) * sizeOf(tree.growth, tree.build);

const SPARE = 30;
const EASE = 2.2;

export function createTrees(world) {
  const group = new THREE.Group();
  const wide = landBounds(world).radius * Math.SQRT2 > WIDE + 1;
  const cells = [];
  world.cells.forEach((cell, i) => { if (cell.type === 'soil' && isLand(world, i)) cells.push(i); });
  const sorts = [];
  for (const kind of biomeOf(world).trees) {
    const shapes = SHAPES[kind];
    shapes.slice(0, shapesOf(kind)).forEach((shape, variant) => {
      const now = cells.filter((i) => { const { tree } = world.cells[i]; return tree?.kind === kind && variantOf(tree) === variant; }).length;
      const capacity = Math.min(cells.length, now + SPARE) || 1;
      const make = (geometry, material, shadow, look) => {
        // The shape is shared; only what each tree looks like belongs to this build.
        const own = new THREE.BufferGeometry();
        for (const [name, attribute] of Object.entries(geometry.attributes)) own.setAttribute(name, attribute);
        own.setAttribute('look', look);
        const mesh = new THREE.InstancedMesh(own, material, capacity);
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3);
        mesh.customDepthMaterial = shadow;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        // Drawn after the heatmap and the river, for when trees are see-through.
        mesh.renderOrder = 5;
        mesh.userData.cells = [];
        group.add(mesh);
        return mesh;
      };
      const layer = (drawn, look3 = { wood: WOOD, woodShadow: WOOD_SHADOW, leaves: LEAVES, leafShadow: LEAF_SHADOW }) => {
        const look = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
        return { look, trees: [], wood: make(drawn.wood, look3.wood, look3.woodShadow, look), leaves: make(drawn.leaves, look3.leaves, look3.leafShadow, look) };
      };
      sorts.push({ kind, variant, shape, capacity, trees: [], refine() { if (this.layers.length === LIGHT.length) for (const made of fineOnes().shapes) this.layers.push(layer(made[kind][variant], fine)); }, layers: LIGHT.map((made) => layer(made[kind][variant])) });
    });
  }
  const sortOf = (tree) => sorts.find((sort) => sort.kind === tree.kind && sort.variant === variantOf(tree));

  // What each tree looks like now, easing towards what the simulation says.
  let views = new Map();
  let full = false;
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const axis = new THREE.Vector3();
  const lean = new THREE.Quaternion();

  const { clock } = world;
  function goals(tree) {
    const { evergreen } = TREES[tree.kind];
    const stage = stageOf(tree);
    const broken = tree.broken ?? 0;
    // Trees of a kind do not all turn on the same day.
    const early = (hash(tree.turn * 7.7) - 0.5) * 3;
    const day = Math.max(1, clock.day + early);
    const leaves = tree.dead ? 0 : leafage(tree.kind, { ...clock, day }) * Math.min(1, 0.4 + (tree.health / 100) * 0.85);
    // Saplings are a shoot with a few leaves. Limbs come with the years, and old
    // and storm-beaten trees have lost some.
    const conifer = SHAPES[tree.kind][0].conifer;
    const filled = conifer ? 1 : Math.min(1, 0.3 + tree.growth * 0.95);
    const limbs = filled * (stage === 'old' ? 0.86 : 1) * (1 - broken * 0.55) * (tree.dead ? 0.45 + 0.4 * tree.wood : 1);
    return {
      size: sizeOf(tree.growth, tree.build) * (tree.dead ? 0.55 + 0.45 * Math.min(1, tree.wood / FOREST.falls) : 1),
      leaves: evergreen ? leaves * (stage === 'old' ? 0.9 : 1) : leaves,
      limbs,
      girth: 0.62 + 0.4 * tree.growth + (stage === 'old' ? 0.22 : 0),
      fallen: tree.dead && tree.wood <= FOREST.falls ? 1 : 0,
    };
  }

  // Where a tree stands, how it leans, and how large it is.
  function stand(view) {
    const { tree } = view;
    dummy.position.set(view.x, view.h, view.z);
    dummy.quaternion.setFromAxisAngle(axis.set(0, 1, 0), tree.turn);
    // Few trees stand perfectly straight.
    dummy.quaternion.premultiply(lean.setFromAxisAngle(axis.set(Math.cos(tree.turn * 5), 0, Math.sin(tree.turn * 5)), 0.075 * hash(tree.turn * 2.1)));
    if (view.fallen > 0.001) dummy.quaternion.premultiply(lean.setFromAxisAngle(axis.set(WIND.y, 0, -WIND.x), view.fallen * 1.5));
    const wide = view.size * (0.72 + 0.28 * tree.growth) * (0.88 + 0.26 * hash(tree.turn * 4.9));
    dummy.scale.set(wide, view.size * tallness(tree), wide);
    dummy.updateMatrix();
  }

  function draw(view, { wood, leaves, look }, k) {
    const { tree } = view;
    stand(view);
    wood.setMatrixAt(k, dummy.matrix);
    leaves.setMatrixAt(k, dummy.matrix);
    look.setXYZW(k, view.leaves, view.limbs, view.girth, tree.turn * 4);
  }

  const touched = ({ wood, leaves, look }) => { for (const o of [wood.instanceMatrix, leaves.instanceMatrix, look]) o.needsUpdate = true; };

  // Reads the simulation. Call after each hour.
  function update() {
    const next = new Map();
    for (const sort of sorts) sort.trees = [];
    full = false;
    for (const i of cells) {
      const { tree } = world.cells[i];
      if (!tree) continue;
      const sort = sortOf(tree);
      if (sort.trees.length >= sort.capacity) { full = true; continue; }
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
      sort.trees.push(view);
    }
    views = next;
    paint();
  }

  // Shares the trees out over the layers, and draws them as they are now.
  function paint() {
    const snow = world.weather.snow;
    const today = Object.fromEntries(biomeOf(world).trees.map((kind) => [kind, coloursOf(world, kind)]));
    for (const sort of sorts) {
      const colours = today[sort.kind];
      const bark = new THREE.Color(BARK[sort.kind]);
      for (const layer of sort.layers) layer.trees = [];
      for (const view of sort.trees) if (!view.hidden) (sort.layers[view.step ?? LEAST[graphics.values.detail]] ?? sort.layers[0]).trees.push(view);
      for (const layer of sort.layers) {
        layer.trees.forEach((view, k) => {
          const { tree } = view;
          draw(view, layer, k);
          color.copy(bark);
          if (tree.cause === 'lightning' || tree.cause === 'fire') color.lerp(CHARRED, 0.85);
          else if (tree.dead) color.lerp(DEADWOOD, 0.8).lerp(ROTTEN, Math.max(0, 1 - tree.wood) * 0.8);
          layer.wood.setColorAt(k, color.lerp(SNOW, snow * 0.35));
          const dry = Math.min(1, Math.max(0, (70 - tree.health) / 50));
          const own = hash(tree.turn * 6.1) * 2, first = Math.min(1, Math.floor(own));
          color.copy(colours[first]).lerp(colours[first + 1], own - first);
          color.lerp(PARCHED, dry * 0.75).lerp(SICKLY, Math.min(0.7, tree.disease * 1.2)).lerp(SNOW, snow * 0.55);
          layer.leaves.setColorAt(k, color.multiplyScalar(1.04 + hash(tree.turn * 9.2) * 0.2));
        });
        for (const mesh of [layer.wood, layer.leaves]) {
          mesh.count = layer.trees.length;
          mesh.visible = mesh.count > 0;
          mesh.instanceColor.needsUpdate = true;
          mesh.userData.cells = layer.trees.map((view) => view.cell);
          // Clicks look at where the trees are now.
          mesh.boundingSphere = null;
        }
        touched(layer);
      }
    }
  }

  // Trees that only stand in the country around the land, for someone who walks in it. They are
  // of the kinds that grow here, and follow the seasons. places: { x, h, z, near, roll: (k) => 0..1 }
  const facing = new THREE.Vector3();
  function inView(camera) {
    camera.getWorldDirection(facing);
    const { x, z } = camera.position, yaw = Math.atan2(facing.x, facing.z), half = Math.atan(Math.tan(THREE.MathUtils.degToRad(Math.max(camera.fov, 40) / 2)) * Math.max(1, camera.aspect)) + 0.42;
    // Straight up or down, everything around counts.
    const least = Math.abs(facing.y) > 0.8 ? -1 : Math.cos(Math.min(Math.PI, half));
    return (px, pz) => { const dx = px - x, dz = pz - z, far = Math.hypot(dx, dz); return far < 9 || (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / far > least; };
  }

  function plantAround(places) {
    const grown = [...views.values()].filter(({ tree }) => tree.growth > 0.4 && !tree.dead).map(({ tree }) => tree.kind);
    const kinds = grown.length > 8 ? grown : biomeOf(world).trees;
    const around = new THREE.Group(), stands = new Map();
    for (const { x, h, z, near, roll } of places) {
      const tree = { kind: kinds[Math.floor(roll(1) * kinds.length)], turn: roll(2) * Math.PI * 2, build: 0.85 + roll(3) * 0.3, growth: 0.65 + roll(4) * 0.35, age: 20, health: 95, disease: 0 };
      const cut = near && graphics.values.detail > 0 && DETAIL === 1;
      // With little detail all of a kind grow alike out there, and are drawn in one go.
      const made = graphics.values.detail > 0 ? (cut ? fineOnes().shapes[1] : LIGHT[near ? 0 : LIGHT.length - 1])[tree.kind][variantOf(tree)] : LIGHT[near ? Math.min(1, LIGHT.length - 1) : LIGHT.length - 1][tree.kind][0];
      if (!stands.has(made)) stands.set(made, []);
      stands.get(made).push({ tree, x, z, h, cut });
    }
    const layers = [...stands].map(([made, trees]) => {
      const look = new THREE.InstancedBufferAttribute(new Float32Array(trees.length * 4), 4);
      const [wood, leaves] = (trees[0].cut ? [[made.wood, fine.wood], [made.leaves, fine.leaves]] : [[made.wood, WOOD], [made.leaves, LEAVES]]).map(([geometry, material]) => {
        const own = new THREE.BufferGeometry();
        for (const [name, attribute] of Object.entries(geometry.attributes)) own.setAttribute(name, attribute);
        own.setAttribute('look', look);
        const mesh = new THREE.InstancedMesh(own, material, trees.length);
        mesh.frustumCulled = false;
        around.add(mesh);
        return mesh;
      });
      return { look, trees, wood, leaves };
    });
    const paintAround = () => {
      for (const layer of layers) {
        layer.trees.forEach((view, k) => {
          const { tree } = view, colours = coloursOf(world, tree.kind);
          Object.assign(view, goals(tree), { fallen: 0 });
          draw(view, layer, k);
          layer.wood.setColorAt(k, color.set(BARK[tree.kind]).lerp(SNOW, world.weather.snow * 0.35));
          layer.leaves.setColorAt(k, color.copy(colours[0]).lerp(colours[2], hash(tree.turn * 6.1)).lerp(SNOW, world.weather.snow * 0.55));
        });
        layer.wood.instanceColor.needsUpdate = layer.leaves.instanceColor.needsUpdate = true;
        touched(layer);
      }
    };
    paintAround();
    // Only what is in view, in the first places of each list.
    const lookAround = (camera) => {
      const seen = inView(camera);
      for (const layer of layers) {
        layer.trees = (layer.every ??= layer.trees).filter((view) => seen(view.x, view.z));
        layer.wood.count = layer.leaves.count = layer.trees.length;
      }
      paintAround();
    };
    return { group: around, paint: paintAround, lookFrom: lookAround, dispose: () => around.children.forEach((mesh) => mesh.dispose()) };
  }

  // Called now and then with the camera.
  const frustum = new THREE.Frustum(), sight = new THREE.Matrix4(), ball = new THREE.Sphere(new THREE.Vector3(), OUTSIDE);
  // all: for someone who stands among them. Those out of sight are drawn if they are close, for
  // their shadows, or would come into view with a small turn.
  // Nothing further than reach is drawn.
  function lookFrom(camera, all = false, reach = Infinity) {
    const least = LEAST[graphics.values.detail], scale = wide || views.size > MANY ? 1 : PATIENT;
    frustum.setFromProjectionMatrix(sight.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let changed = false, nearest = Infinity;
    const seen = inView(camera);
    const detailed = all;
    let close = graphics.values.detail > 0 ? CLOSE[1] : BESIDE;
    if (detailed && !graphics.values.detail) {
      const beside = [];
      for (const view of views.values()) { const away = camera.position.distanceTo(ball.center.set(view.x, view.h, view.z)); if (away < BESIDE) beside.push(away); }
      if (beside.length > AROUND) close = beside.sort((a, b) => a - b)[AROUND];
    }
    if (detailed) for (const sort of sorts) if (sort.trees.length) sort.refine();
    // Smaller lands are seen as a whole, so there all the trees change together.
    const together = !wide && !all;
    if (together) for (const view of views.values()) nearest = Math.min(nearest, camera.position.distanceTo(ball.center.set(view.x, view.h, view.z)));
    for (const view of views.values()) {
      ball.center.set(view.x, view.h, view.z);
      const away = together ? nearest : camera.position.distanceTo(ball.center), now = view.step ?? least;
      const hidden = away > reach || (all ? !seen(view.x, view.z) : !frustum.intersectsSphere(ball));
      let step = STEPS.findLastIndex(({ from }) => away >= from * scale);
      if (detailed && away < close * (now >= STEPS.length ? 1.08 : 1)) {
        // Not back and forth for someone who stands right at the limit.
        step = STEPS.length + (graphics.values.detail > 1 && away < CLOSE[0] * (now === STEPS.length ? 1.12 : 1) ? 0 : 1);
        if (hidden === Boolean(view.hidden) && step === now) continue;
        Object.assign(view, { hidden, step });
        changed = true;
        continue;
      }
      if (now < STEPS.length && step < now && away > STEPS[now].from * scale * NEARER) step = now;
      step = Math.max(step, least);
      if (hidden === Boolean(view.hidden) && step === now) continue;
      Object.assign(view, { hidden, step });
      changed = true;
    }
    if (changed) paint();
  }

  // Growing, shedding and falling happen smoothly between the hours.
  function animate(dt) {
    const step = 1 - Math.exp(-dt * EASE);
    // The trees out of sight only need their numbers.
    for (const layer of sorts.flatMap((sort) => sort.layers)) {
      let moved = false;
      layer.trees.forEach((view, k) => {
        let moving = false;
        for (const key of ['size', 'leaves', 'limbs', 'girth', 'fallen']) {
          const gap = view.goal[key] - view[key];
          if (gap === 0) continue;
          view[key] = Math.abs(gap) < 0.002 ? view.goal[key] : view[key] + gap * step;
          moving = true;
        }
        if (moving) { draw(view, layer, k); moved = true; }
      });
      if (moved) touched(layer);
    }
  }

  update();
  return {
    group,
    update,
    animate,
    lookFrom,
    plantAround,
    // True when more trees have grown than there was room for, and a rebuild is due.
    get full() { return full; },
    // Trunks that nobody can walk through.
    trunks: () => [...views.values()].filter((view) => view.tree.growth >= FOREST.blocks && !view.goal.fallen).map((view) => ({ x: view.x, z: view.z, h: view.h, tree: view.tree, r: 0.12 + 0.16 * view.goal.size })),
    // Everything standing, with how wide and how dark it shades the ground.
    shades: () => [...views.values()].filter((view) => view.goal.size > 0.12 && !view.goal.fallen).flatMap((view) => {
      const { shape } = sortOf(view.tree);
      return [[view.x, view.z, Math.max(0.5, shape.reach * view.goal.size * 1.25), 0.12 + 0.22 * view.goal.leaves], [view.x, view.z, 0.25 + 0.3 * view.goal.size, 0.4]];
    }),
    // Trees that lightning struck or fire killed within the last day.
    smouldering: () => [...views.values()].filter(({ tree }) => (tree.cause === 'lightning' || tree.cause === 'fire') && tree.dead <= 25).map((view) => ({ tree: view.tree, x: view.x, y: view.h, z: view.z, height: sortOf(view.tree).shape.perch * view.size })),
    // A branch to sit on, near some place if there is one.
    branch(near, reach) {
      let found = null;
      for (let tries = 0; tries < 30; tries++) {
        const sort = sorts[Math.floor(Math.random() * sorts.length)];
        const view = sort.trees[Math.floor(Math.random() * sort.trees.length)];
        if (!view || view.tree.growth < 0.45 || view.goal.fallen) continue;
        const limb = sort.shape.branches[Math.floor(Math.random() * sort.shape.branches.length)];
        // Palms have none.
        if (!limb || limb.order > view.limbs * 0.95) continue;
        found = { tree: view.tree, limb };
        if (Math.hypot(view.x - near.x, view.z - near.z) < reach) break;
      }
      return found;
    },
    // Puts the branch's place now into out, swaying with the tree, or says it is gone.
    branchAt({ tree, limb }, out) {
      const view = views.get(tree);
      if (!view || view.goal.fallen || limb.order > view.limbs) return false;
      stand(view);
      const up = limb.at.y * dummy.scale.y;
      out.copy(limb.at);
      out.y += limb.rise * Math.max(view.leaves, 0.04) - 0.02;
      out.applyMatrix4(dummy.matrix);
      const push = pushedBy(view.x, view.z, limb.at.y, view.girth, tree.turn * 4) * (up > 0 ? 1 : 0);
      out.x += WIND.x * push;
      out.z += WIND.y * push;
      return true;
    },
    // A leafy tree picked at random, for leaves to fall from.
    leafyTree() {
      const { trees, shape } = sorts[Math.floor(Math.random() * sorts.length)];
      const view = trees[Math.floor(Math.random() * trees.length)];
      if (!view || view.leaves < 0.05 || view.tree.growth < FOREST.young || view.tree.dead) return null;
      return { x: view.x, y: view.h, z: view.z, height: shape.perch * view.size, reach: shape.reach * view.size, kind: view.tree.kind, colour: coloursOf(world, view.tree.kind)[0] };
    },
    dispose() { for (const mesh of group.children) { mesh.dispose(); mesh.geometry.dispose(); } },
  };
}

const LEAF_COUNT = 170;
// Leaves lying on the water, and how many seconds they stay up.
const AFLOAT = 150;
const FLOATS = 55;
// How many leaves are in the air while each kind of weather blows.
const TORN = { storm: 0.55, hail: 0.6, windy: 0.3, blizzard: 0.3, rain: 0.06 };

// Trees that bloom for insects drop their petals in spring.
const PETALS = {
  willow: '#e9e6a8', white_willow: '#e9e6a8', arctic_willow: '#ead9b0', maple: '#dfe39c', nagkesar: '#fdfaf0', wild_durian: '#f2e4ca', pali: '#fdf3e2', black_dammar: '#f5efd8', jamun: '#f9f6e8',
  kindal: '#f1ecd2', ben_teak: '#cbaade', teak: '#fbf9f2', mango: '#f5e2b2', nilgiri_rhododendron: '#c92a42', tree_rhododendron: '#cf2c42', pongam: '#e0c8ea', dipterocarp: '#f6cfd8', umbrella_thorn: '#f9f4de',
  marula: '#f0cbc2', sausage_tree: '#96303f', fever_tree: '#f5d855', brazil_nut: '#f7edc2', rubber_tree: '#f4f0c8', red_gum: '#fcf8e6', twisted_acacia: '#f9f2d6', ghaf: '#f3e49c', jujube: '#ebe9ac', tamarisk: '#eebfd0',
};
const petals = Object.fromEntries(Object.entries(PETALS).map(([kind, hex]) => [kind, new THREE.Color(hex)]));

// Leaves drifting down from the trees that are losing them.
// Round in the middle and pointed at both ends.
function leafShape() {
  const shape = new THREE.CircleGeometry(0.085, 10), at = shape.getAttribute('position');
  for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) * 0.62 * (1 - 0.35 * Math.abs(at.getX(i) / 0.085)));
  return shape;
}

export function createFallingLeaves() {
  const mesh = new THREE.InstancedMesh(leafShape(), inWeather(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 })), LEAF_COUNT + AFLOAT);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array((LEAF_COUNT + AFLOAT) * 3).fill(1), 3);
  mesh.frustumCulled = false;
  const leaves = Array.from({ length: LEAF_COUNT }, (_, i) => ({ live: false, phase: i * 2.4, x: 0, y: 0, z: 0, floor: 0 }));
  const afloat = Array.from({ length: AFLOAT }, () => ({ left: 0 }));
  const dummy = new THREE.Object3D();
  let owed = 0, oldest = 0;

  // The height of the water at a place, or nothing where the land is dry.
  function waterAt(world, x, y) {
    const cell = cellAt(world, Math.floor(x), Math.floor(y));
    if (!isWet(world, cell)) return null;
    const top = cell.river ?? waterUniforms.waterHeight.value;
    return top > surfaceHeight(world, x, y) + 0.02 ? top : null;
  }

  // Leaves on the water turn slowly, and go where the wind and the current take them.
  function float(world, dt, wind, count) {
    const half = world.size / 2;
    // High enough to clear the waves.
    const clear = 0.03 + wind * wind * 0.1;
    for (const leaf of afloat) {
      if (leaf.left <= 0) continue;
      leaf.left -= dt;
      const px = leaf.x + half, py = leaf.z + half;
      const cell = cellAt(world, Math.floor(px), Math.floor(py));
      const flow = (cell?.river !== undefined && streamNear({ stream: world.river }, px - 0.5, py - 0.5, 2.2)) || streamNear(world, px - 0.5, py - 0.5) || null;
      const speed = cell?.river !== undefined ? 0.75 : 0.3;
      const vx = WIND.x * wind * 0.22 + (flow ? flow.x * speed : 0) + Math.sin(leaf.phase * 0.7) * 0.03;
      const vz = WIND.y * wind * 0.22 + (flow ? flow.y * speed : 0) + Math.cos(leaf.phase * 0.6) * 0.03;
      const next = waterAt(world, px + vx * dt * 4, py + vz * dt * 4);
      // At the bank they come to rest.
      if (next !== null) { leaf.x += vx * dt; leaf.z += vz * dt; leaf.top = next; }
      leaf.phase += dt;
      const size = Math.min(1, leaf.left / 4) * Math.min(1, (leaf.life - leaf.left) * 4 + 0.3) * (leaf.petal ? 0.8 : 1.25);
      const bob = waterUniforms.waterTime.value * 1.5 + leaf.x * 1.5;
      dummy.position.set(leaf.x, leaf.top + clear + Math.sin(bob) * 0.008, leaf.z);
      dummy.rotation.set(-Math.PI / 2 + Math.sin(bob) * 0.08, 0, leaf.turn + leaf.phase * 0.12);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      mesh.setMatrixAt(count, dummy.matrix);
      mesh.setColorAt(count, leaf.colour);
      count += 1;
    }
    dummy.scale.setScalar(1);
    return count;
  }

  // near: whoever walks sees what falls around them: { x, z }, or null from above.
  function update(world, trees, dt, wind, near = null) {
    // In autumn the rate follows how fast the trees are really shedding.
    const day = { ...world.clock };
    const shedding = biomeOf(world).trees.filter((kind) => !TREES[kind].evergreen).some((kind) => { const now = leafage(kind, day); return now > 0 && now < 1 && leafage(kind, { ...day, day: day.day + 1 }) < now; });
    const torn = TORN[world.weather.type] ?? 0, blooms = !shedding && !torn && SEASONS[seasonAt(world.clock).index].id === 'spring' && !(world.weather.snow > 0.1);
    const rate = shedding ? 0.35 + wind * 0.65 : blooms ? 0.45 + wind * 0.5 : torn;
    owed = Math.min(6, owed + dt * rate * LEAF_COUNT * 0.3);
    let count = 0;
    for (const leaf of leaves) {
      if (!leaf.live) {
        if (owed < 1) continue;
        owed -= 1;
        // Half of them come from trees beside water, where they have somewhere to float.
        let from = trees.leafyTree();
        // Of those further away nobody on foot would see anything.
        const close = (tree) => tree && Math.hypot(tree.x - near.x, tree.z - near.z) < 12, fits = (tree) => tree && (!near || close(tree)) && (!blooms || petals[tree.kind]);
        if (near || blooms) for (let tries = 0; tries < 40 && !fits(from); tries++) from = trees.leafyTree() ?? from;
        if (blooms && !(from && petals[from.kind])) continue;
        const wets = (tree) => tree && waterAt(world, tree.x + world.size / 2 + (Math.random() - 0.3) * 5, tree.z + world.size / 2 + (Math.random() - 0.5) * 5) !== null;
        if (!near && !blooms && Math.random() < 0.5) for (let tries = 0; tries < 8 && !wets(from); tries++) from = trees.leafyTree() ?? from;
        if (!from || (!shedding && !blooms && TREES[from.kind].evergreen)) continue;
        Object.assign(leaf, { live: true, x: from.x + (Math.random() - 0.5) * 2 * from.reach, y: from.y + from.height * (0.5 + Math.random() * 0.45), z: from.z + (Math.random() - 0.5) * 2 * from.reach, floor: from.y - 0.4, colour: blooms ? petals[from.kind] : from.colour, petal: blooms });
      }
      leaf.phase += dt * 3;
      leaf.y -= dt * (0.55 + 0.25 * Math.sin(leaf.phase)) * (leaf.petal ? 0.62 : 1);
      leaf.x += dt * (WIND.x * wind * 3.2 + Math.sin(leaf.phase * 0.8) * 0.5);
      leaf.z += dt * (WIND.y * wind * 3.2 + Math.cos(leaf.phase * 0.7) * 0.5);
      const half = world.size / 2;
      const over = Math.abs(leaf.x) < half && Math.abs(leaf.z) < half;
      const wet = over && !world.water.frozen && leaf.y < 6 ? waterAt(world, leaf.x + half, leaf.z + half) : null;
      if (leaf.y < (wet ?? (over ? surfaceHeight(world, leaf.x + half, leaf.z + half) : leaf.floor - 0.03)) + 0.03) {
        leaf.live = false;
        if (wet !== null) {
          const life = FLOATS * (0.6 + Math.random() * 0.6);
          Object.assign(afloat[oldest], { left: life, life, x: leaf.x, z: leaf.z, top: wet, turn: leaf.phase, phase: Math.random() * 40, colour: leaf.colour, petal: leaf.petal });
          oldest = (oldest + 1) % AFLOAT;
        }
        continue;
      }
      dummy.position.set(leaf.x, leaf.y, leaf.z);
      dummy.rotation.set(leaf.phase, leaf.phase * 0.6, Math.sin(leaf.phase));
      dummy.scale.setScalar(leaf.petal ? 0.7 : 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(count, dummy.matrix);
      mesh.setColorAt(count, leaf.colour);
      count += 1;
    }
    dummy.scale.setScalar(1);
    if (!world.water.frozen) count = float(world, dt, wind, count);
    mesh.count = count;
    mesh.visible = count > 0;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  }
  return { mesh, update, clear: () => { for (const leaf of leaves) leaf.live = false; for (const leaf of afloat) leaf.left = 0; } };
}

const DRIPS = 110;
// Leaves this wet start to drip.
const DRIPS_FROM = 0.3;

// Water dripping from wet trees, which goes on for a while after the rain.
export function createDrips() {
  const positions = new THREE.BufferAttribute(new Float32Array(DRIPS * 3), 3);
  const points = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', positions),
    new THREE.PointsMaterial({ color: '#d5ecf5', size: 0.075, transparent: true, opacity: 0.8, depthWrite: false }),
  );
  points.frustumCulled = false;
  points.visible = false;
  const drips = Array.from({ length: DRIPS }, () => ({ live: false, x: 0, y: 0, z: 0, floor: 0, speed: 0 }));
  let owed = 0;

  function update(world, trees, dt, wetness) {
    owed = Math.min(5, owed + dt * Math.max(0, wetness - DRIPS_FROM) * DRIPS * 2.2);
    const half = world.size / 2;
    let count = 0;
    for (const drip of drips) {
      if (!drip.live) {
        if (owed < 1) continue;
        owed -= 1;
        const from = trees.leafyTree();
        if (!from) continue;
        const angle = Math.random() * Math.PI * 2, out = from.reach * (0.4 + Math.random() * 0.6);
        const x = from.x + Math.cos(angle) * out, z = from.z + Math.sin(angle) * out;
        if (Math.abs(x) >= half || Math.abs(z) >= half) continue;
        Object.assign(drip, { live: true, x, z, y: from.y + from.height * (0.35 + Math.random() * 0.3), floor: surfaceHeight(world, x + half, z + half), speed: 0 });
      }
      drip.speed += dt * 9;
      drip.y -= dt * drip.speed;
      if (drip.y < drip.floor) { drip.live = false; continue; }
      positions.setXYZ(count++, drip.x, drip.y, drip.z);
    }
    points.geometry.setDrawRange(0, count);
    points.visible = count > 0;
    positions.needsUpdate = true;
  }
  return { points, update, clear: () => { for (const drip of drips) drip.live = false; } };
}

// One grown tree in spring leaf, for places without a world behind them. The shapes are shared.
export function sampleTree(kind, n) {
  const { wood, leaves } = SHAPES[kind][n % VARIANTS], colours = PALETTE[kind].spring;
  return { wood, leaves, bark: new THREE.Color(BARK[kind]), leaf: (t) => colours[0].clone().lerp(colours[2], t) };
}
