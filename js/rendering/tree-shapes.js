import * as THREE from 'three';
import { createRng } from '../core/rng.js';
import { TREES } from '../data/trees.js';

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
  bush: { height: 1, trunk: 0.05, crown: [0.12, 0.62], clumps: 13, clump: 0.25, squash: 0.8, form: (t) => round(0.45 + t * 0.5), limbs: 0.3 },
  weeping: { height: 3, trunk: 0.11, crown: [1.35, 0.66], clumps: 11, clump: 0.36, squash: 0.85, form: (t) => round(0.35 + t * 0.6), limbs: 0.5, strands: 26 },
  candle: { height: 3.7, trunk: 0.075, crown: [2, 0.85], clumps: 9, clump: 0.36, squash: 0.4, form: (t) => 1.05 - t * 0.6, limbs: 1, marks: 0.1 },
  cedar: { height: 4.8, trunk: 0.17, crown: [0.8, 1.2], tiers: 8, deep: 0.16, notch: 0.62 },
  spire: { height: 2.6, trunk: 0.075, crown: [0.3, 0.42], tiers: 8, deep: 0.2, notch: 0.66 },
  datePalm: { height: 3.8, trunk: 0.13, crown: [2.9, 1.25], fronds: 22, droop: 0.95, wide: 0.13, dates: true },
  acai: { height: 4, trunk: 0.06, crown: [3.1, 0.95], fronds: 13, droop: 0.75, wide: 0.12 },
};
const NATIVE_FORMS = {
  jackfruit: 'dome', teak: 'column', ironwood: 'column', nilgiri_rhododendron: 'dome', pongam: 'spreading',
  umbrella_thorn: 'umbrella', baobab: 'baobab', marula: 'spreading', sausage_tree: 'dome', fever_tree: 'open',
  kapok: 'tower', brazil_nut: 'tower', cecropia: 'candle', acai: 'acai', rubber_tree: 'column',
  deodar: 'cedar', blue_pine: 'pine', tree_rhododendron: 'dome', himalayan_birch: 'birch', himalayan_alder: 'alder',
  english_oak: 'oak', beech: 'maple', scots_pine: 'umbrella', silver_birch: 'birch', white_willow: 'willow',
  red_gum: 'gum', yellow_box: 'gum', snow_gum: 'gum', golden_wattle: 'dome', she_oak: 'weeping',
  arctic_willow: 'bush', dwarf_birch: 'bush', green_alder: 'bush', black_spruce: 'spire', tamarack: 'larch',
  date_palm: 'datePalm', twisted_acacia: 'umbrella', tamarisk: 'weeping', ghaf: 'open', jujube: 'dome',
};
// Scots pines keep a tall bare trunk under a flat crown.
const ADJUSTED = { scots_pine: { height: 4.2, crown: [2.7, 0.95], clumps: 15, squash: 0.5, trunk: 0.13 } };
for (const [kind, name] of Object.entries(NATIVE_FORMS)) {
  const form = { ...(FORMS[name] ?? KINDS[name]), ...ADJUSTED[kind] }, k = TREES[kind].height / form.height;
  KINDS[kind] = { ...form, height: TREES[kind].height, trunk: form.trunk * k, crown: form.crown.map((v) => v * k), ...(form.clump && { clump: form.clump * k }), ...(form.deep && { deep: form.deep * k }), ...(form.wide && { wide: form.wide * k }) };
}

const TURN = Math.PI * 2;
// Neighbouring clumps never line up when each is turned by this much.
const GOLDEN = 2.39996;

function pen() {
  const data = { position: [], normal: [], color: [], core: [], base: [], part: [] };
  const ab = new THREE.Vector3(), ac = new THREE.Vector3();
  return {
    // Each corner is [place, core, base, order, loose].
    face(corners, shade) {
      const [a, b, c] = corners;
      ab.subVectors(b[0], a[0]);
      ac.subVectors(c[0], a[0]);
      ab.cross(ac).normalize();
      for (const [place, core, base, order, loose] of corners) {
        data.position.push(place.x, place.y, place.z);
        data.normal.push(ab.x, ab.y, ab.z);
        data.color.push(...shade);
        data.core.push(core.x, core.y, core.z);
        data.base.push(base.x, base.y, base.z);
        data.part.push(order, loose);
      }
    },
    geometry() {
      const geometry = new THREE.BufferGeometry();
      for (const [name, values] of Object.entries(data)) geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, name === 'part' ? 2 : 3));
      return geometry;
    },
  };
}

