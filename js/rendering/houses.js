import * as THREE from 'three';

// The buildings of a village, made of simple pieces. One unit is one square, the ground is at y = 0,
// and the front looks towards +Z. Each piece knows what it is made of, for the shader of
// masonry.js, and when it is put up: 0 the footing, 1 the frame, 2 walls, 3 the roof, 4 the rest.
export const STUFF = { plain: 0, timber: 1, stone: 2, thatch: 3, shingle: 4, cloth: 5, glass: 6, plaster: 7, leaf: 8, crop: 9, soil: 10, dyed: 11, wheat: 12 };
const OAK = '#6b4a2f', DARK = '#4b3322', PLANK = '#8a6440', PALE = '#a98357', PLASTER = '#e6dcc3', STONE = '#96948c', GREY = '#7f8186', GLASS = '#3a4650', IRON = '#3b3d40', ROPE = '#c2ab7c', SOIL = '#5d4029', CUT = '#d3ab74', BARK = '#6d4c32';
const STRAW = ['#d6ab4a', '#cda143', '#dbb254', '#c99c40', '#d2a647'], BROWN = ['#7a5338', '#6b472f', '#86603f', '#745036'], SLATE = ['#5d5a5c', '#6a6568', '#544f52', '#625a56'], MOSSY = ['#6f6240', '#5f5a3a', '#7a6a45', '#66603c'];

const X = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 1, 0), spot = new THREE.Vector3(), turnBy = new THREE.Quaternion(), wayBy = new THREE.Vector3();

// Collects pieces. Everything that is left to chance comes from the seed, so a model is always the same.
function workshop(seed = 1) {
  const pieces = [];
  let n = seed * 7919;
  const any = (from = 0, to = 1) => { n = (Math.imul(n ^ (n >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; return from + ((n % 100000) / 100000) * (to - from); };
  const of = (list) => list[Math.floor(any(0, list.length - 0.001))];
  const add = (shape, colour, stuff = STUFF.plain, stage = 4, along = X) => { pieces.push({ shape, colour, stuff, stage, along: along.clone(), tone: any(0.92, 1.08) }); };
  // A box with its middle at a place. Its grain runs along the longest side.
  const box = (w, h, d, x, y, z, colour, stuff, stage, [rx = 0, ry = 0, rz = 0] = []) => {
    const shape = new THREE.BoxGeometry(w, h, d), way = (w >= h && w >= d ? new THREE.Vector3(1, 0, 0) : h >= d ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1)), turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
    add(shape.applyQuaternion(turn).translate(x, y, z), colour, stuff, stage, way.applyQuaternion(turn));
  };
  // A beam from one place to another.
  const beam = (from, to, thick, colour = OAK, stage = 1, wide = thick, stuff = STUFF.timber) => {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), way = b.clone().sub(a), long = way.length();
    way.normalize();
    const shape = new THREE.BoxGeometry(thick, long, wide).applyQuaternion(turnBy.setFromUnitVectors(UP, way)).translate(...a.add(b).multiplyScalar(0.5).toArray());
    add(shape, colour, stuff, stage, way);
  };
  const pole = (from, to, r, colour = OAK, stage = 1, sides = 7, stuff = STUFF.timber, r2 = r) => {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), way = b.clone().sub(a), long = way.length();
    way.normalize();
    add(new THREE.CylinderGeometry(r2, r, long, sides).applyQuaternion(turnBy.setFromUnitVectors(UP, way)).translate(...a.add(b).multiplyScalar(0.5).toArray()), colour, stuff, stage, way);
  };
  const ball = (r, x, y, z, colour, stuff = STUFF.plain, stage = 4, [sx, sy, sz] = [1, 1, 1], fine = 1) => add(new THREE.IcosahedronGeometry(r, fine).scale(sx, sy, sz).translate(x, y, z), colour, stuff, stage, UP);
  return { pieces, any, of, add, box, beam, pole, ball };
}

// ---- Parts that many buildings share.

