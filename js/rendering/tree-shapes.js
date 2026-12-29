import * as THREE from 'three';
import { createRng } from '../core/rng.js';
import { TREES } from '../data/trees.js';
import { cellOf } from './leaf-cards.js';

// Builds the shapes of the trees: a trunk with limbs, and clumps of leaves that sit
// on them. Each corner knows the limb it belongs to, so the graphics card can grow,
// thin out, shed, break and sway each limb by itself:
//   core  the middle of the clump or the limb at this corner
//   base  where that limb leaves the trunk
//   part  when it appears as the tree fills out (0 first, 1 last), and how loose it is

// How many different trees there are of each kind.
export const VARIANTS = 3;

// Heights are those of a full-grown tree. crown: from which height leaves start, and
// how wide they reach. form is how that width changes from the bottom to the top.
const round = (t) => Math.sqrt(Math.max(0, 1 - (t * 2 - 1) ** 2));
const KINDS = {
  oak: { height: 3.6, trunk: 0.175, crown: [1.15, 1.15], clumps: 17, clump: 0.52, squash: 0.78, form: (t) => round(0.12 + t * 0.8), limbs: 0.6 },
  maple: { height: 3.7, trunk: 0.145, crown: [1.05, 0.95], clumps: 17, clump: 0.47, squash: 0.92, form: (t) => round(0.2 + t * 0.72), limbs: 0.5 },
  alder: { height: 3.4, trunk: 0.11, crown: [0.95, 0.62], clumps: 14, clump: 0.36, squash: 1.05, form: (t) => 1.05 - t * 0.85, limbs: 0.35 },
  birch: { height: 3.9, trunk: 0.095, crown: [1.25, 0.6], clumps: 15, clump: 0.31, squash: 1.2, form: (t) => round(0.22 + t * 0.7), limbs: 0.6, marks: true },
  willow: { height: 3.2, trunk: 0.19, crown: [1.6, 0.95], clumps: 11, clump: 0.48, squash: 0.66, form: (t) => round(0.42 + t * 0.52), limbs: 0.4, strands: 22 },
  pine: { height: 4.2, trunk: 0.15, crown: [0.85, 0.88], tiers: 7, deep: 0.3, notch: 0.72 },
  larch: { height: 4.3, trunk: 0.13, crown: [0.8, 0.66], tiers: 9, deep: 0.17, notch: 0.5 },
};

