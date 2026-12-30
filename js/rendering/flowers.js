import * as THREE from 'three';
import { graphics } from '../core/graphics.js';
import { meadowOf } from '../data/meadow.js';
import { SEASONS } from '../data/climate.js';
import { seasonAt } from '../simulation/calendar.js';
import { bloomNow } from '../simulation/insects.js';
import { isLand, landBounds } from '../world/grid.js';
import { surfaceHeight } from './terrain.js';
import { swayInWind } from './wind.js';

const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const HEADS = [[0, 0, 0.3], [0.1, 0.05, 0.23], [-0.07, 0.09, 0.26]];
const TAU = Math.PI * 2;

// A few flowers on stems, in two shapes: petals, which take a colour, and all the rest.
const FORMS = {
  // Many narrow petals around a wide middle.
  daisy: { petals: 9, far: 0.056, rise: 0.08, wide: 0.24, eye: 0.42 },
  star: { petals: 5, far: 0.056, rise: 0.25, wide: 0.36, eye: 0.24 },
  cup: { petals: 5, far: 0.04, rise: 1.15, wide: 0.6, eye: 0.3 },
  // Hanging down from the bend of the stem.
  bell: { petals: 5, far: 0.028, rise: -1.7, wide: 0.6, eye: 0 },
  // Small flowers all the way up.
  spike: { eye: 0 },
};
// light: with fewer corners, for computers that draw slowly.
function createShapes(form, light) {
  const { petals: many, far, rise, wide, eye } = FORMS[form];
  const petals = [], rest = [], shades = [];
  const face = (list, ...points) => { for (const p of points) list.push(...p); };
  (form === 'spike' || light ? HEADS.slice(0, 2) : HEADS).forEach(([x, z, h], k) => {
    const lean = form === 'bell' ? 0 : 0.35, cos = Math.cos(k * 2.1), sin = Math.sin(k * 2.1);
    const at = (turn, r, up = 0) => { const px = Math.cos(turn) * r, pz = Math.sin(turn) * r; return [x + px, h + (px * cos + pz * sin) * lean + up, z + pz]; };
    if (form === 'spike') {
      const steps = light ? 6 : 9;
      for (let i = 0; i < steps; i++) {
        const t = i / (steps - 1), turn = i * 2.4 + k, r = (light ? 0.034 : 0.026) * (1 - t * 0.6), up = -0.15 + t * 0.17;
        const out = at(turn, 0.014 + r * 1.5, up - r * 0.4), l = at(turn - 0.9, 0.012 + r * 0.6, up), rr = at(turn + 0.9, 0.012 + r * 0.6, up), top = at(turn, 0.006, up + r), low = at(turn, 0.006, up - r);
        face(petals, l, out, top, out, rr, top);
        if (!light) face(petals, l, low, out, low, rr, out);
      }
    } else for (let i = 0; i < many; i++) {
      const way = (i / many) * TAU + k, root = at(way, far * 0.12), half = (Math.PI / many) * wide * 2.4;
      const left = at(way - half, far * 0.72, far * rise * 0.6), tip = at(way, far, far * rise), right = at(way + half, far * 0.72, far * rise * 0.6);
      face(petals, root, tip, left, root, right, tip);
    }
    if (eye) for (let i = 0; i < 6; i++) { face(rest, at((i / 6) * TAU, far * eye, 0.004), at(0, 0, 0.014), at(((i + 1) / 6) * TAU, far * eye, 0.004)); shades.push('#d39420', '#f0bd3c', '#d39420'); }
    const w = 0.006;
    for (let i = 0; i < 3; i++) {
      const from = (i / 3) * TAU, to = ((i + 1) / 3) * TAU;
      face(rest, [x + Math.cos(from) * w, 0, z + Math.sin(from) * w], [x, h, z], [x + Math.cos(to) * w, 0, z + Math.sin(to) * w]);
      shades.push('#4f7f35', '#6ea046', '#4f7f35');
    }
    // Two leaves low on the stem.
    for (const s of [0, 2.6]) { const way = s + k; face(rest, [x, 0.03, z], [x + Math.cos(way - 0.3) * 0.045, 0.075, z + Math.sin(way - 0.3) * 0.045], [x + Math.cos(way) * 0.085, 0.085, z + Math.sin(way) * 0.085]); shades.push('#4a7a33', '#6b9c45', '#7cab50'); }
  });
  const build = (list) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
    geometry.computeVertexNormals();
    return geometry;
  };
  const colours = shades.flatMap((hex) => new THREE.Color(hex).toArray());
  return [build(petals), build(rest).setAttribute('color', new THREE.Float32BufferAttribute(colours, 3))];
}
const shapes = [{}, {}];
const shapesOf = (form) => { const light = graphics.values.detail > 0 ? 0 : 1; return (shapes[light][form] ??= createShapes(form, light === 1)); };
const material = (more) => swayInWind(new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide, ...more }), 3.2, { low: true });
let petalMaterial = null, restMaterial = null;