// A roof of straw bundles or shingles over a ridge along X. run: how far it reaches to each side.
function roof(k, { long, low, high, run, x = 0, z = 0, thatch = true, colours = thatch ? STRAW : BROWN, rows = thatch ? 5 : 8, stage = 3, sides = [1, -1], quarter = false }) {
  const slope = Math.atan2(high - low, run), length = Math.hypot(high - low, run), stuff = thatch ? STUFF.thatch : STUFF.shingle;
  const place = (shape, way) => { if (quarter) { shape.rotateY(Math.PI / 2); way.applyAxisAngle(UP, Math.PI / 2); } shape.translate(x, 0, z); return [shape, way]; };
  for (const s of sides) {
    // The boards below, so that no light falls through.
    const under = new THREE.BoxGeometry(long * 0.97, 0.05, length * 0.98).rotateX(slope).translate(0, (low + high) / 2 - 0.04, run / 2);
    if (s < 0) under.rotateY(Math.PI);
    const [board] = place(under, new THREE.Vector3(1, 0, 0));
    k.add(board, thatch ? '#a57f35' : DARK, thatch ? STUFF.thatch : STUFF.timber, stage, new THREE.Vector3(0, 0, 1));
    const count = Math.round(long / (thatch ? 0.2 : 0.17)), wide = long / count, deep = (length / rows) * (thatch ? 1.75 : 1.4);
    for (let r = 0; r < rows; r++) for (let i = 0; i < count; i++) {
      const t = (r + 0.42) / rows, much = deep * (thatch ? k.any(0.8, 1.28) : k.any(0.92, 1.08)), off = r % 2 && !thatch ? 0.5 : 0;
      const at = -long / 2 + wide * (i + 0.5 + off * 0.5) + k.any(-0.015, 0.015) * (thatch ? 2.2 : 1), thick = thatch ? k.any(0.07, 0.13) : 0.035;
      const shape = new THREE.BoxGeometry(wide * (thatch ? 1.12 : 0.95), thick, much).rotateX(slope + (thatch ? -0.1 : -0.09)).rotateZ(k.any(-0.02, 0.02)).translate(at, low + (high - low) * t + thick * 0.5 + 0.015, run * (1 - t));
      if (s < 0) shape.rotateY(Math.PI);
      k.add(...(([made, way]) => [made, k.of(colours), stuff, stage, way])(place(shape, new THREE.Vector3(0, -Math.sin(slope), Math.cos(slope) * s))));
    }
  }
  // Along the ridge.
  if (sides.length < 2) return;
  const caps = Math.round(long / 0.24);
  for (let i = 0; i < caps; i++) for (const s of thatch ? [1, -1] : [1]) {
    const shape = thatch ? new THREE.BoxGeometry(long / caps * 1.15, 0.09, 0.42).rotateX(s * slope * 0.8).translate(-long / 2 + (i + 0.5) * long / caps, high + 0.035, s * 0.13) : new THREE.BoxGeometry(long / caps * 1.02, 0.06, 0.16).translate(-long / 2 + (i + 0.5) * long / caps, high + 0.035, 0);
    const [made, way] = place(shape, new THREE.Vector3(thatch ? 0 : 1, 0, thatch ? 1 : 0));
    k.add(made, k.of(colours), stuff, stage, way);
  }
}
// The wall below a gable: a triangle, standing across X, or across Z when turned.
function gable(k, { wide, low, high, x = 0, z = 0, thick = 0.06, colour = PLASTER, stuff = STUFF.plaster, quarter = false, stage = 2 }) {
  const shape = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-wide / 2, low), new THREE.Vector2(wide / 2, low), new THREE.Vector2(0, high)]), { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2);
  if (!quarter) shape.rotateY(Math.PI / 2);
  k.add(shape.translate(x, 0, z), colour, stuff, stage, X);
}
// A window in a wall that looks along (nx, nz).
function pane(k, x, y, z, { w = 0.36, h = 0.4, nx = 0, nz = 1, shutters = false, bars = true, frame = DARK }) {
  const turn = Math.atan2(nx, nz), put = (bw, bh, bd, ax, ay, az, colour, stuff) => {
    spot.set(ax, ay, az).applyAxisAngle(UP, turn);
    k.box(bw, bh, bd, x + spot.x, y + spot.y, z + spot.z, colour, stuff, 4, [0, turn, 0]);
  };
  put(w, h, 0.03, 0, 0, 0.012, GLASS, STUFF.glass);
  for (const s of [-1, 1]) { put(0.05, h + 0.1, 0.07, s * (w / 2 + 0.01), 0, 0.02, frame, STUFF.timber); put(w + 0.12, 0.05, 0.08, 0, s * (h / 2 + 0.02), 0.024, frame, STUFF.timber); }
  if (bars) { put(0.025, h, 0.045, 0, 0, 0.02, frame, STUFF.timber); put(w, 0.025, 0.045, 0, 0, 0.02, frame, STUFF.timber); }
  if (shutters) for (const s of [-1, 1]) put(w * 0.5, h + 0.06, 0.03, s * (w * 0.78 + 0.03), 0, 0.03, PLANK, STUFF.timber);
}
function door(k, x, z, { w = 0.5, h = 1.05, base = 0.12, nx = 0, nz = 1, colour = PLANK } = {}) {
  const turn = Math.atan2(nx, nz), put = (bw, bh, bd, ax, ay, az, c, stuff) => { spot.set(ax, ay, az).applyAxisAngle(UP, turn); k.box(bw, bh, bd, x + spot.x, base + spot.y, z + spot.z, c, stuff, 4, [0, turn, 0]); };
  for (let i = 0; i < 4; i++) put(w / 4 - 0.008, h, 0.045, (i - 1.5) * (w / 4), h / 2, 0.015, colour, STUFF.timber);
  for (const s of [-1, 1]) put(0.075, h + 0.08, 0.1, s * (w / 2 + 0.03), h / 2 + 0.02, 0.02, DARK, STUFF.timber);
  put(w + 0.2, 0.09, 0.11, 0, h + 0.05, 0.022, DARK, STUFF.timber);
  for (const y of [0.24, 0.8]) put(w * 0.86, 0.04, 0.02, 0, h * y, 0.045, IRON, STUFF.plain);
  put(0.035, 0.09, 0.03, w * 0.34, h * 0.5, 0.055, '#a98f52', STUFF.plain);
  put(w + 0.24, 0.1, 0.24, 0, -base + 0.05, 0.12, STONE, STUFF.stone);
}
function chimney(k, x, z, top, { w = 0.38, d = 0.38, from = 0 } = {}) {
  k.box(w, top - from, d, x, (top + from) / 2, z, STONE, STUFF.stone, 2);
  k.box(w + 0.1, 0.07, d + 0.1, x, top - 0.08, z, GREY, STUFF.stone, 3);
  // Blocks that stand out a little.
  for (let i = 0; i < 7; i++) { const s = k.any() < 0.5 ? -1 : 1, y = from + (top - from) * ((i + 0.6) / 7.4); k.box(0.17, 0.12, d + 0.05, x + s * (w / 2 - 0.07), y, z, k.of(['#8d8a80', '#a3a097', '#85868a']), STUFF.stone, 2); }
  k.box(w * 0.55, 0.05, d * 0.55, x, top - 0.02, z, '#1c1a19', STUFF.plain, 3);
}
// Timbers over plaster on the long walls and the ends of a house.
function framing(k, w, d, low, high, { posts = 3, braces = true } = {}) {
  const T = 0.09, x1 = w / 2, z1 = d / 2;
  for (const s of [-1, 1]) {
    const z = s * (z1 + 0.012);
    for (let i = 0; i <= posts; i++) { const x = -x1 + (w * i) / posts; k.beam([x, low, z], [x, high, z], T, OAK, 1); }
    for (const y of [low + 0.03, high - 0.03]) k.beam([-x1 - 0.03, y, z], [x1 + 0.03, y, z], T, OAK, 1);
    if (braces) for (const e of [-1, 1]) k.beam([e * (x1 - 0.06), low + 0.08, z], [e * (x1 - w / posts + 0.04), high - 0.08, z], 0.065, OAK, 1);
    const x = s * (x1 + 0.012);
    for (let i = 0; i <= 2; i++) { const zz = -z1 + (d * i) / 2; k.beam([x, low, zz], [x, high, zz], T, OAK, 1); }
    for (const y of [low + 0.03, high - 0.02]) k.beam([x, y, -z1 - 0.03], [x, y, z1 + 0.03], T, OAK, 1);
    if (braces) for (const e of [-1, 1]) k.beam([x, low + 0.08, e * (z1 - 0.06)], [x, high - 0.08, e * 0.1], 0.065, OAK, 1);
  }
}
function gableBeams(k, x, d, low, high) {
  const z1 = d / 2;
  k.beam([x, low, 0], [x, high - 0.08, 0], 0.075, OAK, 1);
  for (const e of [-1, 1]) { k.beam([x, low, e * (z1 - 0.02)], [x, high - 0.02, 0], 0.085, OAK, 1); k.beam([x, low + 0.05, e * z1 * 0.5], [x, low + (high - low) * 0.42, 0], 0.055, OAK, 1); }
}
function barrel(k, x, z, { h = 0.42, r = 0.15, y = 0, open = null } = {}) {
  const shape = new THREE.LatheGeometry([[0.001, 0], [r * 0.82, 0], [r * 0.98, h * 0.28], [r * 1.02, h * 0.5], [r * 0.98, h * 0.72], [r * 0.82, h], [r * 0.7, h], [r * 0.7, h * 0.92], [0.001, h * 0.92]].map(([a, b]) => new THREE.Vector2(a, b)), 10);
  k.add(shape.translate(x, y, z), PLANK, STUFF.timber, 4, UP);
  for (const t of [0.2, 0.78]) k.add(new THREE.CylinderGeometry(r * 0.97, r * 0.97, h * 0.07, 10, 1, true).translate(x, y + h * t, z), IRON, STUFF.plain);
  if (open) k.add(new THREE.CircleGeometry(r * 0.7, 10).rotateX(-Math.PI / 2).translate(x, y + h * 0.95, z), open, STUFF.plain);
}
function crate(k, x, y, z, w, h, d, fill = null, turn = 0) {
  const at = (ax, az) => { spot.set(ax, 0, az).applyAxisAngle(UP, turn); return [x + spot.x, z + spot.z]; };
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
    const yy = y + h * (0.27 + i * 0.48);
    let [ax, az] = at(0, s * d / 2); k.box(w, h * 0.4, 0.022, ax, yy, az, PALE, STUFF.timber, 4, [0, turn, 0]);
    [ax, az] = at(s * w / 2, 0); k.box(0.022, h * 0.4, d, ax, yy, az, PALE, STUFF.timber, 4, [0, turn, 0]);
  }
  k.box(w * 0.96, 0.02, d * 0.96, x, y + 0.02, z, PLANK, STUFF.timber, 4, [0, turn, 0]);
  if (!fill) return;
  const across = Math.max(2, Math.round(w / 0.11)), deep = Math.max(1, Math.round(d / 0.11));
  for (let i = 0; i < across; i++) for (let j = 0; j < deep; j++) { const [ax, az] = at((i + 0.5) / across * w * 0.9 - w * 0.45 + k.any(-0.01, 0.01), (j + 0.5) / deep * d * 0.9 - d * 0.45); k.ball(0.058 * k.any(0.88, 1.15), ax, y + h * 0.92 + k.any(-0.01, 0.025), az, k.of(fill), STUFF.plain, 4, [1, 0.92, 1], 0); }
}
function sack(k, x, z, size = 1, y = 0) { k.ball(0.15 * size, x, y + 0.13 * size, z, '#c4ad80', STUFF.cloth, 4, [1, 1.02, 0.86]); k.ball(0.06 * size, x, y + 0.29 * size, z, '#b59d70', STUFF.cloth, 4, [1, 0.8, 1]); }
// Logs, piled up along X.
function logs(k, x, z, { long = 1.1, r = 0.095, rows = [4, 3, 2], turn = 0, y = 0, stage = 4 } = {}) {
  const lay = (ax, ay, az, rr) => {
    const make = (shape) => shape.rotateY(turn).translate(x, 0, z), at = long / 2 + k.any(-0.05, 0.05);
    k.add(make(new THREE.CylinderGeometry(rr, rr * 1.06, at * 2, 9).rotateZ(Math.PI / 2).translate(ax, ay, az)), BARK, STUFF.timber, stage, new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn)));
    for (const s of [-1, 1]) k.add(make(new THREE.CircleGeometry(rr * 0.9, 9).rotateY(s * Math.PI / 2).translate(ax + s * (at + 0.004), ay, az)), CUT, STUFF.plain, stage);
  };
  rows.forEach((count, row) => { for (let i = 0; i < count; i++) lay(k.any(-0.04, 0.04), y + r + row * r * 1.72, (i - (count - 1) / 2) * r * 2.05, r * k.any(0.88, 1.04)); });
}
// Posts with two rails around something. gates: where the way in is left open, as [side, from, to].
function fence(k, x0, z0, x1, z1, { high = 0.5, gates = [], stage = 1, step = 0.75 } = {}) {
  const sides = [[[x0, z1], [x1, z1]], [[x1, z1], [x1, z0]], [[x1, z0], [x0, z0]], [[x0, z0], [x0, z1]]];
  sides.forEach(([[ax, az], [bx, bz]], side) => {
    const long = Math.hypot(bx - ax, bz - az), count = Math.max(1, Math.round(long / step)), gate = gates.find(([one]) => one === side), at = (t) => [ax + (bx - ax) * t, az + (bz - az) * t];
    const open = (t) => gate && t * long > gate[1] && t * long < gate[2];
    for (let i = 0; i < count + (side === 3 ? 0 : 1); i++) { const t = i / count; if (open(t)) continue; const [x, z] = at(t); k.box(0.075, high * k.any(1.02, 1.16), 0.075, x, high * 0.5, z, k.of([OAK, '#745239', '#634430']), STUFF.timber, stage, [k.any(-0.05, 0.05), k.any(-0.3, 0.3), k.any(-0.05, 0.05)]); }
    for (let i = 0; i < count; i++) {
      if (open((i + 0.5) / count)) continue;
      const [ax2, az2] = at(i / count), [bx2, bz2] = at((i + 1) / count);
      for (const y of [0.42, 0.82]) k.beam([ax2, high * y + k.any(-0.025, 0.025), az2], [bx2, high * y + k.any(-0.025, 0.025), bz2], 0.045, k.of(['#7c5a3d', '#6d4d34', PLANK]), stage, 0.065);
    }
    if (gate) for (const t of [gate[1] / long, gate[2] / long]) { const [x, z] = at(t); k.box(0.1, high * 1.3, 0.1, x, high * 0.64, z, OAK, STUFF.timber, stage); }
  });
}
// Walls of round logs, laid over each other at the corners.
function cabin(k, w, d, low, high, x = 0, z = 0) {
  const r = 0.085, rows = Math.round((high - low) / (r * 1.85));
  for (let i = 0; i < rows; i++) { const y = low + r + (i * (high - low - r)) / rows; for (const s of [-1, 1]) { k.pole([x - w / 2 - 0.12, y, z + s * d / 2], [x + w / 2 + 0.12, y, z + s * d / 2], r, k.of([BARK, '#7b5a3c', '#6a4a30', '#83603f']), 2, 7); k.pole([x + s * w / 2, y + r * 0.9, z - d / 2 - 0.12], [x + s * w / 2, y + r * 0.9, z + d / 2 + 0.12], r, k.of([BARK, '#7b5a3c', '#6a4a30']), 2, 7); } }
  k.box(w - 0.08, high - low, d - 0.08, x, (low + high) / 2, z, DARK, STUFF.timber, 2);
}
function bloom(k, x, z, colours, y = 0) { k.ball(0.09, x, y + 0.08, z, '#4f7a34', STUFF.leaf, 4, [1, 0.8, 1], 0); for (let i = 0; i < 4; i++) k.ball(0.028, x + k.any(-0.08, 0.08), y + 0.13 + k.any(0, 0.05), z + k.any(-0.08, 0.08), k.of(colours), STUFF.plain, 4, [1, 1, 1], 0); }

// ---- The buildings.

