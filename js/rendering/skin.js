import * as THREE from 'three';
import { refine } from './close-up.js';
import { merge } from './models.js';

// Turns the pieces of a model into one skin. Where a leg, a neck or a cheek meets the body, both
// are bent to the same smooth surface, and share their colours and their bones there, so that
// nothing looks stuck on and nothing opens when it moves.

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

// How finely an animal is made: the size of its faces, how many there are around a limb, and
// whether the places where parts meet are bent.
export const FINE = [
  { step: 0.17, sides: [4, 7], bent: 0, least: 0.035 },
  { step: 0.056, sides: [6, 12], bent: 2, least: 0 },
  { step: 0.025, sides: [10, 32], bent: 4, least: 0 },
];
// How much of the coat fits in one picture of it: around the body, and along it.
const TILE = [0.17, 0.2];

// ---- Bones ----

// Who moves a point of a node: the node itself, or the joints further along it.
function sharesAt(node, at, give) {
  let owner = node, left = 1;
  for (const joint of node.userData.joints ?? []) {
    const t = (joint.along(at) / joint.soft + 1) / 2;
    if (joint.branch) {
      const beyond = smooth(t);
      if (beyond) give(joint.node, left * beyond);
      left *= 1 - beyond;
      continue;
    }
    // A sharp bend has a bone halfway, which keeps it from closing like a hose.
    const beyond = joint.half ? smooth(2 * t - 1) : smooth(t);
    if (joint.half) {
      const reached = smooth(2 * t);
      if (reached > beyond) give(joint.half, left * (reached - beyond));
      give(owner, left * (1 - reached));
    } else give(owner, left * (1 - beyond));
    left *= beyond;
    owner = joint.node;
    if (!left) return;
  }
  give(owner, left);
}

// Everything about a model that all its skins share. Called once, before it is first posed.
export function rigOf(model) {
  const { root } = model;
  model.bind?.();
  root.updateMatrixWorld(true);
  const holders = [], eyes = [];
  root.traverse((node) => { if (node.userData.geometry) holders.push(node); });
  for (const holder of holders) {
    const pieces = holder.userData.geometry.userData.pieces.filter((piece) => piece.eye);
    if (!pieces.length) continue;
    // Eyes hang on a bone of their own, which draws them back under the lids.
    const at = middleOf(pieces[0].geometry);
    let bone = holder, most = 0;
    sharesAt(holder, at, (node, share) => { if (share > most) { most = share; bone = node; } });
    const lids = new THREE.Object3D();
    lids.position.copy(bone.worldToLocal(holder.localToWorld(new THREE.Vector3(0, at.y, at.z))));
    bone.add(lids);
    holder.userData.lids = lids;
    eyes.push(lids);
  }
  root.updateMatrixWorld(true);
  const bones = [];
  root.traverse((node) => { if (node !== root) bones.push(node); });
  const home = root.matrixWorld.clone().invert();
  return {
    model, holders, eyes, bones,
    // From the standing body to each bone.
    binds: bones.map((bone) => home.clone().multiply(bone.matrixWorld).invert()),
    places: new Map(holders.map((holder) => [holder, home.clone().multiply(holder.matrixWorld)])),
    backs: new Map(holders.map((holder) => [holder, holder.matrixWorld.clone().invert().multiply(root.matrixWorld).elements])),
    numbers: new Map(bones.map((bone, i) => [bone, i])),
    // The bones of one that stands still, as createPoses keeps them.
    standing() {
      model.pose({ walk: 0, trot: 0, run: 0, fly: 0, rest: 0, sleep: 0, down: 0, eat: 0, stalk: 0, gait: 0, antlered: 1, time: 0 });
      root.updateMatrixWorld(true);
      return Float32Array.from(this.bones.flatMap((bone, i) => { const e = whole.multiplyMatrices(bone.matrixWorld, this.binds[i]).elements; return [0, 1, 2].flatMap((k) => [e[k], e[k + 4], e[k + 8], e[k + 12]]); }));
    },
  };
}
function middleOf(geometry) {
  geometry.computeBoundingBox();
  return geometry.boundingBox.getCenter(new THREE.Vector3());
}