// Forms of trees from other parts of the world. Each is drawn at the height that trees.js
// gives it. fronds: a palm's crown, in place of clumps.
const FORMS = {
  umbrella: { height: 3.1, trunk: 0.12, crown: [2.35, 1.5], clumps: 21, clump: 0.42, squash: 0.36, form: (t) => 1 - t * 0.35, limbs: 0.8 },
  baobab: { height: 4, trunk: 0.46, crown: [2.75, 1.3], clumps: 13, clump: 0.38, squash: 0.62, form: (t) => 1.05 - t * 0.5, limbs: 0.45 },
  spreading: { height: 3.4, trunk: 0.15, crown: [1.5, 1.2], clumps: 17, clump: 0.45, squash: 0.68, form: (t) => round(0.25 + t * 0.6), limbs: 0.65 },
  open: { height: 3.8, trunk: 0.11, crown: [1.7, 0.95], clumps: 12, clump: 0.36, squash: 0.7, form: (t) => round(0.24 + t * 0.6), limbs: 0.95 },
  gum: { height: 4, trunk: 0.15, crown: [1.75, 1.15], clumps: 14, clump: 0.42, squash: 0.66, form: (t) => round(0.25 + t * 0.6), limbs: 1, marks: 0.16 },
  tower: { height: 5, trunk: 0.21, crown: [3.1, 1.45], clumps: 18, clump: 0.5, squash: 0.62, form: (t) => round(0.3 + t * 0.55), limbs: 0.55 },
  column: { height: 4.2, trunk: 0.13, crown: [1.2, 0.72], clumps: 18, clump: 0.42, squash: 1, form: (t) => round(0.15 + t * 0.75), limbs: 0.4 },
  dome: { height: 2.7, trunk: 0.12, crown: [0.7, 0.95], clumps: 17, clump: 0.4, squash: 0.82, form: (t) => round(0.35 + t * 0.6), limbs: 0.5 },
  cone: { height: 3.6, trunk: 0.11, crown: [0.8, 0.72], clumps: 17, clump: 0.36, squash: 0.95, form: (t) => 1.05 - t * 0.8, limbs: 0.35 },
  bush: { height: 1, trunk: 0.05, crown: [0.12, 0.62], clumps: 13, clump: 0.25, squash: 0.8, form: (t) => round(0.45 + t * 0.5), limbs: 0.3 },
  weeping: { height: 3, trunk: 0.11, crown: [1.35, 0.66], clumps: 11, clump: 0.36, squash: 0.85, form: (t) => round(0.35 + t * 0.6), limbs: 0.5, strands: 26 },
  candle: { height: 3.7, trunk: 0.075, crown: [2, 0.85], clumps: 9, clump: 0.36, squash: 0.4, form: (t) => 1.05 - t * 0.6, limbs: 1, marks: 0.1 },
  cedar: { height: 4.8, trunk: 0.17, crown: [0.8, 1.2], tiers: 8, deep: 0.16, notch: 0.62 },
  spire: { height: 2.6, trunk: 0.075, crown: [0.3, 0.42], tiers: 8, deep: 0.2, notch: 0.66 },
  datePalm: { height: 3.8, trunk: 0.13, crown: [2.9, 1.25], fronds: 22, droop: 0.95, wide: 0.13, dates: true },
  acai: { height: 4, trunk: 0.06, crown: [3.1, 0.95], fronds: 13, droop: 0.75, wide: 0.12 },
};
const NATIVE_FORMS = {
  dipterocarp: 'tower', nagkesar: 'cone', wild_durian: 'column', pali: 'tower', black_dammar: 'tower',
  jamun: 'spreading', cluster_fig: 'spreading', kindal: 'column', ben_teak: 'open', mango: 'dome',
  jackfruit: 'dome', teak: 'column', ironwood: 'column', nilgiri_rhododendron: 'dome', pongam: 'spreading',
  umbrella_thorn: 'umbrella', baobab: 'baobab', marula: 'spreading', sausage_tree: 'dome', fever_tree: 'open',
  kapok: 'tower', brazil_nut: 'tower', cecropia: 'candle', acai: 'acai', rubber_tree: 'column',
  deodar: 'cedar', blue_pine: 'pine', tree_rhododendron: 'dome', himalayan_birch: 'birch', himalayan_alder: 'alder',
  english_oak: 'oak', beech: 'maple', scots_pine: 'umbrella', silver_birch: 'birch', white_willow: 'willow',
  red_gum: 'gum', yellow_box: 'gum', snow_gum: 'gum', golden_wattle: 'dome', she_oak: 'weeping',
  arctic_willow: 'bush', dwarf_birch: 'bush', green_alder: 'bush', black_spruce: 'spire', tamarack: 'larch',
  date_palm: 'datePalm', twisted_acacia: 'umbrella', tamarisk: 'weeping', ghaf: 'open', jujube: 'dome',
};
// Scots pines keep a tall bare trunk under a flat crown. Those of the Western Ghats differ
// in how thick the trunk is, how high the crown starts and how wide it spreads.
const ADJUSTED = {
  dipterocarp: { trunk: 0.2, crown: [3.3, 1.2], squash: 0.72 },
  ironwood: { trunk: 0.15, crown: [1.7, 0.8] },
  wild_durian: { trunk: 0.17, crown: [1.35, 0.95], clump: 0.47 },
  pali: { trunk: 0.17, crown: [2.5, 1], clump: 0.42, squash: 0.5 },
  black_dammar: { trunk: 0.18, crown: [2.8, 1.25], clumps: 14, squash: 0.7 },
  jamun: { trunk: 0.18, crown: [1.05, 1.1], squash: 0.85 },
  jackfruit: { trunk: 0.17, crown: [0.75, 0.95] },
  cluster_fig: { trunk: 0.26, crown: [1.05, 1.42], squash: 0.6 },
  kindal: { trunk: 0.15, crown: [1.5, 0.86] },
  ben_teak: { trunk: 0.13, crown: [1.9, 0.9], clumps: 14, marks: 0.08 },
  mango: { trunk: 0.15, crown: [0.72, 1.05], squash: 0.95 },
  scots_pine: { height: 4.2, crown: [2.7, 0.95], clumps: 15, squash: 0.5, trunk: 0.13 },
};
for (const [kind, name] of Object.entries(NATIVE_FORMS)) {
  const form = { ...(FORMS[name] ?? KINDS[name]), ...ADJUSTED[kind] }, k = TREES[kind].height / form.height;
  KINDS[kind] = { ...form, height: TREES[kind].height, trunk: form.trunk * k, crown: form.crown.map((v) => v * k), ...(form.clump && { clump: form.clump * k }), ...(form.deep && { deep: form.deep * k }), ...(form.wide && { wide: form.wide * k }) };
}