function cottage(seed, porch) {
  const k = workshop(seed), W = 2.3, D = 1.7, LOW = 0.2, HIGH = 1.36, RIDGE = 2.62, zc = -0.12;
  const from = k.pieces.length;
  k.box(W + 0.12, 0.42, D + 0.12, 0, 0.0, 0, STONE, STUFF.stone, 0);
  k.box(W, HIGH - LOW, D, 0, (HIGH + LOW) / 2, 0, PLASTER, STUFF.plaster, 2);
  framing(k, W, D, LOW, HIGH);
  for (const s of [-1, 1]) { gable(k, { wide: D, low: HIGH, high: RIDGE - 0.12, x: s * (W / 2 - 0.02) }); gableBeams(k, s * (W / 2 + 0.03), D, HIGH, RIDGE - 0.1); }
  // Stones at the corners.
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let i = 0; i < 2; i++) k.box(0.24, 0.13, 0.22, sx * W / 2, 0.1 + i * 0.14, sz * D / 2, k.of(['#8f8d85', '#a5a298', '#84858a']), STUFF.stone, 0, [0, k.any(-0.2, 0.2), 0]);
  roof(k, { long: W + 0.46, low: HIGH - 0.2, high: RIDGE, run: D / 2 + 0.34 });
  const doorX = porch ? -0.52 : 0.1;
  door(k, doorX, D / 2 + 0.03, { base: 0.18, h: 0.98 });
  pane(k, 0.76, 0.84, D / 2 + 0.03, { shutters: !porch, w: porch ? 0.42 : 0.3 });
  if (!porch) pane(k, -0.68, 0.84, D / 2 + 0.03, { shutters: true, w: 0.3 });
  pane(k, W / 2 + 0.03, 0.84, 0, { nx: 1, nz: 0, w: 0.32 });
  pane(k, W / 2 + 0.04, 1.78, 0, { nx: 1, nz: 0, w: 0.22, h: 0.24, bars: false });
  pane(k, -0.45, 0.84, -D / 2 - 0.03, { nz: -1 }); pane(k, 0.55, 0.84, -D / 2 - 0.03, { nz: -1 });
  chimney(k, -W / 2 + 0.12, porch ? -0.2 : 0.14, 3.02, { from: 0.1 });
  if (porch) {
    // A second gable to the front, with a room below it.
    k.box(1.0, HIGH - LOW + 0.1, 0.5, 0.62, (HIGH + LOW) / 2 + 0.05, D / 2 + 0.2, PLASTER, STUFF.plaster, 2);
    k.box(1.08, 0.38, 0.58, 0.62, 0.02, D / 2 + 0.2, STONE, STUFF.stone, 0);
    for (const x of [0.12, 1.12]) k.beam([x, LOW, D / 2 + 0.46], [x, HIGH + 0.05, D / 2 + 0.46], 0.09);
    k.beam([0.1, HIGH, D / 2 + 0.46], [1.14, HIGH, D / 2 + 0.46], 0.09); k.beam([0.1, LOW + 0.04, D / 2 + 0.46], [1.14, LOW + 0.04, D / 2 + 0.46], 0.09);
    gable(k, { wide: 1.0, low: HIGH + 0.04, high: 2.18, x: 0.62, z: D / 2 + 0.43, quarter: true });
    k.beam([0.62, HIGH, D / 2 + 0.47], [0.62, 2.1, D / 2 + 0.47], 0.07);
    roof(k, { long: 1.34, low: HIGH - 0.08, high: 2.28, run: 0.68, x: 0.62, z: D / 2 + 0.05, quarter: true, rows: 4 });
    pane(k, 0.62, 0.84, D / 2 + 0.47, { w: 0.42 });
  }
  // Wood for the winter, against the wall with the chimney.
  logs(k, -W / 2 - 0.2, -0.5, { long: 0.5, r: 0.05, rows: [5, 5, 4, 3], turn: 0 });
  for (const { shape } of k.pieces.slice(from)) shape.translate(0.04, 0, zc);
  barrel(k, porch ? -1.05 : -1.12, 1.05, { h: 0.4, r: 0.14, open: '#4a6a78' });
  if (!porch) bloom(k, 0.72, 0.98, ['#e4574b', '#f0c04a', '#f2efe6']); else { sack(k, -0.02, 1.02, 0.8); }
  bloom(k, 1.24, 1.0, ['#e9a0b8', '#f2efe6', '#c66bb0']);
  return k.pieces;
}

function well() {
  const k = workshop(3), stones = 11;
  for (let row = 0; row < 4; row++) for (let i = 0; i < stones; i++) { const a = ((i + (row % 2) * 0.5) / stones) * Math.PI * 2; k.box(0.3 * k.any(0.9, 1.05), 0.135, 0.17, Math.sin(a) * 0.5, 0.06 + row * 0.137, Math.cos(a) * 0.5, k.of(['#97958d', '#a9a69c', '#85868a', '#8f8b80']), STUFF.stone, 0, [k.any(-0.03, 0.03), a, 0]); }
  k.add(new THREE.CylinderGeometry(0.44, 0.44, 0.5, 14, 1, true).scale(-1, 1, 1).translate(0, 0.28, 0), '#5d5c58', STUFF.stone, 0);
  k.add(new THREE.CircleGeometry(0.44, 14).rotateX(-Math.PI / 2).translate(0, 0.24, 0), '#17242b', STUFF.glass, 0);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; k.box(0.36, 0.06, 0.24, Math.sin(a) * 0.5, 0.585, Math.cos(a) * 0.5, k.of(['#a5a298', '#96948c']), STUFF.stone, 2, [0, a, 0]); }
  for (const s of [-1, 1]) { k.beam([s * 0.56, 0, 0], [s * 0.56, 1.42, 0], 0.09); k.beam([s * 0.56, 1.05, 0], [s * 0.56, 1.36, 0.3], 0.05); k.beam([s * 0.56, 1.05, 0], [s * 0.56, 1.36, -0.3], 0.05); }
  k.pole([-0.66, 1.08, 0], [0.72, 1.08, 0], 0.055, PLANK, 2); k.pole([0.72, 1.08, 0], [0.72, 0.9, 0], 0.02, IRON, 4, 6, STUFF.plain);
  for (let i = 0; i < 5; i++) k.pole([-0.1 + i * 0.045, 1.08, 0], [-0.07 + i * 0.045, 1.08, 0], 0.075, ROPE, 4, 8, STUFF.cloth);
  k.pole([0, 1.05, 0.04], [0, 0.78, 0.04], 0.012, ROPE, 4, 5, STUFF.cloth);
  barrel(k, 0, 0.04, { h: 0.2, r: 0.1, y: 0.6 });
  roof(k, { long: 1.5, low: 1.32, high: 1.86, run: 0.56, thatch: false, rows: 4 });
  barrel(k, 0.78, 0.62, { h: 0.36, r: 0.14, open: '#4a6a78' });
  k.box(0.5, 0.12, 0.24, -0.66, 0.1, 0.72, STONE, STUFF.stone, 4, [0, 0.4, 0]);
  return k.pieces;
}

const FRUIT = [['#d8572f', '#e07a34', '#c9402c'], ['#8fae3a', '#6f9a34', '#a9c04b'], ['#e8b53b', '#dba02e'], ['#b0522f', '#94402a'], ['#d9cdb0', '#c9b98f'], ['#7a3f63', '#8d4d74']];
function market() {
  const k = workshop(5);
  for (const [x, z] of [[-0.72, 0.42], [0.72, 0.42], [-0.72, -0.42], [0.72, -0.42]]) k.beam([x, 0, z], [x, z > 0 ? 1.36 : 1.62, z], 0.07);
  k.beam([-0.78, 1.36, 0.42], [0.78, 1.36, 0.42], 0.06); k.beam([-0.78, 1.62, -0.42], [0.78, 1.62, -0.42], 0.06);
  for (const s of [-1, 1]) k.beam([s * 0.72, 1.36, 0.42], [s * 0.72, 1.62, -0.42], 0.055);
  // The counter, with planks in front.
  k.box(1.6, 0.05, 0.62, 0, 0.6, 0.22, PALE, STUFF.timber, 2);
  for (let i = 0; i < 9; i++) k.box(0.165, 0.5, 0.03, -0.7 + i * 0.175, 0.32, 0.46, k.of([PLANK, '#7c5a3b', PALE]), STUFF.timber, 2);
  k.box(1.5, 0.04, 0.3, 0, 0.92, -0.3, PLANK, STUFF.timber, 2);
  // Striped cloth, that hangs a little and ends in scallops.
  const stripes = 9, wide = 1.84;
  for (let i = 0; i < stripes; i++) {
    const x = -wide / 2 + (i + 0.5) * wide / stripes, dyed = i % 2 === 0, steps = 5;
    for (let j = 0; j < steps; j++) {
      const at = (t) => [1.72 - 0.4 * t - 0.09 * Math.sin(Math.PI * t), -0.62 + 1.32 * t], [y0, z0] = at(j / steps), [y1, z1] = at((j + 1) / steps);
      k.beam([x, y0, z0], [x, y1, z1], wide / stripes * 1.002, dyed ? '#ffffff' : '#efe7d6', 3, 0.022, dyed ? STUFF.dyed : STUFF.cloth);
    }
    k.add(new THREE.CircleGeometry(wide / stripes / 2, 8, Math.PI, Math.PI).scale(1, 1.3, 1).translate(x, 1.31, 0.71), dyed ? '#ffffff' : '#efe7d6', dyed ? STUFF.dyed : STUFF.cloth, 3);
    k.box(wide / stripes * 1.002, 0.06, 0.012, x, 1.33, 0.705, dyed ? '#ffffff' : '#efe7d6', dyed ? STUFF.dyed : STUFF.cloth, 3);
  }
  [-0.55, -0.18, 0.19, 0.56].forEach((x, i) => crate(k, x, 0.63, 0.24, 0.33, 0.11, 0.4, FRUIT[i % FRUIT.length]));
  crate(k, -0.4, 0.94, -0.3, 0.36, 0.1, 0.24, FRUIT[4]); crate(k, 0.35, 0.94, -0.3, 0.4, 0.1, 0.24, FRUIT[5]);
  barrel(k, 0.88, 0.62, { open: '#c98f3a' }); crate(k, -0.84, 0, 0.72, 0.3, 0.2, 0.26, FRUIT[1], 0.3); sack(k, 0.52, 0.74, 0.8);
  return k.pieces;
}