const at = (x, y, z) => new THREE.Vector3(x, y, z);

// A tapering limb along some points. rings: [middle, radius, loose].
function limb(draw, rings, sides, { base, order, shade }) {
  const spot = ([middle, radius, loose], k) => {
    const angle = (k / sides) * TURN;
    return [at(middle.x + Math.cos(angle) * radius, middle.y, middle.z + Math.sin(angle) * radius), middle, base ?? middle, order, loose];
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

function build(kind, variant, detail) {
  const form = KINDS[kind];
  const rng = createRng(variant * 7919 + kind.length * 104729 + kind.charCodeAt(0));
  const vary = (amount) => 1 + (rng.next() * 2 - 1) * amount;
  const wood = pen(), leaves = pen();
  const height = form.height * vary(0.06);
  const from = form.crown[0] * vary(0.12), reach = form.crown[1] * vary(0.1);

  // The trunk wanders a little on its way up, and is widest at its roots.
  const drift = rng.next() * TURN, bow = (form.tiers ? 0.02 : 0.09) * vary(0.6) * (height < 2 ? height / 3 : 1);
  const middle = (y) => at(Math.cos(drift) * Math.sin((y / height) * 3.4) * bow, y, Math.sin(drift + 0.8) * Math.sin((y / height) * 2.6) * bow);
  const top = form.tiers ? height * 0.97 : form.fronds ? height * 0.8 : height * 0.86;
  const thick = (y) => form.trunk * (y < 0.12 ? 1.6 : 1.08 - (form.fronds ? 0.35 : 0.88) * (y / top));
  const bark = (r, k) => {
    // Birch bark is white with dark bands.
    if (form.marks && rng.next() < (form.marks === true ? 0.2 : form.marks)) return [0.3, 0.29, 0.28];
    const s = 0.86 + rng.next() * 0.2 - (k % 2) * 0.05;
    return [s, s, s];
  };
  const levels = [-0.08, 0.13, ...[0.25, 0.45, 0.65, 0.84, 1].map((t) => t * top)];
  limb(wood, levels.map((y) => [middle(y), thick(y), 0]), detail > 0.7 ? 7 : 5, { order: 0, shade: bark });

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
  if (form.tiers) {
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
    const count = Math.max(8, Math.round(form.clumps * (detail > 0.7 ? 1 : detail > 0.4 ? 0.68 : 0.5)));
    const size = form.clump * (detail > 0.7 ? 1 : detail > 0.4 ? 1.16 : 1.32);
    const sprigs = detail > 0.7 ? 7 : detail > 0.4 ? 3 : 0;
    // One clump crowns the trunk, where birds sit, and one fills the middle.
    const crown = at(middle(top).x, height - size * form.squash, middle(top).z);
    clump(leaves, rng, crown, size, form.squash, [middle(top * 0.9), 0.05, 0.5], toneOf(0, crown.y, 0), sprigs);
    perch = crown.y + size * form.squash * 0.7;
    const heart = middle((from + height) * 0.5);
    clump(leaves, rng, heart, size * 1.15, 1, [middle(heart.y * 0.8), 0.15, 0.25], toneOf(0, heart.y, 1), 0);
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
      clump(leaves, rng, core, own, form.squash * vary(0.12), [base, order, 0.7 + wide * 0.4], toneOf(order, y, 0), sprigs);
      branches.push({ at: core.clone(), rise: own * form.squash * 0.92, order });
      const bend = at((base.x + core.x) / 2, (base.y * 0.62 + core.y * 0.38), (base.z + core.z) / 2);
      const girth = thick(base.y) * 0.62 + 0.012;
      if (detail > 0.4) limb(wood, [[base, girth, 0], [bend, girth * 0.72, 0.3], [core, girth * 0.28, 0.7]], 4, { base, order: order * 0.85, shade: bark });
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
      limb(leaves, hang, 3, { base, order, shade: (r, k) => tone(0.5 - r * 0.28 + (k % 2) * 0.12) });
    }
  }
  const foliage = leaves.geometry();
  return { wood: wood.geometry(), leaves: foliage, perch, reach, branches: form.tiers ? branches : exposed(branches, foliage), conifer: Boolean(form.tiers) };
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
export function treeShapes(kind, detail = 1) {
  return Array.from({ length: VARIANTS }, (_, v) => build(kind, v, detail));
}