// ---- Shapes ----

const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;
// More rings between the rings, on a curve through them.
function curved(rings, times) {
  const out = [];
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < times; k++) {
    const t = k / times, at = (n) => rings[clamp(i + n, 0, rings.length - 1)];
    out.push(rings[i].map((_, j) => {
      const a = at(-1)[j], b = at(0)[j], c = at(1)[j], d = at(2)[j];
      const value = 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
      return j > 1 ? Math.max(0.002, value) : value;
    }));
  }
  return [...out, rings.at(-1)];
}
// Only as many of them as the size of the faces asks for.
function spaced(rings, step) {
  const all = curved(rings, Math.max(2, Math.ceil(24 / rings.length))), out = [all[0]];
  let run = 0;
  for (let i = 1; i < all.length; i++) {
    const [y, z, w, h] = all[i], [y0, z0, w0, h0] = all[i - 1];
    run += Math.hypot(y - y0, z - z0, Math.max(Math.abs(w - w0), Math.abs(h - h0)));
    if (run >= step || i === all.length - 1) { out.push(all[i]); run = 0; }
  }
  return out;
}
const ringsOfBall = ([x, y, z]) => Array.from({ length: 11 }, (_, i) => {
  const a = (i / 10) * Math.PI, wide = Math.max(0.03, Math.sin(a));
  return [0, -Math.cos(a) * z, x * wide, y * wide];
});

// Corners, coat and faces of a tube around the rings.
function tube(rings, { step, sides: [few, many] }) {
  const around = rings.map(([, , w, h]) => Math.PI * (w + h));
  const sides = Math.round(clamp(Math.max(...around) / (step * 1.05), few, many));
  const strands = Math.max(1, Math.round(mean(around) / TILE[0]));
  const at = [], coat = [], faces = [];
  let along = 0;
  rings.forEach(([y, z, w, h], i) => {
    const [y0, z0] = rings[Math.max(0, i - 1)], [y1, z1] = rings[Math.min(rings.length - 1, i + 1)];
    const length = Math.hypot(y1 - y0, z1 - z0) || 1, ty = (y1 - y0) / length, tz = (z1 - z0) / length;
    if (i) along += Math.hypot(y - y0, z - z0, w - rings[i - 1][2], h - rings[i - 1][3]);
    for (let k = 0; k <= sides; k++) {
      const turn = (k / sides) * Math.PI * 2 - Math.PI / 2, up = Math.sin(turn) * h;
      at.push(Math.cos(turn) * w, y + up * tz, z - up * ty);
      coat.push((k / sides) * strands, along / TILE[1]);
    }
  });
  const row = sides + 1;
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sides; k++) {
    const p = i * row + k, q = p + row;
    faces.push(p, p + 1, q + 1, p, q + 1, q);
  }
  for (const [i, y, z] of [[0, ...rings[0]], [rings.length - 1, ...rings.at(-1)]]) {
    const middle = at.length / 3;
    at.push(0, y, z);
    coat.push(strands / 2, coat[i * row * 2 + 1]);
    for (let k = 0; k < sides; k++) faces.push(middle, i * row + k + (i ? 0 : 1), i * row + k + (i ? 1 : 0));
  }
  return { at, coat, faces };
}

// How far a point is from the surface of a tube or a ball. Below 0 inside.
function tubeField(rings) {
  const line = rings.length < 12 ? curved(rings, 2) : rings, n = line.length - 1, s = new Float64Array(n * 9);
  for (let i = 0; i < n; i++) {
    const [y, z, w, h] = line[i], [y1, z1, w1, h1] = line[i + 1], length = Math.hypot(y1 - y, z1 - z) || 1e-6;
    s.set([y, z, (y1 - y) / length, (z1 - z) / length, length, w, w1 - w, h, h1 - h], i * 9);
  }
  return (x, y, z) => {
    let nearest = 9;
    for (let i = 0; i < s.length; i += 9) {
      const py = y - s[i], pz = z - s[i + 1], run = py * s[i + 2] + pz * s[i + 3], length = s[i + 4];
      const t = run < 0 ? 0 : run > length ? 1 : run / length, over = run - t * length;
      const off = pz * s[i + 2] - py * s[i + 3], a = s[i + 5] + s[i + 6] * t, b = s[i + 7] + s[i + 8] * t;
      const ka = x / a, kb = off / b, k0 = Math.sqrt(ka * ka + kb * kb);
      let d = k0 < 1e-6 ? -Math.min(a, b) : (k0 * (k0 - 1)) / Math.sqrt((ka / a) ** 2 + (kb / b) ** 2);
      if (over) d = d > 0 ? Math.sqrt(d * d + over * over) : Math.abs(over);
      if (d < nearest) nearest = d;
    }
    return nearest;
  };
}
const ballField = ([a, b, c]) => (x, y, z) => {
  const k0 = Math.hypot(x / a, y / b, z / c);
  return k0 < 1e-6 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / Math.hypot(x / a / a, y / b / b, z / c / c);
};