function lumber() {
  const k = workshop(7), x0 = -0.72;
  // An open shed.
  for (const x of [-1.72, -0.72, 0.28]) for (const z of [-0.95, 0.75]) { k.box(0.24, 0.12, 0.24, x, 0.05, z, STONE, STUFF.stone, 0); k.beam([x, 0.05, z], [x, 1.3, z], 0.12); }
  for (const z of [-0.95, 0.75]) { k.beam([-1.85, 1.3, z], [0.41, 1.3, z], 0.11); for (const x of [-1.72, -0.72]) { k.beam([x, 0.88, z], [x + 0.36, 1.27, z], 0.06); k.beam([x + 1, 0.88, z], [x + 0.64, 1.27, z], 0.06); } }
  for (const x of [-1.72, -0.72, 0.28]) { k.beam([x, 1.3, -1.02], [x, 1.3, 0.82], 0.09); k.beam([x, 1.3, 0.8], [x, 2.02, -0.1], 0.08); k.beam([x, 1.3, -1.0], [x, 2.02, -0.1], 0.08); }
  k.beam([-1.85, 2.02, -0.1], [0.41, 2.02, -0.1], 0.09);
  roof(k, { long: 2.5, low: 1.2, high: 2.12, run: 1.16, x: x0, z: -0.1, thatch: false, rows: 7 });
  // A trestle with a trunk on it, and a saw.
  for (const x of [-1.25, -0.4]) { k.beam([x, 0, -0.1], [x, 0.56, 0.26], 0.055, PLANK, 4); k.beam([x, 0, 0.26], [x, 0.56, -0.1], 0.055, PLANK, 4); }
  logs(k, -0.82, 0.08, { long: 1.5, r: 0.11, rows: [1], y: 0.42 });
  k.box(0.5, 0.012, 0.09, -0.62, 0.72, 0.08, '#aeb2b4', STUFF.plain, 4, [0, 1.5, 0.12]);
  for (let i = 0; i < 6; i++) k.box(0.95, 0.045, 0.2, -1.28, 0.05 + i * 0.05, -0.68 + k.any(-0.02, 0.02), k.of([PALE, CUT, PLANK]), STUFF.timber, 4);
  logs(k, 1.2, -0.75, { long: 1.25, r: 0.115, rows: [5, 4, 3, 2] });
  logs(k, 1.22, 0.62, { long: 1.15, r: 0.1, rows: [4, 3, 2, 1] });
  // A chopping block with an axe in it.
  k.pole([0.42, 0, 1.12], [0.42, 0.28, 1.12], 0.17, BARK, 4, 10); k.add(new THREE.CircleGeometry(0.16, 10).rotateX(-Math.PI / 2).translate(0.42, 0.283, 1.12), CUT);
  k.beam([0.42, 0.33, 1.12], [0.66, 0.62, 1.2], 0.035, PALE, 4); k.box(0.17, 0.1, 0.03, 0.42, 0.33, 1.12, '#9a9fa3', STUFF.plain, 4, [0, 0.3, 0.8]);
  for (let i = 0; i < 9; i++) k.box(0.13, 0.035, 0.05, 0.42 + k.any(-0.45, 0.45), 0.02, 1.12 + k.any(-0.22, 0.22), CUT, STUFF.timber, 4, [0, k.any(0, 3), 0]);
  return k.pieces;
}

function forester() {
  const k = workshop(9), x = -0.45;
  k.box(1.6, 0.16, 1.3, x, 0.04, -0.12, STONE, STUFF.stone, 0);
  cabin(k, 1.4, 1.1, 0.12, 1.15, x, -0.12);
  for (const s of [-1, 1]) gable(k, { wide: 1.1, low: 1.12, high: 1.92, x: x + s * 0.68, z: -0.12, colour: PLANK, stuff: STUFF.timber });
  roof(k, { long: 1.9, low: 1.02, high: 2.02, run: 0.82, x, z: -0.12, thatch: false, colours: MOSSY, rows: 6 });
  door(k, x - 0.18, 0.55, { base: 0.1, h: 0.92, w: 0.42 }); pane(k, x + 0.42, 0.72, 0.53, { w: 0.24, h: 0.28 });
  chimney(k, x - 0.42, -0.4, 2.2, { from: 1.2, w: 0.26, d: 0.26 });
  // Young trees, waiting to be planted.
  for (let i = 0; i < 6; i++) { const px = 0.72 + (i % 3) * 0.3, pz = -0.38 + Math.floor(i / 3) * 0.55; k.add(new THREE.CylinderGeometry(0.1, 0.075, 0.15, 8).translate(px, 0.08, pz), '#a5603c', STUFF.plain); k.pole([px, 0.1, pz], [px, 0.3, pz], 0.014, BARK, 4, 5); if (i % 2) for (let j = 0; j < 3; j++) k.add(new THREE.ConeGeometry(0.13 - j * 0.033, 0.18, 7).translate(px, 0.27 + j * 0.1, pz), '#3f7a3c', STUFF.leaf); else k.ball(0.13, px, 0.4, pz, '#6d9f3d', STUFF.leaf, 4, [1, 1.1, 1], 1); }
  k.beam([1.22, 0, 0.72], [1.12, 0.75, 0.5], 0.03, PALE, 4); k.box(0.13, 0.17, 0.02, 1.225, 0.08, 0.73, '#8d9296', STUFF.plain, 4, [0.3, 0, 0]);
  sack(k, 0.62, 0.72, 0.75); barrel(k, -1.33, 0.52, { h: 0.36, r: 0.13, open: '#4a6a78' });
  return k.pieces;
}

function quarry() {
  const k = workshop(11);
  const rock = (r, x, y, z, s) => { const shape = new THREE.IcosahedronGeometry(r, 1), at = shape.getAttribute('position'); for (let i = 0; i < at.count; i++) { const m = 1 + 0.16 * Math.sin(at.getX(i) * 9 + x * 5) * Math.cos(at.getZ(i) * 8 + z * 3); at.setXYZ(i, at.getX(i) * m, at.getY(i) * m, at.getZ(i) * m); } k.add(shape.scale(...s).rotateY(k.any(0, 6)).translate(x, y, z), k.of(['#8c8a85', '#9a978f', '#7f7e7c']), STUFF.stone, 0); };
  rock(0.8, -0.65, 0.2, -0.85, [1.2, 0.95, 0.75]); rock(0.62, 0.45, 0.1, -1.0, [1.3, 0.9, 0.7]); rock(0.45, 1.15, 0.08, -0.6, [0.9, 0.8, 1]); rock(0.35, -1.25, 0.05, -0.2, [1, 0.8, 1]);
  // A crane of beams, with a block on its rope.
  for (const s of [-1, 1]) k.beam([0.1 + s * 0.42, 0, 0.3], [0.1, 1.75, 0.05], 0.09);
  k.beam([0.1, 0, -0.55], [0.1, 1.75, 0.05], 0.09); k.beam([0.1, 1.2, -0.12], [0.1, 2.15, 1.05], 0.085, OAK, 1); k.beam([0.1, 1.72, 0.05], [0.1, 2.1, 1.0], 0.03, ROPE, 4, 0.03, STUFF.cloth);
  k.pole([0.1, 2.12, 1.02], [0.1, 0.72, 1.02], 0.014, ROPE, 4, 5, STUFF.cloth); k.pole([-0.28, 0.55, 0.3], [0.48, 0.55, 0.3], 0.07, PLANK, 2);
  k.box(0.42, 0.3, 0.34, 0.1, 0.52, 1.02, '#a9a69c', STUFF.stone, 4, [0, 0.3, 0]); for (const s of [-1, 1]) k.beam([0.1, 0.92, 1.02], [0.1 + s * 0.2, 0.67, 1.02 + s * 0.06], 0.014, ROPE, 4, 0.014, STUFF.cloth);
  // Blocks, cut and stacked.
  for (const [x, y, z] of [[-1.05, 0, 0.75], [-0.62, 0, 0.85], [-0.86, 0.22, 0.8], [1.05, 0, 0.4], [1.08, 0, 0.82], [1.06, 0.22, 0.6]]) k.box(0.4, 0.21, 0.32, x, y + 0.11, z, k.of(['#a9a69c', '#96948c', '#b1aea4']), STUFF.stone, 4, [0, k.any(-0.12, 0.12), 0]);
  for (let i = 0; i < 10; i++) k.ball(0.06 * k.any(0.6, 1.3), k.any(-1.2, 1.2), 0.03, k.any(0.9, 1.35), GREY, STUFF.stone, 4, [1.2, 0.7, 1], 0);
  k.beam([-0.35, 0, 1.25], [-0.12, 0.66, 1.15], 0.03, PALE, 4); k.add(new THREE.TorusGeometry(0.2, 0.022, 5, 9, 1.5).rotateZ(0.85).translate(-0.13, 0.46, 1.15), IRON);
  return k.pieces;
}