// Trees stand well above the animals and people, but spread only a little, so that
// neighbours do not grow into each other. Low shrubs stay low. Taller crowns need more leaves.
const TALL = 2, SPREAD = 1.2;
for (const [kind, form] of Object.entries(KINDS)) {
  if (NATIVE_FORMS[kind] === 'bush') continue;
  Object.assign(form, { height: form.height * TALL, crown: [form.crown[0] * TALL, form.crown[1] * SPREAD] });
  if (form.clumps) Object.assign(form, { clumps: Math.round(form.clumps * 1.5), clump: form.clump * 1.1, squash: Math.min(1.15, form.squash * 1.3) });
  if (form.tiers) Object.assign(form, { tiers: Math.round(form.tiers * 1.4), deep: form.deep * 1.4 });
  if (form.fronds) form.wide *= SPREAD;
}

const TURN = Math.PI * 2;
// Neighbouring clumps never line up when each is turned by this much.
const GOLDEN = 2.39996;

function pen() {
  const data = { position: [], normal: [], color: [], core: [], base: [], part: [], uv: [] };
  const ab = new THREE.Vector3(), ac = new THREE.Vector3();
  return {
    // Each corner is [place, core, base, order, loose], and for those of leaves cut from a
    // picture also where they are in it and which way they are lit from.
    face(corners, shade) {
      const [a, b, c] = corners;
      ab.subVectors(b[0], a[0]);
      ac.subVectors(c[0], a[0]);
      ab.cross(ac).normalize();
      for (const [place, core, base, order, loose, uv, normal = ab] of corners) {
        data.position.push(place.x, place.y, place.z);
        data.normal.push(normal.x, normal.y, normal.z);
        if (uv) data.uv.push(...uv);
        data.color.push(...shade);
        data.core.push(core.x, core.y, core.z);
        data.base.push(base.x, base.y, base.z);
        data.part.push(order, loose);
      }
    },
    geometry() {
      const geometry = new THREE.BufferGeometry();
      for (const [name, values] of Object.entries(data)) if (values.length) geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, name === 'part' || name === 'uv' ? 2 : 3));
      return geometry;
    },
  };
}

const at = (x, y, z) => new THREE.Vector3(x, y, z);

// A tapering limb along some points. rings: [middle, radius, loose].
// round: lit as a round limb, not face by face.
function limb(draw, rings, sides, { base, order, shade, round: rounded = false }) {
  const spot = ([middle, radius, loose], k) => {
    const angle = (k / sides) * TURN;
    return [at(middle.x + Math.cos(angle) * radius, middle.y, middle.z + Math.sin(angle) * radius), middle, base ?? middle, order, loose, null, rounded ? at(Math.cos(angle), 0.12, Math.sin(angle)) : undefined];
  };
  for (let r = 1; r < rings.length; r++) {
    for (let k = 0; k < sides; k++) {
      const a = spot(rings[r - 1], k), b = spot(rings[r - 1], k + 1), c = spot(rings[r], k), d = spot(rings[r], k + 1);
      draw.face([a, c, b], shade(r, k));
      draw.face([b, c, d], shade(r, k));
    }
  }
}

const BALL = new THREE.IcosahedronGeometry(1, 0).getAttribute('position');

// An uneven ball of leaves, with a few sprigs sticking out so its edge looks leafy.
function clump(draw, rng, core, radius, squash, limbOf, tone, sprigs) {
  const seed = rng.next() * 50;
  const uneven = (v) => {
    const s = Math.sin(v.x * 12.9 + v.y * 78.2 + v.z * 37.7 + seed) * 43758.5;
    return 0.8 + 0.38 * (s - Math.floor(s));
  };
  const corner = (v) => {
    const r = radius * uneven(v);
    return [at(core.x + v.x * r, core.y + v.y * r * squash, core.z + v.z * r), core, ...limbOf];
  };
  const v = [at(), at(), at()];
  for (let i = 0; i < BALL.count; i += 3) {
    v.forEach((p, k) => p.fromBufferAttribute(BALL, i + k));
    draw.face(v.map(corner), tone((v[0].y + v[1].y + v[2].y) / 3));
  }
  for (let i = 0; i < sprigs; i++) {
    const up = rng.next() * 1.7 - 0.7, angle = rng.next() * TURN, flat = Math.sqrt(Math.max(0, 1 - up * up));
    const out = at(Math.cos(angle) * flat, up, Math.sin(angle) * flat);
    const side = at(-Math.sin(angle), rng.next() - 0.5, Math.cos(angle)).multiplyScalar(0.24);
    const place = (far, across) => corner(at(0, 0, 0).copy(out).multiplyScalar(far).addScaledVector(side, across));
    draw.face([place(0.8, -1), place(0.8, 1), place(1.42, 0.2)], tone(up + 0.25));
  }
}