// ---- Colours ----

const inks = new Map(), ink = new THREE.Color();
function rgb(hex) {
  let known = inks.get(hex);
  if (!known) inks.set(hex, (known = ink.set(hex).toArray()));
  return known;
}
const dark = (paint) => typeof paint === 'string' && rgb(paint).reduce((sum, v) => sum + v, 0) < 0.12;

// The colour of a piece at a place. Shades of fur run into each other; markings have an edge.
const spot = new THREE.Vector3(), turned = new THREE.Vector3();
const BLUR = [[0, 0, 0], [1, 0.4, -0.3], [-0.5, 0.8, 0.6], [-0.4, -0.7, 0.8], [0.2, -0.5, -1]];
const EDGE = [[0.4, 0.3, 0.4], [-0.4, 0.3, -0.4], [0.2, -0.4, 0.4], [-0.2, -0.4, -0.4]];
function paintAt(paint, x, y, z, nx, ny, nz, soft, step, out) {
  if (typeof paint !== 'function') { const c = rgb(paint); out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; return; }
  const base = paint.base ?? paint, many = soft ? BLUR.length : 1;
  out[0] = out[1] = out[2] = 0;
  for (let i = 0; i < many; i++) {
    const [a, b, c] = BLUR[i];
    const hue = rgb(base(spot.set(x + a * 0.012, y + b * 0.012, z + c * 0.012), turned.set(nx + a * 0.24, ny + b * 0.24, nz + c * 0.24).normalize()));
    for (let k = 0; k < 3; k++) out[k] += hue[k] / many;
  }
  if (!paint.marks) return;
  let much = 0;
  for (const [a, b, c] of EDGE) if (paint.marks(spot.set(x + a * step, y + b * step, z + c * step), turned.set(nx, ny, nz))) much += 0.25;
  if (much) { const hue = rgb(paint.ink); for (let k = 0; k < 3; k++) out[k] += (hue[k] - out[k]) * much; }
}

// ---- The skin ----

const isOver = (a, b) => { for (let node = b; node; node = node.parent) if (node === a) return true; return false; };
const inverse = new THREE.Matrix4(), whole = new THREE.Matrix4(), v = new THREE.Vector3(), n = new THREE.Vector3();
const move = (e, x, y, z, out) => {
  out[0] = e[0] * x + e[4] * y + e[8] * z + e[12];
  out[1] = e[1] * x + e[5] * y + e[9] * z + e[13];
  out[2] = e[2] * x + e[6] * y + e[10] * z + e[14];
};