function hunter() {
  const k = workshop(13), x = -0.35, z = -0.35;
  k.box(2.1, 0.18, 1.6, x, 0.04, z, STONE, STUFF.stone, 0);
  cabin(k, 1.86, 1.34, 0.13, 1.22, x, z);
  for (const s of [-1, 1]) { gable(k, { wide: 1.34, low: 1.2, high: 2.36, x: x + s * 0.92, z, colour: PLANK, stuff: STUFF.timber }); k.beam([x + s * 1.16, 1.02, z + 0.98], [x + s * 1.16, 2.62, z - 0.1], 0.07, DARK, 3); k.beam([x + s * 1.16, 1.02, z - 0.98], [x + s * 1.16, 2.62, z + 0.1], 0.07, DARK, 3); }
  roof(k, { long: 2.3, low: 1.06, high: 2.46, run: 1.0, x, z, thatch: false, rows: 8 });
  door(k, x + 0.2, z + 0.7, { base: 0.1, h: 0.95 }); pane(k, x - 0.5, 0.74, z + 0.7, { w: 0.28, h: 0.3 }); chimney(k, x - 0.55, z - 0.32, 2.75, { from: 1.4, w: 0.32, d: 0.32 });
  // Antlers above the door.
  for (const s of [-1, 1]) { k.beam([x + 0.2, 1.26, z + 0.78], [x + 0.2 + s * 0.24, 1.46, z + 0.86], 0.028, '#dccba6', 4); for (const t of [0.4, 0.75]) k.beam([x + 0.2 + s * 0.24 * t, 1.26 + 0.2 * t, z + 0.82], [x + 0.2 + s * (0.24 * t + 0.02), 1.42 + 0.2 * t, z + 0.88], 0.02, '#dccba6', 4); }
  // A hide on a frame, and a target of straw.
  for (const dx of [0, 0.62]) k.beam([0.86 + dx * 0.8, 0, 0.35 + dx * 0.5], [0.86 + dx * 0.8, 1.0, 0.35 + dx * 0.5], 0.045); k.beam([0.82, 0.98, 0.33], [1.4, 0.98, 0.68], 0.04); k.beam([0.82, 0.18, 0.33], [1.4, 0.18, 0.68], 0.04);
  k.add(new THREE.CircleGeometry(0.26, 7).scale(0.95, 1.35, 1).rotateY(-0.54).translate(1.12, 0.58, 0.52), '#a3754a', STUFF.cloth); k.add(new THREE.CircleGeometry(0.26, 7).scale(0.95, 1.35, 1).rotateY(Math.PI - 0.54).translate(1.115, 0.58, 0.51), '#b98a5c', STUFF.cloth);
  k.add(new THREE.CylinderGeometry(0.3, 0.3, 0.13, 14).rotateX(Math.PI / 2).translate(-0.95, 0.5, 1.12), '#d3ab55', STUFF.thatch, 4, UP); for (const [r, c] of [[0.2, '#f0e8d4'], [0.11, '#b8412f']]) k.add(new THREE.CircleGeometry(r, 14).translate(-0.95, 0.5, 1.19 + (0.21 - r) * 0.05), c); for (const s of [-1, 1]) k.beam([-0.95 + s * 0.2, 0, 1.2], [-0.95, 0.72, 1.04], 0.04);
  barrel(k, 0.95, -0.7); logs(k, 1.05, -0.2, { long: 0.5, r: 0.05, rows: [4, 3, 2], turn: 0.2 });
  return k.pieces;
}

function fisher() {
  const k = workshop(15), x = -0.5;
  for (const px of [-1.2, -0.5, 0.2]) for (const z of [-0.65, 0.5]) k.pole([px, -0.35, z], [px, 0.28, z], 0.06, DARK, 0);
  for (let i = 0; i < 9; i++) k.box(0.19, 0.05, 1.5, -1.3 + i * 0.2, 0.27, -0.02, k.of([PLANK, PALE, '#7c5a3b']), STUFF.timber, 0);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.box(0.17, 0.98, 0.04, x - 0.66 + i * 0.165, 0.78, -0.2 + s * 0.42, k.of(['#8c7a62', '#7d6b55', '#99876c']), STUFF.timber, 2);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.box(0.04, 0.98, 0.17, x + s * 0.73, 0.78, -0.53 + i * 0.165, k.of(['#8c7a62', '#7d6b55']), STUFF.timber, 2);
  k.box(1.42, 0.95, 0.8, x, 0.77, -0.2, DARK, STUFF.timber, 2);
  for (const s of [-1, 1]) gable(k, { wide: 0.86, low: 1.24, high: 1.78, x: x + s * 0.72, z: -0.2, colour: '#8c7a62', stuff: STUFF.timber });
  roof(k, { long: 1.75, low: 1.14, high: 1.86, run: 0.66, x, z: -0.2, thatch: false, colours: SLATE, rows: 5 });
  door(k, x - 0.2, 0.25, { base: 0.3, h: 0.84, w: 0.4, colour: '#4d7382' }); pane(k, x + 0.4, 0.86, 0.24, { w: 0.24, h: 0.26 });
  // Nets and fish hung up to dry.
  for (const px of [0.62, 1.3]) k.beam([px, 0, -0.45], [px, 1.05, -0.45], 0.05); k.beam([0.55, 1.03, -0.45], [1.37, 1.03, -0.45], 0.04);
  for (let i = 0; i < 9; i++) k.beam([0.66 + i * 0.075, 1.02, -0.45], [0.64 + i * 0.08, 0.35 + 0.1 * Math.sin(i * 1.3), -0.41], 0.01, '#9fae9a', 4, 0.01, STUFF.cloth); for (let j = 0; j < 6; j++) k.beam([0.65, 0.92 - j * 0.1, -0.44], [1.29, 0.9 - j * 0.1, -0.44], 0.01, '#9fae9a', 4, 0.01, STUFF.cloth);
  for (const px of [0.62, 1.32]) k.beam([px, 0, 0.62], [px, 0.82, 0.62], 0.045); k.beam([0.56, 0.8, 0.62], [1.38, 0.8, 0.62], 0.03);
  for (let i = 0; i < 6; i++) { k.ball(0.07, 0.72 + i * 0.105, 0.66, 0.62, k.of(['#9aa9ab', '#b3b9b0', '#8a9a9c']), STUFF.plain, 4, [0.45, 1.5, 0.7], 1); k.add(new THREE.ConeGeometry(0.04, 0.07, 4).translate(0.72 + i * 0.105, 0.53, 0.62), '#8a9a9c'); }
  // An upturned boat.
  const boat = new THREE.SphereGeometry(0.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.42, 0.52, 1.05).rotateY(1.2).translate(0.95, 0.02, 0.12); k.add(boat, '#4f7480', STUFF.timber, 4, new THREE.Vector3(1, 0, 0.4)); barrel(k, -1.36, 0.68, { h: 0.34, r: 0.12 }); crate(k, 0.35, 0, 0.72, 0.36, 0.16, 0.28, ['#9fb0b2', '#b9bfb6'], 0.2);
  return k.pieces;
}

function garden() {
  const k = workshop(17);
  fence(k, -1.92, -1.42, 1.92, 1.42, { gates: [[0, 1.55, 2.3]], high: 0.44 });
  const kinds = ['cabbage', 'carrot', 'pumpkin', 'cabbage', 'bean', 'carrot'];
  for (let bed = 0; bed < 6; bed++) {
    const x = -1.3 + (bed % 3) * 1.3, z = bed < 3 ? -0.72 : 0.6;
    k.box(1.02, 0.3, 0.98, x, -0.06, z, SOIL, STUFF.soil, 0);
    for (let r = 0; r < 3; r++) k.box(0.98, 0.07, 0.17, x, 0.1, z - 0.31 + r * 0.31, k.of(['#6a4a30', '#5d4029', '#654630']), STUFF.soil, 1, [0.1, 0, 0]);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) {
      const px = x - 0.4 + i * 0.2 + k.any(-0.02, 0.02), pz = z - 0.31 + r * 0.31, kind = kinds[bed];
      if (kind === 'cabbage') { k.ball(0.085, px, 0.17, pz, '#8fb35a', STUFF.crop, 4, [1, 0.8, 1], 1); for (let j = 0; j < 4; j++) k.ball(0.07, px + Math.sin(j * 1.57) * 0.07, 0.13, pz + Math.cos(j * 1.57) * 0.07, k.of(['#5f8f45', '#6f9f4d']), STUFF.crop, 4, [1, 0.35, 1], 0); }
      else if (kind === 'pumpkin') { if (i % 2 === 0) k.ball(0.09, px, 0.18, pz, '#d9812c', STUFF.crop, 4, [1.1, 0.8, 1.1], 1); k.ball(0.09, px + 0.06, 0.15, pz + 0.05, '#4f7f38', STUFF.crop, 4, [1.2, 0.3, 1], 0); }
      else for (let j = 0; j < 5; j++) { const a = j * 1.26 + i, h = kind === 'bean' ? 0.42 : 0.24; k.beam([px, 0.12, pz], [px + Math.sin(a) * 0.075, 0.12 + h * k.any(0.75, 1), pz + Math.cos(a) * 0.075], 0.032, k.of(kind === 'bean' ? ['#4d8436', '#5e9640'] : ['#5d9b3f', '#71ad4a']), 4, 0.012, STUFF.crop); }
    }
  }
  barrel(k, 1.62, 1.12, { h: 0.36, r: 0.13, open: '#4a6a78' });
  // Someone made of straw, to keep the birds away.
  k.beam([-0.02, 0, -0.06], [-0.02, 0.92, -0.06], 0.045, PLANK, 4); k.beam([-0.36, 0.68, -0.06], [0.32, 0.68, -0.06], 0.035, PLANK, 4); k.box(0.24, 0.3, 0.12, -0.02, 0.6, -0.06, '#8a5140', STUFF.cloth, 4); for (const s of [-1, 1]) k.box(0.2, 0.1, 0.09, -0.02 + s * 0.21, 0.68, -0.06, '#8a5140', STUFF.cloth, 4); k.ball(0.09, -0.02, 0.87, -0.06, '#d6b063', STUFF.thatch); k.add(new THREE.ConeGeometry(0.11, 0.14, 9).translate(-0.02, 0.98, -0.06), '#6b5233', STUFF.cloth); k.add(new THREE.CylinderGeometry(0.16, 0.16, 0.015, 10).translate(-0.02, 0.92, -0.06), '#6b5233', STUFF.cloth);
  return k.pieces;
}