const PER_CELL = 3;
// Thinner growth than this shows no flowers.
const SEEN = 0.06;
// Closer than this they are drawn at their true size.
const NEAR = 14;

export function createFlowers(world) {
  petalMaterial ??= material({});
  restMaterial ??= material({ vertexColors: true });
  const { flowers } = meadowOf(world.biome), kinds = Object.keys(flowers);
  const colours = Object.fromEntries(kinds.map((id) => [id, new THREE.Color(flowers[id].colour)]));
  const openIn = Object.fromEntries(SEASONS.map(({ id }) => [id, kinds.filter((kind) => flowers[kind].blooms.includes(id))]));
  const spots = [];
  world.cells.forEach((cell, i) => {
    if (cell.type !== 'soil' || !isLand(world, i)) return;
    const cx = i % world.size, cy = Math.floor(i / world.size);
    // Neighbours are mostly of one kind.
    const patch = hash(Math.floor(cx / 5) * 3.7 + Math.floor(cy / 5) * 11.3 + 0.2);
    for (let k = 0; k < PER_CELL; k++) {
      const seed = i * PER_CELL + k + 0.61, own = hash(seed + 0.77);
      const x = cx + 0.1 + hash(seed) * 0.8, y = cy + 0.1 + hash(seed + 0.29) * 0.8;
      const pick = (own < 0.65 ? patch : hash(seed + 0.13)) * 0.999;
      spots.push({ cell, k, x, y, pick, shade: 0.9 + hash(seed + 0.5) * 0.2, turn: hash(seed + 0.9) * 6.28, size: 0.8 + own * 0.45, late: hash(seed + 0.37) });
    }
  });
  const group = new THREE.Group();
  const make = (shape, look) => {
    const mesh = new THREE.InstancedMesh(shape, look, Math.max(1, spots.length));
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const meshes = Object.fromEntries([...new Set(kinds.map((id) => flowers[id].form))].map((form) => {
    const [petals, rest] = shapesOf(form);
    return [form, { petals: make(petals, petalMaterial), rest: make(rest, restMaterial), count: 0 }];
  }));
  const wide = landBounds(world).radius > 43;
  const dummy = new THREE.Object3D(), color = new THREE.Color();
  let far = 0, open = [];

  function update() {
    const bloom = bloomNow(world), { clock } = world, { index, into, count } = seasonAt(clock, clock.day, clock.hour);
    const now = SEASONS[index].id, before = count ? SEASONS[(index + SEASONS.length - 1) % SEASONS.length].id : now;
    open = [];
    for (const set of Object.values(meshes)) set.count = 0;
    // Close by they have their true size. From afar they would be too small to see.
    const large = far < NEAR ? 1 : 1.75;
    for (const spot of spots) {
      const thick = spot.cell.flowers ?? 0;
      // The thicker they grow, the more of the places are taken, and not all open at once.
      if (thick < SEEN + spot.k * 0.2 || spot.late > bloom * 1.15 || spot.cell.grass < 0.08) continue;
      if (far > 95 && wide && spot.k) continue;
      // One season's flowers give way to the next's over a few days.
      const list = openIn[into > spot.late * 4 ? now : before];
      if (!list.length) continue;
      spot.kind = list[Math.floor(spot.pick * list.length)];
      const { form, tall } = flowers[spot.kind], set = meshes[form];
      spot.h ??= surfaceHeight(world, spot.x, spot.y);
      spot.tall = Math.min(1.7, Math.max(0.5, tall / 55)) * spot.size * (0.8 + 0.25 * thick) * Math.min(1, 0.45 + (bloom * 1.15 - spot.late) * 2.5);
      const across = Math.min(1.25, Math.max(0.75, spot.tall)) * large;
      dummy.position.set(spot.x - world.size / 2, spot.h, spot.y - world.size / 2);
      dummy.rotation.y = spot.turn;
      dummy.scale.set(across, spot.tall * Math.min(large, 1.25), across);
      dummy.updateMatrix();
      set.petals.setMatrixAt(set.count, dummy.matrix);
      set.rest.setMatrixAt(set.count, dummy.matrix);
      set.petals.setColorAt(set.count, color.copy(colours[spot.kind]).multiplyScalar(spot.shade));
      set.count += 1;
      open.push(spot);
    }
    for (const [form, { petals, rest, count: many }] of Object.entries(meshes)) {
      [petals.geometry, rest.geometry] = shapesOf(form);
      for (const mesh of [petals, rest]) {
        mesh.count = many;
        mesh.visible = many > 0;
        mesh.instanceMatrix.needsUpdate = true;
      }
      if (petals.instanceColor) petals.instanceColor.needsUpdate = true;
    }
  }
  update();
  return {
    group, update,
    lookFrom(distance) {
      const was = far;
      far = distance;
      if (was < NEAR !== far < NEAR || (wide && was > 95 !== far > 95)) update();
    },
    // Open flowers, for insects to land on.
    get open() { return open; },
    dispose: () => { for (const { petals, rest } of Object.values(meshes)) { petals.dispose(); rest.dispose(); } },
  };
}