// The pieces of a rig, sorted into those that melt together, thin sheets such as wings, and hard
// ones such as horns, hooves and eyes.
function sorted(rig) {
  if (rig.pieces) return rig.pieces;
  const pieces = [];
  for (const holder of rig.holders) for (const piece of holder.userData.geometry.userData.pieces) {
    const { shape, paint } = piece, place = rig.places.get(holder), made = { ...piece, holder, place, back: rig.backs.get(holder), kind: 'hard', shift: [0, 0, 0] };
    pieces.push(made);
    if (!shape || piece.eye || piece.hard) continue;
    const { rings, radii } = shape;
    if (radii && (Math.max(...radii) < 0.027 || (dark(paint) && Math.max(...radii) < 0.05))) continue;
    made.rings = rings ?? ringsOfBall(radii);
    const widths = made.rings.map(([, , w, h]) => Math.min(w, h)).sort((a, b) => a - b), middle = widths[Math.floor(widths.length * 0.6)];
    made.toRoot = whole.multiplyMatrices(place, shape.turn).clone().elements;
    if (piece.sheet || middle < 0.017) { made.kind = 'sheet'; continue; }
    made.kind = 'soft';
    made.toPart = inverse.copy(whole).invert().clone().elements;
    made.field = rings ? tubeField(rings) : ballField(radii);
    made.k = clamp(middle * (piece.melt ?? 0.75), 0.012, 0.1);
    // A box and a ball around it, to pass over what is too far away.
    const box = new THREE.Box3();
    for (const [y, z, w, h] of made.rings) { const r = Math.max(w, h); box.expandByPoint(v.set(-w, y - r, z - r)); box.expandByPoint(v.set(w, y + r, z + r)); }
    made.low = box.min.toArray(); made.high = box.max.toArray();
    made.middle = box.getCenter(v).applyMatrix4(whole).toArray();
    made.reach = box.getSize(v).length() / 2;
  }
  const soft = pieces.filter((piece) => piece.kind === 'soft').sort((a, b) => b.k - a.k);
  soft.forEach((piece, i) => { piece.order = i; });
  for (const piece of soft) {
    const kin = piece.holder.userData.kin ?? [];
    piece.near = soft.filter((other) => isOver(piece.holder, other.holder) || isOver(other.holder, piece.holder) || kin.includes(other.holder));
  }
  for (const piece of pieces) if (piece.kind === 'hard') settle(piece, pieces, soft);
  return (rig.pieces = { all: pieces, soft, balls: pieces.filter((piece) => piece.eye === 'ball') });
}
// The surface of the head or body that a hard piece sits on: how far it is, and which way it faces.
function ground(list, x, y, z) {
  const d = meltedAt(list, x, y, z, null, 0), e = 0.006;
  const gx = meltedAt(list, x + e, y, z, null, 0) - d, gy = meltedAt(list, x, y + e, z, null, 0) - d, gz = meltedAt(list, x, y, z + e, null, 0) - d, size = Math.hypot(gx, gy, gz) || 1;
  return [d, gx / size, gy / size, gz / size];
}
// Eyes sit in the head, not on it, and nostrils lie in the nose.
function settle(piece, pieces, soft) {
  const { shape, paint } = piece;
  if (!shape?.radii || piece.eye === 'pupil' || piece.hard) return;
  const r = Math.max(...shape.radii), e = piece.toMiddle = whole.multiplyMatrices(piece.place, shape.turn).elements.slice(12, 15);
  if (!piece.eye && !(dark(paint) && r < 0.016)) return;
  const list = soft.filter((other) => other.holder === piece.holder);
  if (!list.length) return;
  const [far, nx, ny, nz] = ground(list, ...e);
  if (Math.abs(far) > r * 4) return;
  const by = (piece.eye ? -0.42 : -0.55) * r - far;
  piece.shift = [nx * by, ny * by, nz * by];
  if (!piece.eye) return;
  piece.facing = [nx, ny, nz];
  piece.at = e.map((value, k) => value + piece.shift[k]);
  // The pupil looks outwards and a little ahead.
  const pupil = pieces[pieces.indexOf(piece) + 1];
  if (pupil?.eye !== 'pupil') return;
  const own = Math.max(...pupil.shape.radii), to = [nx, ny, nz + 0.35], long = Math.hypot(...to), was = whole.multiplyMatrices(pupil.place, pupil.shape.turn).elements;
  pupil.shift = to.map((value, k) => piece.at[k] + (value / long) * (r * 1.03 - own * 0.86) - was[12 + k]);
}