function wheat() {
  const k = workshop(19), w = 2.86, d = 2.36;
  fence(k, -w, -d, w, d, { gates: [[0, 2.45, 3.3]], high: 0.46, step: 0.95 });
  k.box(w * 2 - 0.35, 0.3, d * 2 - 0.35, 0, -0.1, 0, '#7a5a37', STUFF.soil, 0);
  for (let r = 0; r < 12; r++) k.box(w * 2 - 0.5, 0.05, 0.16, 0, 0.055, -d + 0.42 + r * 0.355, k.of(['#80603b', '#745434']), STUFF.soil, 1, [0.08, 0, 0]);
  return k.pieces;
}
// The stalks of a wheat field: thin leaves with an ear on top, as one shape for all of them.
export function stalks() {
  const at = [], tint = [], any = (n) => { const s = Math.sin(n * 91.7) * 43758.5453; return s - Math.floor(s); };
  let n = 1;
  for (let z = -2.06; z <= 2.06; z += 0.142) for (let x = -2.56; x <= 2.56; x += 0.128) {
    const px = x + (any(n++) - 0.5) * 0.12, pz = z + (any(n++) - 0.5) * 0.12, h = 0.58 + any(n++) * 0.2, a = any(n++) * 6.3, lean = 0.06 + any(n++) * 0.1, tone = 0.82 + any(n++) * 0.36, w = 0.021;
    const tx = px + Math.cos(a) * lean, tz = pz + Math.sin(a) * lean, sx = -Math.sin(a), sz = Math.cos(a);
    const put = (list, shade) => { for (const [vx, vy, vz] of list) { at.push(vx, vy, vz); tint.push(tone * shade, tone * shade, tone * shade); } };
    put([[px - sx * w, 0, pz - sz * w], [px + sx * w, 0, pz + sz * w], [tx, h * 0.86, tz]], 0.62);
    put([[px + Math.cos(a) * w * 2, 0, pz + Math.sin(a) * w * 2], [px - Math.cos(a) * w * 2, 0, pz - Math.sin(a) * w * 2], [px - Math.cos(a + 1) * 0.13, h * 0.62, pz - Math.sin(a + 1) * 0.13]], 0.72);
    // The ear nods outwards.
    const ex = tx + Math.cos(a) * 0.035, ez = tz + Math.sin(a) * 0.035, e = 0.03;
    for (const [dx, dz] of [[sx * e, sz * e], [Math.cos(a) * e, Math.sin(a) * e]]) { put([[tx, h * 0.76, tz], [tx + dx, h * 0.9, tz + dz], [ex, h * 1.1, ez]], 1.12); put([[tx, h * 0.76, tz], [ex, h * 1.1, ez], [tx - dx, h * 0.9, tz - dz]], 1.0); }
  }
  const made = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)).setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  const count = at.length / 3, up = new Float32Array(count * 3), things = new Float32Array(count * 2), along = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { up[i * 3] = (any(i) - 0.5) * 0.5; up[i * 3 + 1] = 1; up[i * 3 + 2] = (any(i + 7) - 0.5) * 0.5; things[i * 2] = STUFF.wheat; things[i * 2 + 1] = 4; along[i * 3 + 1] = 1; }
  return made.setAttribute('normal', new THREE.BufferAttribute(up, 3)).setAttribute('made', new THREE.BufferAttribute(things, 2)).setAttribute('along', new THREE.BufferAttribute(along, 3));
}

export const MILL = { hub: [0, 3.02, 0.86], wheel: [1.52, 0.42, -0.1] };
function windmill() {
  const k = workshop(21), ring = (r0, r1, y0, y1, sides, colour, stuff, stage) => { for (let i = 0; i < sides; i++) { const a = ((i + 0.5) / sides) * Math.PI * 2, wide = (r0 + r1) * Math.tan(Math.PI / sides), h = y1 - y0, lean = Math.atan2(r0 - r1, h), planks = stuff === STUFF.timber ? 4 : 1; for (let j = 0; j < planks; j++) { const shape = new THREE.BoxGeometry((wide / planks) * 1.0, h / Math.cos(lean), 0.09).translate(((j + 0.5) / planks - 0.5) * wide, 0, 0), at = shape.getAttribute('position'); for (let v = 0; v < at.count; v++) at.setX(v, at.getX(v) * (1 + ((r1 - r0) / (r0 + r1)) * (at.getY(v) / (h / 2)))); k.add(shape.rotateX(-lean).translate(0, (y0 + y1) / 2, (r0 + r1) / 2 - 0.04).rotateY(a), typeof colour === 'string' ? colour : k.of(colour), stuff, stage, UP); } } };
  // Stones below, planks above, and a cap that turns into the wind.
  ring(1.12, 0.98, -0.1, 0.72, 10, STONE, STUFF.stone, 0); ring(1.05, 1.05, 0.7, 0.8, 10, DARK, STUFF.timber, 1);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.beam([Math.sin(a) * 0.98, 0.78, Math.cos(a) * 0.98], [Math.sin(a) * 0.66, 2.72, Math.cos(a) * 0.66], 0.09, DARK, 1); }
  ring(0.95, 0.63, 0.8, 2.72, 8, ['#8a6444', '#7b573a', '#96704c', '#83603f'], STUFF.timber, 2); ring(0.74, 0.74, 2.68, 2.8, 8, DARK, STUFF.timber, 2);
  for (let r = 0; r < 5; r++) for (let i = 0; i < 14; i++) { const a = ((i + (r % 2) * 0.5) / 14) * Math.PI * 2, t = (r + 0.4) / 5, rr = 0.82 * (1 - t); k.box(0.36 * (1 - t * 0.75), 0.04, 0.36, Math.sin(a) * rr, 2.82 + 0.95 * t, Math.cos(a) * rr, k.of(BROWN), STUFF.shingle, 3, [0.82, a, 0]); }
  k.ball(0.09, 0, 3.82, 0, DARK, STUFF.timber, 3); k.pole([0, 3.02, 0.3], [0, 3.02, 0.92], 0.075, DARK, 3); k.box(0.42, 0.42, 0.3, 0, 3.02, 0.55, PLANK, STUFF.timber, 3);
  door(k, 0, 1.05, { base: 0.06, h: 0.95, w: 0.46 }); pane(k, 0, 1.78, 0.83, { w: 0.24, h: 0.3 }); pane(k, 0.86, 1.4, 0.1, { nx: 1, nz: 0, w: 0.22, h: 0.28 });
  sack(k, 0.62, 1.12, 0.95); sack(k, 0.86, 1.0, 0.85); sack(k, 0.72, 1.06, 0.7, 0.26); barrel(k, -0.72, 1.12);
  return k.pieces;
}
// Four sails around a hub, turning about Z.
export function sails() {
  const k = workshop(23);
  k.pole([0, 0, -0.1], [0, 0, 0.12], 0.13, DARK, 4, 10);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4, at = (along, side, z = 0) => [Math.sin(a) * along + Math.cos(a) * side, Math.cos(a) * along - Math.sin(a) * side, z];
    k.beam(at(0, 0, 0.05), at(1.82, 0, 0.05), 0.065, OAK, 4);
    for (const s of [0.4]) k.beam(at(0.42, s, 0.03), at(1.8, s, 0.03), 0.03, PLANK, 4);
    for (let j = 0; j < 8; j++) k.beam(at(0.45 + j * 0.19, -0.05, 0.03), at(0.45 + j * 0.19, 0.42, 0.03), 0.024, PLANK, 4);
    const quad = [at(0.45, 0.02, 0.012), at(1.78, 0.02, 0.012), at(1.78, 0.39, -0.02), at(0.45, 0.39, -0.02)], both = [[0, 1, 2], [0, 2, 3], [0, 2, 1], [0, 3, 2]].flat().flatMap((n) => quad[n]);
    const cloth = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(both, 3)); cloth.computeVertexNormals(); k.add(cloth, '#ddd4bd', STUFF.cloth);
  }
  return k.pieces;
}

function watermill() {
  const k = workshop(25), W = 2.1, D = 1.9, x = -0.25, z = -0.15;
  k.box(W + 0.14, 1.0, D + 0.14, x, 0.3, z, STONE, STUFF.stone, 0);
  const from = k.pieces.length;
  k.box(W, 1.1, D, 0, 1.32, 0, PLASTER, STUFF.plaster, 2); framing(k, W, D, 0.8, 1.88);
  for (const s of [-1, 1]) { gable(k, { wide: D, low: 1.86, high: 2.94, x: s * (W / 2 - 0.02) }); gableBeams(k, s * (W / 2 + 0.03), D, 1.88, 2.96); }
  roof(k, { long: W + 0.42, low: 1.7, high: 3.06, run: D / 2 + 0.3, thatch: false, rows: 8 });
  pane(k, -0.55, 1.36, D / 2 + 0.03, {}); pane(k, 0.4, 1.36, D / 2 + 0.03, {}); pane(k, W / 2 + 0.04, 2.2, 0, { nx: 1, nz: 0, w: 0.26, h: 0.3 }); pane(k, -W / 2 - 0.03, 1.36, 0.1, { nx: -1, nz: 0 });
  for (const { shape } of k.pieces.slice(from)) shape.translate(x, 0, z);
  door(k, x - 0.1, z + D / 2 + 0.09, { base: 0.06, h: 0.72, w: 0.5 }); chimney(k, x - 0.62, z - 0.35, 3.35, { from: 2.1, w: 0.32, d: 0.32 });
  // A roof on posts before the door, with sacks of flour.
  for (const px of [-1.15, 0.55]) k.beam([px, 0, 1.38], [px, 0.86, 1.38], 0.08);
  roof(k, { long: 2.0, low: 0.82, high: 1.2, run: 0.62, x: -0.3, z: 0.88, thatch: false, rows: 3, sides: [1] });
  sack(k, -0.95, 1.1, 0.9); sack(k, -0.7, 1.16, 0.8); sack(k, -0.84, 1.12, 0.7, 0.24); barrel(k, 0.36, 1.18);
  // What holds the wheel.
  k.box(0.2, 0.62, 0.5, 1.32 + 0.52, 0.12, MILL.wheel[2], STONE, STUFF.stone, 0); k.pole([0.8, MILL.wheel[1], MILL.wheel[2]], [1.95, MILL.wheel[1], MILL.wheel[2]], 0.07, DARK, 1, 8);
  return k.pieces;
}
// Turns about X.
export function wheel() {
  const k = workshop(27), n = 12, r = 0.98;
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; k.beam([s * 0.19, Math.sin(a) * r, Math.cos(a) * r], [s * 0.19, Math.sin(b) * r, Math.cos(b) * r], 0.05, DARK, 4, 0.12); if (i % 2 === 0) k.beam([s * 0.19, 0, 0], [s * 0.19, Math.sin(a) * r, Math.cos(a) * r], 0.05, OAK, 4, 0.06); }
  for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2; k.box(0.4, 0.03, 0.24, 0, Math.sin(a) * (r - 0.02), Math.cos(a) * (r - 0.02), k.of([PLANK, '#7c5a3b']), STUFF.timber, 4, [-a, 0, 0]); }
  k.pole([-0.28, 0, 0], [0.28, 0, 0], 0.11, DARK, 4, 9);
  return k.pieces;
}