const spin4 = (i) => (i / 4) * TURN;

// A flat piece of the leaf picture between two edges: [near left, near right, far left, far right].
const CELLS = new Map();
function card(draw, [a, b, c, d], cell, [u0, v0, u1, v1], limbOf, core, normal, shade) {
  if (!CELLS.has(cell)) CELLS.set(cell, cellOf(cell));
  const { u, v, wide, high } = CELLS.get(cell), to = (x, y) => [u + x * wide, v + y * high];
  const [p, q, r, s] = [[a, to(u0, v0)], [b, to(u0, v1)], [c, to(u1, v0)], [d, to(u1, v1)]].map(([place, uv]) => [place, core, ...limbOf, uv, normal]);
  draw.face([p, r, q], shade);
  draw.face([q, r, s], shade);
}

// A bough of needles, or a fern-like leaf, that arches out from core. Its halves hang down
// from the middle like a roof.
function bough(draw, { core, angle, long, wide, rise, droop, fold, steps, cell, limbOf, tone, up = 0.75 }) {
  const across = at(-Math.sin(angle), 0, Math.cos(angle)), out = at(Math.cos(angle), 0, Math.sin(angle));
  const spine = (t) => at(core.x + out.x * long * t, core.y + (rise * t - droop * t * t) * long, core.z + out.z * long * t);
  for (let k = 0; k < steps; k++) {
    const t0 = k / steps, t1 = (k + 1) / steps, a = spine(t0), b = spine(t1);
    for (const side of [-1, 1]) {
      const edge = (from) => from.clone().addScaledVector(across, side * wide).add(at(0, -fold * wide, 0));
      const normal = at(out.x * 0.55 + across.x * side * 0.35, up, out.z * 0.55 + across.z * side * 0.35).normalize();
      card(draw, [a, edge(a), b, edge(b)], cell, [t0, 0.5, t1, side < 0 ? 0 : 1], limbOf(t1), core, normal, tone(0.1 + t1 * 0.55 + (side > 0 ? 0.08 : -0.08)));
    }
  }
}

// Sprays of leaves all around a clump. Together they are lit as one round thing.
function spray(draw, rng, core, radius, squash, limbOf, tone, { cards, cell, size }) {
  const start = rng.next() * TURN;
  for (let i = 0; i < cards; i++) {
    const up = 1 - ((i + 0.5) / cards) * 1.8, flat = Math.sqrt(Math.max(0, 1 - up * up)), angle = start + i * GOLDEN;
    const out = at(Math.cos(angle) * flat, up, Math.sin(angle) * flat), middle = at(core.x + out.x * radius * 0.62, core.y + out.y * radius * squash * 0.62, core.z + out.z * radius * 0.62);
    // Leaning outwards, and turned any way within that.
    const lean = at(out.x + (rng.next() - 0.5) * 1.1, out.y + 0.35 + (rng.next() - 0.5) * 0.9, out.z + (rng.next() - 0.5) * 1.1).normalize();
    const one = at(rng.next() - 0.5, rng.next() - 0.5, rng.next() - 0.5).cross(lean).normalize().multiplyScalar(size * radius), two = one.clone().cross(lean);
    const place = (x, y) => middle.clone().addScaledVector(one, x).addScaledVector(two, y);
    const normal = at(out.x, out.y * 0.9 + 0.3, out.z).normalize();
    card(draw, [place(-1, -1), place(-1, 1), place(1, -1), place(1, 1)], cell, [0, 0, 1, 1], limbOf, core, normal, tone(up * 0.85 - 0.05));
  }
}
const FINE = new Set(['birch', 'willow', 'larch', 'umbrella', 'open', 'weeping', 'gum']);