const spotIn = [0, 0, 0];
function distanceTo(piece, x, y, z, limit) {
  const { middle, reach, low, high } = piece, mx = x - middle[0], my = y - middle[1], mz = z - middle[2];
  if (mx * mx + my * my + mz * mz > (reach + limit) ** 2) return 9;
  move(piece.toPart, x, y, z, spotIn);
  const a = spotIn[0], b = spotIn[1], c = spotIn[2];
  const dx = Math.max(low[0] - a, a - high[0], 0), dy = Math.max(low[1] - b, b - high[1], 0), dz = Math.max(low[2] - c, c - high[2], 0);
  if (dx * dx + dy * dy + dz * dz > limit * limit) return 9;
  return piece.field(a, b, c);
}

// Several shapes as one smooth surface. parts says how much each of them has to say there.
const parts = new Float64Array(96);
function meltedAt(list, x, y, z, own, off) {
  let d = 9;
  for (let i = 0; i < list.length; i++) {
    const piece = list[i], here = distanceTo(piece, x, y, z, 0.12) - (piece === own ? off : 0), { k } = piece;
    parts[i] = 0;
    if (here >= d + k) continue;
    if (here <= d - k) { d = here; parts.fill(0, 0, i); parts[i] = 1; continue; }
    const share = 0.5 + (0.5 * (d - here)) / k;
    d = d * (1 - share) + here * share - k * share * (1 - share);
    for (let j = 0; j < i; j++) parts[j] *= 1 - share;
    parts[i] = share;
  }
  return d;
}