function sheep() {
  const k = workshop(29), x = -1.35, z = -1.45, W = 2.3, D = 1.7;
  fence(k, -2.88, -2.88, 2.88, 2.88, { gates: [[0, 2.7, 3.5]], high: 0.5, step: 0.96 });
  k.box(W + 0.1, 0.34, D + 0.1, x, 0.0, z, STONE, STUFF.stone, 0);
  for (const s of [-1, 1]) for (let i = 0; i < 12; i++) if (s < 0 || i < 4 || i > 9) k.box(W / 12 - 0.01, 1.1, 0.05, x - W / 2 + (i + 0.5) * W / 12, 0.7, z + s * D / 2, k.of([PLANK, '#7c5a3b', '#96704c']), STUFF.timber, 2);
  for (const s of [-1, 1]) { for (let i = 0; i < 9; i++) k.box(0.05, 1.1, D / 9 - 0.01, x + s * W / 2, 0.7, z - D / 2 + (i + 0.5) * D / 9, k.of([PLANK, '#7c5a3b', '#96704c']), STUFF.timber, 2); gable(k, { wide: D, low: 1.22, high: 2.12, x: x + s * W / 2, z, colour: PLANK, stuff: STUFF.timber }); }
  for (const px of [-W / 2, -0.38, 0.72, W / 2]) k.beam([x + px, 0.1, z + D / 2 + 0.03], [x + px, 1.26, z + D / 2 + 0.03], 0.1);
  k.box(W - 0.1, 1.0, 0.04, x, 0.66, z - 0.35, '#2e2119', STUFF.timber, 2);
  roof(k, { long: W + 0.5, low: 1.08, high: 2.24, run: D / 2 + 0.36, x, z, thatch: false, rows: 7 });
  // Hay under the roof, and a trough.
  k.box(0.95, 0.42, 0.55, x + 0.2, 0.38, z + 0.32, '#d9b250', STUFF.thatch, 4); k.box(0.6, 0.32, 0.45, x + 0.05, 0.74, z + 0.28, '#cfa646', STUFF.thatch, 4, [0, 0.2, 0]);
  k.ball(0.42, 1.95, 0.24, -2.1, '#d9b250', STUFF.thatch, 4, [1.1, 0.95, 1.1], 1); k.box(1.0, 0.05, 0.3, 1.1, 0.14, 0.4, PLANK, STUFF.timber, 4); for (const s of [-1, 1]) { k.box(1.0, 0.18, 0.04, 1.1, 0.22, 0.4 + s * 0.16, PLANK, STUFF.timber, 4); k.box(0.04, 0.18, 0.34, 1.1 + s * 0.5, 0.22, 0.4, PLANK, STUFF.timber, 4); } k.box(0.92, 0.02, 0.28, 1.1, 0.27, 0.4, '#4a6a78', STUFF.glass, 4);
  barrel(k, x + W / 2 + 0.3, z + D / 2 + 0.1);
  return k.pieces;
}

function church() {
  const k = workshop(31), W = 2.0, L = 3.1, zc = -0.75, HIGH = 1.7, RIDGE = 3.05, T = 1.08, tz = 1.35;
  const wall = '#a9a59a';
  k.box(W + 0.24, 0.36, L + 0.24, 0, 0.06, zc, STONE, STUFF.stone, 0); k.box(T + 0.22, 0.4, T + 0.22, 0, 0.08, tz, STONE, STUFF.stone, 0);
  k.box(W, HIGH, L, 0, HIGH / 2 + 0.1, zc, wall, STUFF.stone, 2);
  for (const s of [-1, 1]) gable(k, { wide: W, low: HIGH + 0.08, high: RIDGE - 0.1, z: zc + s * (L / 2 - 0.05), quarter: true, colour: wall, stuff: STUFF.stone, thick: 0.1 });
  roof(k, { long: L + 0.24, low: HIGH - 0.06, high: RIDGE, run: W / 2 + 0.2, z: zc, thatch: false, colours: SLATE, rows: 9, quarter: true });
  // Buttresses, and tall windows with a pointed arch.
  const arch = (w, h) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h * 0.62); s.quadraticCurveTo(w / 2, h * 0.86, 0, h); s.quadraticCurveTo(-w / 2, h * 0.86, -w / 2, h * 0.62); return s; };
  const lancet = (x, y, z, turn, w = 0.26, h = 0.92) => { k.add(new THREE.ExtrudeGeometry(arch(w + 0.12, h + 0.1), { depth: 0.05, bevelEnabled: false, curveSegments: 4 }).rotateY(turn).translate(x, y - 0.05, z), '#c4bfb2', STUFF.stone, 4); k.add(new THREE.ExtrudeGeometry(arch(w, h), { depth: 0.07, bevelEnabled: false, curveSegments: 4 }).rotateY(turn).translate(x, y, z), '#39465a', STUFF.glass, 4); };
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const z = zc - L / 2 + 0.12 + i * ((L - 0.24) / 3); k.box(0.24, 1.25, 0.2, s * (W / 2 + 0.08), 0.62, z, '#9b978c', STUFF.stone, 2); k.box(0.26, 0.09, 0.22, s * (W / 2 + 0.06), 1.28, z, '#b5b0a4', STUFF.stone, 2, [0, 0, -s * 0.5]); if (i < 3) lancet(s * (W / 2 + 0.005), 0.58, z + (L - 0.24) / 6, s * Math.PI / 2); }
  lancet(0, 0.8, zc - L / 2 - 0.005, Math.PI, 0.42, 1.2);
  // The tower, with a bell and a tall roof.
  k.box(T, 2.62, T, 0, 1.36, tz, wall, STUFF.stone, 2); k.box(T + 0.14, 0.1, T + 0.14, 0, 2.7, tz, '#c4bfb2', STUFF.stone, 2);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { k.box(0.24, 0.62, 0.24, sx * (T / 2 - 0.12), 3.05, tz + sz * (T / 2 - 0.12), wall, STUFF.stone, 2); for (let i = 0; i < 6; i++) k.box(0.2, 0.16, 0.2, sx * (T / 2 + 0.01), 0.35 + i * 0.42, tz + sz * (T / 2 + 0.01), k.of(['#bab5a8', '#a19d91']), STUFF.stone, 2); }
  k.box(T + 0.12, 0.1, T + 0.12, 0, 3.4, tz, '#c4bfb2', STUFF.stone, 2); k.beam([-0.4, 3.32, tz], [0.4, 3.32, tz], 0.06, DARK, 4);
  k.add(new THREE.LatheGeometry([[0.001, 0.3], [0.08, 0.28], [0.1, 0.18], [0.12, 0.08], [0.17, 0], [0.15, 0]].map(([a, b]) => new THREE.Vector2(a, b)), 12).translate(0, 2.98, tz), '#b28a3c', STUFF.plain, 4);
  for (let r = 0; r < 7; r++) for (let side = 0; side < 4; side++) for (let i = 0; i < 4; i++) { const t = (r + 0.4) / 7, w = (T + 0.3) * (1 - t), a = side * Math.PI / 2; const shape = new THREE.BoxGeometry(w / 4 * 0.98, 0.035, 0.34).rotateX(1.18).translate((i - 1.5) * w / 4, 3.45 + 1.62 * t, w / 2); k.add(shape.rotateY(a).translate(0, 0, tz), k.of(SLATE), STUFF.shingle, 3, new THREE.Vector3(0, -1, 0)); }
  k.add(new THREE.ConeGeometry(0.93, 1.66, 4).rotateY(Math.PI / 4).translate(0, 4.24, tz), DARK, STUFF.timber, 3);
  k.beam([0, 5.0, tz], [0, 5.5, tz], 0.035, '#c9a44c', 4, 0.035, STUFF.plain); k.beam([-0.13, 5.32, tz], [0.13, 5.32, tz], 0.035, '#c9a44c', 4, 0.035, STUFF.plain);
  door(k, 0, tz + T / 2 + 0.03, { base: 0.26, h: 0.98, w: 0.56, colour: '#6d4a2d' });
  k.add(new THREE.ExtrudeGeometry(arch(0.8, 0.5), { depth: 0.08, bevelEnabled: false, curveSegments: 4 }).translate(0, 1.27, tz + T / 2), '#c4bfb2', STUFF.stone, 4);
  k.add(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 14).rotateX(Math.PI / 2).translate(0, 2.18, tz + T / 2 + 0.01), '#c4bfb2', STUFF.stone); k.add(new THREE.CylinderGeometry(0.145, 0.145, 0.07, 14).rotateX(Math.PI / 2).translate(0, 2.18, tz + T / 2 + 0.01), '#4a4f6a', STUFF.glass);
  for (let i = 0; i < 3; i++) k.box(1.0 + i * 0.16, 0.1, 0.22, 0, 0.2 - i * 0.08, tz + T / 2 + 0.2 + i * 0.17, '#b5b0a4', STUFF.stone, 4);
  bloom(k, 0.95, 1.2, ['#f2efe6', '#e9a0b8']); bloom(k, -0.95, 1.25, ['#f0c04a', '#f2efe6']);
  return k.pieces;
}