// cards: 0 for shapes made of faces, 1 for a tree far off on a walk, and 2 for one close by,
// whose leaves are cut from a picture.
function build(kind, variant, detail, cards = 0) {
  const form = KINDS[kind], cell = FINE.has(kind) || FINE.has(NATIVE_FORMS[kind]) ? 'fine' : 'broad';
  const rng = createRng(variant * 7919 + kind.length * 104729 + kind.charCodeAt(0));
  const vary = (amount) => 1 + (rng.next() * 2 - 1) * amount;
  const wood = pen(), leaves = pen();
  const height = form.height * vary(0.06);
  let from = form.crown[0] * vary(0.12);
  const reach = form.crown[1] * vary(0.1);

  // The trunk wanders a little on its way up, and is widest at its roots.
  const drift = rng.next() * TURN, bow = (form.tiers ? 0.02 : 0.09) * vary(0.6) * (height < 2 ? height / 3 : 1);
  const middle = (y) => at(Math.cos(drift) * Math.sin((y / height) * 3.4) * bow, y, Math.sin(drift + 0.8) * Math.sin((y / height) * 2.6) * bow);
  const top = form.tiers ? height * 0.97 : form.fronds ? height * 0.8 : height * 0.86;
  const thick = (y) => form.trunk * (cards && y < 0.6 ? 1.08 + 0.85 * Math.exp(-Math.max(0, y) * 9) - 0.88 * (y / top) : y < 0.12 ? 1.6 : 1.08 - (form.fronds ? 0.35 : 0.88) * (y / top));
  const bark = (r, k) => {
    if (cards && !form.marks) return [1, 1, 1];
    // Birch bark is white with dark bands.
    if (form.marks && rng.next() < (form.marks === true ? 0.2 : form.marks)) return [0.3, 0.29, 0.28];
    const s = 0.86 + rng.next() * 0.2 - (k % 2) * 0.05;
    return [s, s, s];
  };
  // Someone who walks below tall conifers sees bare trunks with the stubs of old branches.
  const bole = from;
  if (cards && form.tiers && height > 5) from = Math.max(from, height * 0.27);
  const levels = [-0.08, ...(cards ? [0.02, 0.07] : []), 0.13, ...[0.25, 0.45, 0.65, 0.84, 1].map((t) => t * top)];
  limb(wood, levels.map((y) => [middle(y), thick(y), 0]), cards === 2 ? 14 : cards ? 8 : detail > 0.7 ? 7 : 5, { order: 0, shade: bark, round: cards > 0 });

  // Leaves are darker deep inside the tree and low down, where less light gets in.
  const toneOf = (order, y, inside) => {
    const own = vary(0.07), warm = vary(0.05);
    const deep = 0.7 + 0.26 * ((y - from) / (height - from)) - inside * 0.1;
    return (up) => { const s = (deep + 0.13 * up) * own * 1.06; return [s * warm, s, s * (2 - warm) * 0.96]; };
  };

  let perch = height * 0.9;
  // Where small birds can sit: a place, how far above it the leaves reach, and when the
  // limb appears.
  const branches = [];
  if (form.tiers && cards) {
    const close = cards === 2, tiers = Math.round((close ? 15 : 9) * Math.min(1.25, height / 8)) + 2;
    for (let i = 0; i < tiers; i++) {
      const t = i / (tiers - 1), y = from + (height * 0.94 - from) * t ** 0.94, stem = middle(y);
      const wide = reach * 1.12 * (1 - t * 0.86) * vary(0.1), many = Math.max(4, Math.round((close ? 9 : 6) * (1 - t * 0.45)));
      const order = [0.1, 0.75, 0.35, 0.9, 0.2, 0.6, 0.45, 0.8, 0.3][(i * 2 + variant) % 9], turn = i * 1.3 + rng.next();
      for (let k = 0; k < many; k++) {
        const angle = turn + ((k + (rng.next() - 0.5) * 0.5) / many) * TURN, long = wide * vary(0.16), rise = 0.12 + t * 0.55 + (rng.next() - 0.5) * 0.12;
        const core = at(stem.x, y + (rng.next() - 0.5) * 0.2, stem.z), tone = toneOf(order, y, 0);
        bough(leaves, { core, angle, long, wide: long * (close ? 0.36 : 0.5), rise, droop: 0.42 + (1 - t) * 0.2, fold: 0.42, steps: close ? 3 : 2, cell: form.deep < 0.4 && kind === 'larch' ? 'fine' : 'needles', limbOf: (u) => [core, order, 0.1 + u * 0.8], tone });
        if (close && k % 2 === 0) limb(wood, [[core, 0.022 + 0.014 * (1 - t), 0], [at(core.x + Math.cos(angle) * long * 0.62, core.y + (rise * 0.62 - 0.18) * long, core.z + Math.sin(angle) * long * 0.62), 0.006, 0.5]], 4, { base: core, order: order * 0.8, shade: bark, round: true });
      }
    }
    // Dead branches below the crown, some of them snapped short.
    for (let k = 0; k < (close ? 13 : 5) && height > 3; k++) {
      const y = bole * 0.5 + (from * 1.15 - bole * 0.5) * ((k + rng.next()) / (close ? 13 : 5)), angle = k * GOLDEN + variant, base = middle(y), long = (0.2 + rng.next() ** 2 * 0.75) * reach;
      const point = (u, side, dy) => at(base.x + Math.cos(angle + side) * long * u, y + dy * long, base.z + Math.sin(angle + side) * long * u), bend = point(0.55, 0.12, 0.05 - rng.next() * 0.12), tip = point(1, -0.1, -0.05 - rng.next() * 0.25);
      const look = { base, order: 0.2 + 0.5 * rng.next(), shade: bark, round: true };
      limb(wood, [[base, 0.034, 0], [bend, 0.02, 0.1], [tip, 0.006, 0.25]], close ? 5 : 3, look);
      if (close && long > reach * 0.4) for (const side of [0.7, -0.6]) limb(wood, [[bend, 0.012, 0.1], [at(bend.x + Math.cos(angle + side) * long * 0.38, bend.y - 0.04 * side, bend.z + Math.sin(angle + side) * long * 0.38), 0.003, 0.3]], 3, look);
    }
    perch = height * 0.93;
  } else if (form.tiers) {
    const tiers = Math.max(5, Math.round(form.tiers * (detail > 0.7 ? 1 : detail > 0.4 ? 0.75 : 0.6)));
    const points = detail > 0.7 ? 16 : detail > 0.4 ? 12 : 8;
    for (let i = 0; i < tiers; i++) {
      const t = i / (tiers - 1);
      const y = from + (height * 0.83 - from) * t ** 0.92;
      const wide = reach * (1 - t * 0.76) * vary(0.12), tall = (height - from) * (0.27 - t * 0.04) * (form.deep / 0.3) ** 0.4;
      const order = [0.1, 0.75, 0.35, 0.9, 0.2, 0.6, 0.45, 0.8, 0.3][(i * 2 + variant) % 9];
      const stem = middle(y), core = at(stem.x, y + tall * 0.3, stem.z), turn = rng.next() * TURN;
      const tone = toneOf(order, y, 0);
      const peak = [at(stem.x, y + tall, stem.z), core, core, order, 0.25];
      const under = [at(stem.x, y + form.deep * 0.45, stem.z), core, core, order, 0.2];
      // Boughs hang at their tips, with gaps between them.
      const rim = Array.from({ length: points }, (_, k) => {
        const out = wide * (k % 2 ? form.notch : 1) * vary(0.13), angle = turn + ((k + (rng.next() - 0.5) * 0.35) / points) * TURN;
        return [at(stem.x + Math.cos(angle) * out, y - (k % 2 ? -0.06 : form.deep * 0.4) * vary(0.4), stem.z + Math.sin(angle) * out), core, core, order, k % 2 ? 0.45 : 0.85];
      });
      rim.forEach((a, k) => {
        const b = rim[(k + 1) % points];
        if (k % 5 === 0 && i > 0) branches.push({ at: a[0].clone().lerp(peak[0], 0.18), rise: 0.03, order });
        leaves.face([a, peak, b], tone(0.35 + (k % 4 < 2 ? 0.16 : -0.1)));
        leaves.face([a, b, under], tone(-1.3));
      });
      // Bare branches, for when the needles are gone.
      for (let k = 0; k < 4; k++) {
        const angle = turn + (k / 4) * TURN, base = middle(y + 0.1), tip = at(base.x + Math.cos(angle) * wide * 0.8, y - 0.02, base.z + Math.sin(angle) * wide * 0.8);
        limb(wood, [[base, 0.028, 0], [tip, 0.008, 0.6]], 3, { base, order: order * 0.8, shade: bark });
      }
    }
    perch = height * 0.93;
  } else if (form.fronds) {
    // Long leaves arch out from the top of the trunk, each folded along its middle.
    const crown = middle(top), fronds = Math.round(form.fronds * (detail > 0.7 ? 1 : 0.7)), steps = detail > 0.7 ? 5 : 4;
    for (let i = 0; i < fronds; i++) {
      const t = (i + 0.5) / fronds, angle = i * GOLDEN + rng.next() * 0.4, rise = 1.15 - t * 1.5, far = reach * vary(0.14) * (0.78 + 0.3 * Math.sin(t * Math.PI));
      const order = 0.1 + 0.85 * (((i * 7 + variant) % fronds) / fronds), tone = toneOf(order, height * (0.95 - t * 0.35), 0);
      if (cards) {
        bough(leaves, { core: crown, angle, long: far, wide: far * 0.24, rise: rise * 0.75, droop: form.droop * 0.75, fold: 0.6, steps: cards === 2 ? 6 : 3, cell: 'fern', limbOf: (u) => [crown, order, 0.15 + u * 1.1], tone });
        continue;
      }
      const across = at(-Math.sin(angle), 0, Math.cos(angle));
      const along = (u) => at(crown.x + Math.cos(angle) * far * u, crown.y + (rise * u - form.droop * u * u) * far * 0.75, crown.z + Math.sin(angle) * far * u);
      const spots = Array.from({ length: steps + 1 }, (_, k) => {
        const u = k / steps, spine = along(u), half = form.wide * (0.35 + 1.5 * Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.88)));
        const loose = 0.15 + u * 1.1, put = (p) => [p, crown, crown, order, loose];
        return { spine: put(spine), left: put(spine.clone().addScaledVector(across, half).add(at(0, -half * 0.55, 0))), right: put(spine.clone().addScaledVector(across, -half).add(at(0, -half * 0.55, 0))) };
      });
      for (let k = 0; k < steps; k++) {
        const a = spots[k], b = spots[k + 1];
        const light = 0.55 - (k / steps) * 0.35;
        leaves.face([a.spine, a.left, b.spine], tone(light)); leaves.face([a.left, b.left, b.spine], tone(light - 0.35));
        leaves.face([a.spine, b.spine, a.right], tone(light + 0.1)); leaves.face([a.right, b.spine, b.right], tone(light - 0.25));
      }
    }
    if (form.dates) for (let i = 0; i < 4; i++) {
      const angle = spin4(i) + drift, out = form.trunk * 2.3;
      const core = at(crown.x + Math.cos(angle) * out, crown.y - 0.16, crown.z + Math.sin(angle) * out);
      clump(leaves, rng, core, 0.1, 1.5, [crown, 0.6, 0.3], () => [1.9, 0.72, 0.35], 0);
    }
    perch = height * 0.86;
  } else {
    const leafy = (core, radius, squash, limbOf, tone, sprigs, share = 1) => (cards
      ? spray(leaves, rng, core, radius, squash, limbOf, tone, { cards: Math.round((cards === 2 ? 15 : 6) * share), cell, size: cards === 2 ? 0.62 : 0.95 })
      : clump(leaves, rng, core, radius, squash, limbOf, tone, sprigs));
    const count = Math.max(8, Math.round(form.clumps * (detail > 0.7 ? 1 : detail > 0.4 ? 0.68 : 0.5)));
    const size = form.clump * (detail > 0.7 ? 1 : detail > 0.4 ? 1.16 : 1.32);
    const sprigs = detail > 0.7 ? 7 : detail > 0.4 ? 3 : 0;
    // One clump crowns the trunk, where birds sit, and one fills the middle.
    const crown = at(middle(top).x, height - size * form.squash, middle(top).z);
    leafy(crown, size, form.squash, [middle(top * 0.9), 0.05, 0.5], toneOf(0, crown.y, 0), sprigs);
    perch = crown.y + size * form.squash * 0.92;
    const heart = middle((from + height) * 0.5);
    leafy(heart, size * 1.15, 1, [middle(heart.y * 0.8), 0.15, 0.25], toneOf(0, heart.y, 1), 0);
    const spin = rng.next() * TURN, outside = count - 2;
    for (let i = 0; i < outside; i++) {
      const t = (i + 0.5) / outside;
      const y = from + size * 0.4 + (height - size * 1.5 - from) * t;
      const wide = reach * form.form(t) * vary(0.2), angle = spin + i * GOLDEN + (rng.next() - 0.5) * 0.5;
      const stem = middle(y);
      const core = at(stem.x + Math.cos(angle) * wide, y + (rng.next() - 0.5) * 0.22, stem.z + Math.sin(angle) * wide);
      const order = 0.22 + 0.78 * (((i * 7 + variant * 3) % outside) / outside);
      const base = middle(Math.max(from * 0.72, y - wide * form.limbs - 0.2));
      const own = size * vary(0.24) * (0.82 + 0.28 * form.form(t));
      leafy(core, own, form.squash * vary(0.12), [base, order, 0.7 + wide * 0.4], toneOf(order, y, 0), sprigs);
      branches.push({ at: core.clone(), rise: own * form.squash * 0.92, order });
      const bend = at((base.x + core.x) / 2, (base.y * 0.62 + core.y * 0.38), (base.z + core.z) / 2);
      const girth = thick(base.y) * 0.62 + 0.012;
      if (detail > 0.4) limb(wood, [[base, girth, 0], [bend, girth * 0.72, 0.3], [core, girth * 0.28, 0.7]], cards === 2 ? 7 : 4, { base, order: order * 0.85, shade: bark, round: cards > 0 });
      else limb(wood, [[base, girth, 0], [core, girth * 0.4, 0.7]], 3, { base, order: order * 0.85, shade: bark });
      if (detail > 0.7) {
        for (const [side, start, far] of [[0.9, bend, 0.55], [-0.8, bend, 0.5], [0.7, core, 0.32]]) {
          const twig = at(start.x + Math.cos(angle + side) * wide * far, start.y + 0.36 * far * 2, start.z + Math.sin(angle + side) * wide * far);
          limb(wood, [[start, girth * (start === core ? 0.26 : 0.46), start === core ? 0.7 : 0.3], [twig, girth * 0.1, 0.9]], 3, { base, order: order * 0.95, shade: bark });
        }
      }
    }
    // Willow twigs hang like a curtain, and swing the most at their tips.
    for (let i = 0; i < (form.strands ?? 0) * (detail > 0.7 ? 1 : detail > 0.4 ? 0.6 : 0.4); i++) {
      const angle = spin + i * GOLDEN, wide = reach * (0.72 + 0.42 * rng.next());
      const base = at(Math.cos(angle) * wide, height * (0.6 + rng.next() * 0.12), Math.sin(angle) * wide);
      const order = 0.2 + 0.75 * rng.next(), end = kind === 'willow' ? 0.3 + rng.next() * 0.7 : from * (0.3 + rng.next() * 0.5), tone = toneOf(order, from + 0.3, 0);
      const hang = [0, 0.4, 0.75, 1].map((t, r) => [at(base.x * (1 + 0.16 * Math.sin(t * 2)), base.y + (end - base.y) * t, base.z * (1 + 0.16 * Math.sin(t * 2))), [0.17, 0.15, 0.1, 0.015][r], 0.7 + t * 1.5]);
      if (cards) {
        const out = at(Math.cos(angle), 0.4, Math.sin(angle)).normalize(), wide = 0.16, side = at(-Math.sin(angle) * wide, 0, Math.cos(angle) * wide);
        for (let r = 1; r < hang.length; r++) {
          const [a, , la] = hang[r - 1], [b] = hang[r];
          card(leaves, [a.clone().sub(side), a.clone().add(side), b.clone().sub(side), b.clone().add(side)], 'needles', [(r - 1) / 3, 0.2, r / 3, 0.8], [base, order, la], a, out, tone(0.5 - r * 0.28));
        }
      } else limb(leaves, hang, 3, { base, order, shade: (r, k) => tone(0.5 - r * 0.28 + (k % 2) * 0.12) });
    }
  }
  const foliage = leaves.geometry();
  return { wood: wood.geometry(), leaves: foliage, perch, reach, branches: cards || form.tiers ? branches : exposed(branches, foliage), conifer: Boolean(form.tiers) };
}

// Sets each branch's rise to where the leaves above it end, and leaves out those that
// are buried under other clumps.
function exposed(branches, foliage) {
  const { array } = foliage.getAttribute('position');
  return branches.flatMap((branch) => {
    const { x, y, z } = branch.at;
    let top = -Infinity;
    for (let i = 0; i < array.length; i += 9) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = array.subarray(i, i + 9);
      const area = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(area) < 1e-9) continue;
      const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / area, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / area;
      if (u >= 0 && v >= 0 && u + v <= 1) top = Math.max(top, ay * u + by * v + cy * (1 - u - v));
    }
    return top > y && top - y < branch.rise * 1.6 ? [{ ...branch, rise: top - y }] : [];
  });
}

// detail 1 is for computers. Phones get fewer, larger clumps, and 0.3 is for trees seen
// from very far away.
export function treeShapes(kind, detail = 1, cards = 0) {
  return Array.from({ length: VARIANTS }, (_, v) => build(kind, v, detail, cards));
}