// detail: 0 for far away, 1 for nearby, 2 for right in front of someone. Stops now and then, so that it
// can be made a little at a time while the game goes on.
export function* sew(rig, detail) {
  const grade = FINE[detail], { all, soft, balls } = sorted(rig);
  const out = { position: [], normal: [], color: [], hair: [], bones: [], shares: [], index: [] };
  const held = new Map(), at3 = new THREE.Vector3(), hue = [0, 0, 0], local = [0, 0, 0];
  const holds = (holder, x, y, z, by) => {
    move(rig.backs.get(holder), x, y, z, local);
    sharesAt(holder, at3.fromArray(local), (bone, share) => { if (share > 0.001) held.set(bone, (held.get(bone) ?? 0) + share * by); });
  };
  const write = (x, y, z, nx, ny, nz, colour, hair) => {
    out.position.push(x, y, z);
    out.normal.push(nx, ny, nz);
    out.color.push(...colour);
    out.hair.push(...hair);
    const top = [...held].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, [, share]) => s + share, 0) || 1;
    for (let i = 0; i < 4; i++) {
      out.bones.push(top[i] ? rig.numbers.get(top[i][0]) : 0);
      out.shares.push(top[i] ? top[i][1] / sum : 0);
    }
  };
  const lengthOf = (piece, x, y, z) => {
    const fur = piece.fur ?? piece.holder.userData.fur ?? 1;
    if (typeof fur !== 'function') return fur;
    move(piece.back, x, y, z, local);
    return fur(at3.fromArray(local));
  };
  const colourOf = (piece, x, y, z, nx, ny, nz, isSoft) => {
    const e = piece.back;
    move(e, x, y, z, local);
    paintAt(piece.paint, local[0], local[1], local[2], e[0] * nx + e[4] * ny + e[8] * nz, e[1] * nx + e[5] * ny + e[9] * nz, e[2] * nx + e[6] * ny + e[10] * nz, isSoft && detail > 0, grade.step * 0.5, hue);
    return hue;
  };
  // Dark where little of the sky is seen: under the belly, and between the legs.
  const openness = (x, y, z, nx, ny, nz) => {
    if (detail < 2) return 0.86 + 0.14 * ny;
    let open = 1;
    for (const far of [0.045, 0.13]) {
      let d = 9;
      for (const piece of soft) d = Math.min(d, distanceTo(piece, x + nx * far, y + ny * far, z + nz * far, far));
      open -= clamp((far - d) / far, 0, 1) * 0.24;
    }
    return open * (0.9 + 0.1 * ny);
  };

  const p = [0, 0, 0];
  for (const piece of all) {
    if (piece.kind === 'hard') { hard(piece); yield; continue; }
    if (grade.least && Math.max(...piece.rings.map(([, , w, h]) => Math.max(w, h))) < grade.least) continue;
    const marked = detail && (piece.fine || piece.paint?.marks), step = marked ? grade.step * 0.68 : grade.step, sides = marked ? [grade.sides[0], grade.sides[1] * 1.6] : grade.sides;
    const { at, coat, faces } = tube(spaced(piece.rings, step), { step, sides }), count = at.length / 3, first = out.position.length / 3;
    const deep = new Uint8Array(count);
    if (piece.kind === 'sheet') {
      const sheet = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
      sheet.setIndex(faces);
      sheet.applyMatrix4(new THREE.Matrix4().fromArray(piece.toRoot));
      sheet.computeVertexNormals();
      const { position, normal } = sheet.attributes;
      for (let i = 0; i < count; i++) {
        v.fromBufferAttribute(position, i); n.fromBufferAttribute(normal, i);
        held.clear();
        holds(piece.holder, v.x, v.y, v.z, 1);
        const [r, g, b] = colourOf(piece, v.x, v.y, v.z, n.x, n.y, n.z, true);
        write(v.x, v.y, v.z, n.x, n.y, n.z, [r, g, b], [coat[i * 2], coat[i * 2 + 1], 0, lengthOf(piece, v.x, v.y, v.z) * 0.5]);
      }
    } else for (let i = 0; i < count; i++) {
      if (i % 24 === 23) yield;
      move(piece.toRoot, at[i * 3], at[i * 3 + 1], at[i * 3 + 2], p);
      let [x, y, z] = p;
      const off = distanceTo(piece, x, y, z, 0.12);
      const list = piece.near.filter((other) => {
        const d = other === piece ? 0 : distanceTo(other, x, y, z, 0.12);
        // Inside another part, where nobody can see it.
        if (d < -Math.min(piece.k, other.k) - 0.008) deep[i] = 1;
        return d < 0.11;
      });
      if (list.length > 1 && !deep[i]) for (let round = 0; round < grade.bent; round++) {
        const d = meltedAt(list, x, y, z, piece, off), e = 0.006;
        if (Math.abs(d) < 0.0004) break;
        let gx = meltedAt(list, x + e, y, z, piece, off) - d, gy = meltedAt(list, x, y + e, z, piece, off) - d, gz = meltedAt(list, x, y, z + e, piece, off) - d;
        const size = Math.hypot(gx, gy, gz) || 1;
        x -= (gx / size) * d * 0.9; y -= (gy / size) * d * 0.9; z -= (gz / size) * d * 0.9;
      }
      // Which way the surface faces, a little smoothed.
      const e = 0.011;
      const a = meltedAt(list, x + e, y - e, z - e, piece, off), b = meltedAt(list, x - e, y - e, z + e, piece, off), c = meltedAt(list, x - e, y + e, z - e, piece, off), d = meltedAt(list, x + e, y + e, z + e, piece, off);
      let nx = a - b - c + d, ny = -a - b + c + d, nz = -a + b - c + d;
      const size = Math.hypot(nx, ny, nz) || 1;
      nx /= size; ny /= size; nz /= size;
      meltedAt(list, x, y, z, piece, off);
      const shares = list.map((_, j) => parts[j]), mine = shares[list.indexOf(piece)] ?? 1;
      held.clear();
      const colour = [0, 0, 0];
      let long = 0;
      list.forEach((other, j) => {
        const share = shares[j];
        if (share < 0.004) return;
        holds(other.holder, x, y, z, share);
        let [fx, fy, fz] = [nx, ny, nz];
        if (share < 0.98 && typeof other.paint === 'function') {
          const e2 = 0.008, d0 = distanceTo(other, x, y, z, 0.3);
          fx = distanceTo(other, x + e2, y, z, 0.3) - d0; fy = distanceTo(other, x, y + e2, z, 0.3) - d0; fz = distanceTo(other, x, y, z + e2, 0.3) - d0;
          const l = Math.hypot(fx, fy, fz) || 1;
          fx /= l; fy /= l; fz /= l;
        }
        const c3 = colourOf(other, x, y, z, fx, fy, fz, true);
        for (let k = 0; k < 3; k++) colour[k] += c3[k] * share;
        long += lengthOf(other, x, y, z) * share;
      });
      if (!held.size) holds(piece.holder, x, y, z, 1);
      let open = openness(x, y, z, nx, ny, nz);
      // A dark rim around the eyes.
      if (detail) for (const { at: eye, shape: { radii: [r] } } of balls) if (eye) open *= 0.3 + 0.7 * smooth((Math.hypot(x - eye[0], y - eye[1], z - eye[2]) / r - 1.05) / 1.1);
      // Of two skins in one place, the one with less to say lies a little lower.
      const sink = grade.bent ? 0.004 * smooth((0.56 - mine) / 0.2) : 0;
      write(x - nx * sink, y - ny * sink, z - nz * sink, nx, ny, nz, colour.map((value) => value * open), [coat[i * 2], coat[i * 2 + 1], 0, long]);
    }
    for (let i = 0; i < faces.length; i += 3) if (!(deep[faces[i]] && deep[faces[i + 1]] && deep[faces[i + 2]])) out.index.push(first + faces[i], first + faces[i + 1], first + faces[i + 2]);
  }

  function hard(piece) {
    if (!detail) { rough(piece); return; }
    if (piece.line) { if (detail) line(piece); return; }
    const flat = merge([[piece.geometry.clone(), piece.paint, 0, 0, 0]]);
    const { position, normal, color, shine } = refine(flat, detail - 1).attributes;
    const first = out.position.length / 3, e = piece.place.elements;
    const add = (x, y, z, nx, ny, nz, colour, gloss, bone) => {
      move(e, x, y, z, p);
      for (let k = 0; k < 3; k++) p[k] += piece.shift[k];
      held.clear();
      if (bone) held.set(bone, 1); else holds(piece.holder, p[0], p[1], p[2], 1);
      n.set(e[0] * nx + e[4] * ny + e[8] * nz, e[1] * nx + e[5] * ny + e[9] * nz, e[2] * nx + e[6] * ny + e[10] * nz).normalize();
      write(p[0], p[1], p[2], n.x, n.y, n.z, colour, [x * 5, y * 5, gloss, 0]);
    };
    for (let i = 0; i < position.count; i++) {
      out.index.push(first + i);
      add(position.getX(i), position.getY(i), position.getZ(i), normal.getX(i), normal.getY(i), normal.getZ(i), [color.getX(i), color.getY(i), color.getZ(i)], piece.eye ? 1 : shine.getX(i) * 0.55, piece.eye ? piece.holder.userData.lids : null);
    }
    if (piece.eye === 'ball' && detail) lid(piece, add);
  }
  // From far away only horns, hooves and tusks can be seen, and not well.
  function rough(piece) {
    if (piece.eye || piece.line) return;
    const { position } = piece.geometry.attributes, first = out.position.length / 3, e = piece.place.elements;
    piece.geometry.computeBoundingBox();
    if (piece.geometry.boundingBox.getSize(v).length() < 0.07) return;
    if (!piece.geometry.attributes.normal) piece.geometry.computeVertexNormals();
    const { normal } = piece.geometry.attributes, colour = typeof piece.paint === 'function' ? null : rgb(piece.paint);
    for (let i = 0; i < position.count; i++) {
      move(e, position.getX(i), position.getY(i), position.getZ(i), p);
      held.clear();
      holds(piece.holder, p[0], p[1], p[2], 1);
      n.fromBufferAttribute(normal, i);
      write(p[0], p[1], p[2], n.x, n.y, n.z, colour ?? colourOf(piece, p[0], p[1], p[2], n.x, n.y, n.z, false), [0, 0, 0, 0]);
      out.index.push(first + i);
    }
  }
  // A thin dark line on the skin, such as a mouth.
  function line(piece) {
    const list = soft.filter((other) => other.holder === piece.holder), e = piece.place.elements;
    const points = new THREE.CatmullRomCurve3(piece.line.map(([x, y, z]) => new THREE.Vector3(x, y, z))).getPoints(piece.line.length * 5).map(({ x, y, z }) => {
      move(e, x, y, z, p);
      const q = [...p];
      for (let round = 0; round < 3; round++) { const [far, nx, ny, nz] = ground(list, ...q); q[0] -= nx * far; q[1] -= ny * far; q[2] -= nz * far; }
      return new THREE.Vector3(...q);
    });
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length * 2, piece.wide ?? 0.0035, 5), { position, normal } = tube.attributes, first = out.position.length / 3;
    for (let i = 0; i < position.count; i++) {
      held.clear();
      holds(piece.holder, position.getX(i), position.getY(i), position.getZ(i), 1);
      write(position.getX(i), position.getY(i), position.getZ(i), normal.getX(i), normal.getY(i), normal.getZ(i), rgb(piece.paint), [0, 0, 0, 0]);
    }
    for (const i of tube.index.array) out.index.push(first + i);
  }
  // A lid over each eye, in a darker shade of the face around it.
  function lid(piece, add) {
    const middle = middleOf(piece.geometry), r = piece.shape.radii[0], s = Math.sign(middle.x) || 1, [fx, fy, fz] = piece.facing ?? [s, 0, 0];
    move(piece.place.elements, middle.x, middle.y, middle.z, p);
    let nearest = null, near = 9;
    for (const other of soft) { const d = distanceTo(other, p[0], p[1], p[2], 0.2); if (other.holder === piece.holder && d < near) { near = d; nearest = other; } }
    const [cr, cg, cb] = nearest ? colourOf(nearest, p[0], p[1], p[2], s, 0, 0, true) : [0.1, 0.08, 0.06];
    const shell = refine(merge([[new THREE.IcosahedronGeometry(r * 0.95, 1), '#ffffff', middle.x - fx * r * 0.06, middle.y + r * 0.38 - fy * r * 0.06, middle.z - fz * r * 0.06]]), detail - 1).attributes;
    const first = out.position.length / 3;
    for (let i = 0; i < shell.position.count; i++) {
      out.index.push(first + i);
      add(shell.position.getX(i), shell.position.getY(i), shell.position.getZ(i), shell.normal.getX(i), shell.normal.getY(i), shell.normal.getZ(i), [cr * 0.62, cg * 0.62, cb * 0.62], 0, null);
    }
  }

  const geometry = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['hair', 4], ['shares', 4]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(out[name], size));
  geometry.setAttribute('bones', new THREE.Uint8BufferAttribute(out.bones, 4));
  geometry.setIndex(out.index);
  return geometry;
}