function hearth() {
  const k = workshop(33);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; k.ball(0.1 * k.any(0.85, 1.2), Math.sin(a) * 0.34, 0.05, 0.62 + Math.cos(a) * 0.34, k.of(['#8a8b86', '#7b7a74', '#97938a']), STUFF.stone, 0, [1.1, 0.8, 1], 1); }
  k.add(new THREE.CircleGeometry(0.33, 12).rotateX(-Math.PI / 2).translate(0, 0.02, 0.62), '#2a211b', STUFF.soil, 0);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3; k.pole([Math.sin(a) * 0.25, 0.03, 0.62 + Math.cos(a) * 0.25], [Math.sin(a) * 0.03, 0.27, 0.62 + Math.cos(a) * 0.03], 0.034, '#4a3021', 4, 6); }
  for (const [x, z, turn] of [[-0.85, 0.75, 1.35], [0.8, 0.95, -1.15]]) logs(k, x, z, { long: 0.85, r: 0.12, rows: [1], turn });
  // The cart they came with, and a roof of canvas over their stores.
  const cart = (x, y, z) => [-0.72 + x * 0.96 + z * 0.28, y, -0.72 - x * 0.28 + z * 0.96];
  for (let i = 0; i < 4; i++) k.beam(cart(-0.52, 0.42, -0.24 + i * 0.16), cart(0.52, 0.42, -0.24 + i * 0.16), 0.045, k.of([PLANK, PALE]), 4, 0.15);
  for (const s of [-1, 1]) { k.beam(cart(-0.54, 0.56, s * 0.34), cart(0.54, 0.56, s * 0.34), 0.05, PLANK, 4, 0.2); const [wx, wy, wz] = cart(0.05, 0.27, s * 0.42); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283, b = ((i + 1) / 10) * 6.283, c = (t) => [wx + Math.cos(t) * 0.26 * 0.96, wy + Math.sin(t) * 0.26, wz - Math.cos(t) * 0.26 * 0.28]; k.beam(c(a), c(b), 0.045, DARK, 4, 0.05); if (i % 2) k.beam([wx, wy, wz], c(a), 0.028, OAK, 4); } k.beam(cart(0.5, 0.42, s * 0.2), cart(1.12, 0.16, s * 0.13), 0.045, OAK, 4); }
  sack(k, -0.85, -0.7, 0.9, 0.44); sack(k, -0.55, -0.82, 0.85, 0.44); barrel(k, -1.02, -0.52, { y: 0.44, h: 0.34, r: 0.12 });
  for (const [x, z, h] of [[0.32, -1.15, 1.2], [1.28, -1.15, 1.2], [0.32, -0.15, 0.95], [1.28, -0.15, 0.95]]) k.beam([x, 0, z], [x, h, z], 0.055);
  for (let i = 0; i < 6; i++) k.beam([0.8, 1.24 - 0.045 * i - 0.035 * Math.sin((i / 6) * Math.PI), -1.24 + i * 0.2], [0.8, 1.24 - 0.045 * (i + 1) - 0.035 * Math.sin(((i + 1) / 6) * Math.PI), -1.24 + (i + 1) * 0.2], 1.16, '#c9b487', 4, 0.02, STUFF.cloth);
  crate(k, 0.58, 0, -0.85, 0.42, 0.26, 0.36, FRUIT[0], 0.1); crate(k, 1.05, 0, -0.9, 0.4, 0.26, 0.36, FRUIT[1], -0.12); crate(k, 0.8, 0.27, -0.88, 0.38, 0.22, 0.32, FRUIT[4], 0.25); barrel(k, 0.58, -0.42); barrel(k, 0.94, -0.38, { h: 0.36 }); sack(k, 1.2, -0.45, 0.9);
  return k.pieces;
}

// Poles around a building that is not finished, for a site of three by three squares.
export function scaffold() {
  const k = workshop(35), e = 1.4;
  for (const [x, z] of [[-e, -e], [e, -e], [-e, e], [e, e], [0, -e], [0, e], [-e, 0], [e, 0]]) k.pole([x, 0, z], [x, 1.7, z], 0.035, PALE, 0, 6);
  for (const y of [0.85, 1.55]) for (const s of [-1, 1]) { k.pole([-e - 0.12, y, s * e], [e + 0.12, y, s * e], 0.028, PLANK, 0, 6); k.pole([s * e, y, -e - 0.12], [s * e, y, e + 0.12], 0.028, PLANK, 0, 6); }
  k.box(e * 2, 0.035, 0.32, 0, 0.88, -e + 0.1, PALE, STUFF.timber, 0); k.beam([-e - 0.1, 0, e - 0.4], [-e + 0.2, 0.9, -e + 0.3], 0.04, PALE, 0); k.beam([e, 0.05, e], [0, 1.5, e], 0.025, PLANK, 0);
  for (let i = 0; i < 5; i++) k.box(0.9, 0.05, 0.16, 0.6, 0.04 + i * 0.05, e + 0.22 + (i % 2) * 0.03, k.of([PALE, CUT]), STUFF.timber, 0); for (let i = 0; i < 5; i++) k.box(0.22, 0.13, 0.17, -0.7 + (i % 3) * 0.24, 0.07 + Math.floor(i / 3) * 0.13, e + 0.22, STONE, STUFF.stone, 0);
  return k.pieces;
}

// An arched bridge from bank to bank along Z, as long as asked, and how high its deck is at each place.
export const ARCH = { rises: 0.62, wide: 1.55, over: 0.75 };
export const deckOf = (t) => ARCH.rises * Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 0.8;
export function bridge(long) {
  const k = workshop(37), half = long / 2 + ARCH.over, W = ARCH.wide, deck = (z) => deckOf((z + half) / (half * 2)), n = 18;
  // The side walls, with an opening for the water.
  for (const s of [-1, 1]) {
    const shape = new THREE.Shape(), open = long / 2 - 0.12;
    shape.moveTo(-half, -1.3);
    for (let i = 0; i <= n; i++) { const z = -half + (i / n) * half * 2; shape.lineTo(z, deck(z) + 0.02); }
    shape.lineTo(half, -1.3); shape.lineTo(open, -1.3);
    for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; shape.lineTo(Math.cos(a) * open, -0.62 + Math.sin(a) * (deck(0) + 0.38)); }
    shape.lineTo(-open, -1.3);
    k.add(new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: false }).translate(0, 0, -0.08).rotateY(-Math.PI / 2).translate(s * (W / 2 - 0.08), 0, 0), '#a19e95', STUFF.stone, 2);
    // Wedge stones around the arch.
    for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI; k.box(0.1, 0.26, 0.17, s * (W / 2 + 0.01), -0.62 + Math.sin(a) * (deck(0) + 0.48), Math.cos(a) * (open + 0.1), k.of(['#b1aea4', '#8f8d86', '#a5a298']), STUFF.stone, 2, [Math.atan2(Math.cos(a) * open, Math.sin(a) * (deck(0) + 0.4)), 0, 0]); }
    for (let i = 0; i < n; i++) { const a = -half + (i / n) * half * 2, b = -half + ((i + 1) / n) * half * 2; k.beam([s * (W / 2 - 0.07), deck(a) + 0.2, a], [s * (W / 2 - 0.07), deck(b) + 0.2, b], 0.19, k.of(['#a9a69c', '#96948c', '#b1aea4']), 3, 0.36, STUFF.stone); k.beam([s * (W / 2 - 0.07), deck(a) + 0.41, a], [s * (W / 2 - 0.07), deck(b) + 0.41, b], 0.26, k.of(['#b9b5aa', '#aaa69b']), 4, 0.08, STUFF.stone); }
    for (const e of [-1, 1]) { k.box(0.32, 0.78, 0.32, s * (W / 2 - 0.07), 0.24, e * (half - 0.05), '#a5a298', STUFF.stone, 3); k.box(0.38, 0.08, 0.38, s * (W / 2 - 0.07), 0.66, e * (half - 0.05), '#b9b5aa', STUFF.stone, 4); }
  }
  // Paving, and the vault below it.
  for (let i = 0; i < n; i++) { const a = -half + (i / n) * half * 2, b = -half + ((i + 1) / n) * half * 2; for (let j = 0; j < 4; j++) { const x = (j - 1.5) * (W - 0.3) / 4; k.beam([x, deck(a) + 0.0, a], [x, deck(b) + 0.0, b], (W - 0.3) / 4 * 0.97, k.of(['#9c988c', '#aba79a', '#8f8b80', '#a39e90']), 3, 0.09, STUFF.stone); } k.beam([0, deck(a) - 0.12, a], [0, deck(b) - 0.12, b], W - 0.2, '#6f6c65', 2, 0.14, STUFF.stone); }
  return k.pieces;
}

export const MODELS = {
  cottage: () => cottage(1, false), cottage2: () => cottage(2, true), well, market, lumber, forester, quarry, hunter, fisher, garden, wheat, windmill, watermill, sheep, church, hearth,
};
// Where smoke comes out of a building, or null.
export const CHIMNEYS = { cottage: [-0.99, 3.05, 0.02], cottage2: [-0.99, 3.05, -0.32], forester: [-0.87, 2.25, -0.4], hunter: [-0.9, 2.8, -0.67], watermill: [-0.87, 3.4, -0.5] };
export const HIGH = { cottage: 2.7, cottage2: 2.7, well: 1.9, market: 1.75, lumber: 2.2, forester: 2.1, quarry: 2.2, hunter: 2.5, fisher: 1.9, garden: 0.9, wheat: 0.8, windmill: 4.6, watermill: 3.1, sheep: 2.3, church: 5.4, hearth: 1.3, bridge: 1.2 };

// Joins pieces into one shape for the shader.
export function joinUp(pieces) {
  const lists = pieces.map(({ shape, ...more }) => { const flat = shape.index ? shape.toNonIndexed() : shape; if (!flat.getAttribute('normal')) flat.computeVertexNormals(); return { flat, ...more, count: flat.getAttribute('position').count }; });
  const all = lists.reduce((sum, { count }) => sum + count, 0), at = new Float32Array(all * 3), normal = new Float32Array(all * 3), color = new Float32Array(all * 3), made = new Float32Array(all * 2), along = new Float32Array(all * 3), paint = new THREE.Color();
  let n = 0;
  for (const { flat, colour, stuff, stage, along: way, tone, count } of lists) {
    at.set(flat.getAttribute('position').array, n * 3);
    normal.set(flat.getAttribute('normal').array, n * 3);
    paint.set(colour).multiplyScalar(tone);
    wayBy.copy(way).normalize();
    for (let i = n; i < n + count; i++) { paint.toArray(color, i * 3); wayBy.toArray(along, i * 3); made[i * 2] = stuff; made[i * 2 + 1] = stage; }
    n += count;
  }
  const joined = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', at, 3], ['normal', normal, 3], ['color', color, 3], ['made', made, 2], ['along', along, 3]]) joined.setAttribute(name, new THREE.BufferAttribute(list, size));
  joined.computeBoundingSphere();
  return joined;
}