// All of it at once.
export function skinOf(rig, detail) {
  const work = sew(rig, detail);
  for (;;) { const { done, value } = work.next(); if (done) return value; }
}

// ---- Many of them ----

// The poses of many animals of one kind, in a picture that the shader reads: a row for each
// animal, with three dots for each bone, and one more for its shade and age.
export function createPoses(rig, rows = 4) {
  const wide = rig.bones.length * 3 + 1, matrix = new THREE.Matrix4();
  const uniform = { value: null };
  let data, calm = null;
  function room(many) {
    const old = data;
    data = new Float32Array(wide * 4 * many);
    if (old) data.set(old);
    uniform.value?.dispose();
    uniform.value = new THREE.DataTexture(data, wide, many, THREE.RGBAFormat, THREE.FloatType);
    rows = many;
  }
  room(rows);
  function write(to, i) {
    const e = matrix.multiplyMatrices(rig.bones[i].matrixWorld, rig.binds[i]).elements;
    for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) data[to++] = e[k + j * 4];
  }
  return {
    uniform,
    // Takes over the pose that the model has now. shade: how light it is. grey: how old.
    keep(row, shade, grey) {
      if (row >= rows) room(Math.ceil((row + 1) * 1.6));
      const first = row * wide * 4;
      for (let i = 0; i < rig.bones.length; i++) write(first + i * 12, i);
      data[first + wide * 4 - 4] = shade; data[first + wide * 4 - 3] = grey;
    },
    // Just stands there, for those too far away to pose.
    still(row, shade, grey) {
      if (row >= rows) room(Math.ceil((row + 1) * 1.6));
      calm ??= rig.standing();
      data.set(calm, row * wide * 4);
      data[(row + 1) * wide * 4 - 4] = shade; data[(row + 1) * wide * 4 - 3] = grey;
    },
    send() { uniform.value.needsUpdate = true; },
    dispose() { uniform.value.dispose(); },
  };
}
