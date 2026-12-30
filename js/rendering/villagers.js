import * as THREE from 'three';
import { cellAt } from '../world/grid.js';
import { buildingAt, buildingById, homeOf } from '../world/site.js';
import { inWeather } from './wet.js';

// The people of a village. Every man and every woman is one shape, whose arms and legs are bent by the
// graphics card, so that a whole village is drawn at once. One unit is one square, as for the hiker.
const HIPS = 0.68, KNEE = 0.36, SHOULDER = 1.09, ELBOW = 0.86, SIDE = 0.185, STEP = 0.075;
// Which part of the body a piece moves with.
const TRUNK = 0, HEAD = 1, ARM = 2, FORE = 3, THIGH = 6, SHIN = 7;
// Whose colour it has: its own, or one that differs from person to person.
const OWN = 0, TOP = 1, LOW = 2, CAP = 3, SKIN = 4, HAIR = 5;
export const HOLDS = { none: 0, axe: 1, log: 2, basket: 3, sack: 4, hoe: 5, rod: 6, bow: 7, pick: 8, bucket: 9, crook: 10, hammer: 11, sprout: 12, fish: 13 };
const WOOD = '#8a6440', IRON = '#8f959a', BOOTS = '#4a3222', BELT = '#3f2b1c', CLOTH = '#efe6d2';

const UP = new THREE.Vector3(0, 1, 0), turnBy = new THREE.Quaternion();
const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1, fine = 2) => new THREE.IcosahedronGeometry(r, fine).scale(sx, sy, sz).translate(x, y, z);
// Around an upright line, from the bottom to the top, so that it is seen from outside.
const round = (points, more = 0, ...rest) => new THREE.LatheGeometry((points[0][1] > points.at(-1)[1] ? [...points].reverse() : points).map(([r, y]) => new THREE.Vector2(r + more, y)), ...rest);
const turned = (points, sides = 12, sx = 1, sz = 1) => round(points, 0, sides).scale(sx, 1, sz);
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
function stick(from, to, r, r2 = r, sides = 7) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), way = b.clone().sub(a), long = way.length();
  return new THREE.CylinderGeometry(r2, r, long, sides).applyQuaternion(turnBy.setFromUnitVectors(UP, way.normalize())).translate(...a.add(b).multiplyScalar(0.5).toArray());
}

function body(woman) {
  const parts = [], add = (shape, limb, dye = OWN, colour = '#ffffff', holds = 0) => parts.push({ shape, limb, dye, colour, holds });
  // The trunk: a shirt with a belt, a vest over it for men, an apron for women.
  if (woman) {
    add(turned([[0.001, 1.15], [0.075, 1.15], [0.135, 1.1], [0.15, 1.0], [0.125, 0.87], [0.115, 0.8], [0.14, 0.72], [0.18, 0.55], [0.225, 0.32], [0.25, 0.14], [0.235, 0.13], [0.001, 0.16]], 14, 1.06, 0.86), TRUNK, TOP);
    add(turned([[0.13, 0.86], [0.122, 0.82], [0.128, 0.77]], 14, 1.08, 0.9), TRUNK, OWN, BELT);
    // The apron lies on the front.
    add(round([[0.124, 0.8], [0.15, 0.7], [0.19, 0.53], [0.232, 0.3], [0.24, 0.24]], 0.012, 7, -0.75, 1.5).scale(1.06, 1, 0.88), TRUNK, OWN, CLOTH);
  } else {
    add(turned([[0.001, 1.16], [0.075, 1.16], [0.15, 1.12], [0.17, 1.02], [0.155, 0.86], [0.15, 0.76], [0.175, 0.62], [0.185, 0.54], [0.001, 0.56]], 14, 1.06, 0.76), TRUNK, OWN, CLOTH);
    add(round([[0.08, 1.16], [0.158, 1.12], [0.18, 1.02], [0.166, 0.86], [0.162, 0.76], [0.188, 0.62], [0.196, 0.56]], 0, 14, 0.38, Math.PI * 2 - 0.76).scale(1.07, 1, 0.79), TRUNK, TOP);
    add(turned([[0.172, 0.79], [0.176, 0.76], [0.172, 0.73]], 14, 1.08, 0.82), TRUNK, OWN, BELT); add(box(0.05, 0.05, 0.02, 0, 0.76, 0.146), TRUNK, OWN, '#b59a55');
  }
  add(stick([0, 1.12, 0], [0, 1.2, 0.006], 0.045), TRUNK, SKIN);
  // The head, with a face, hair, and a hat or a kerchief.
  add(ball(0.105, 0, 1.285, 0.008, 0.9, 1.08, 0.96), HEAD, SKIN); add(ball(0.02, 0, 1.275, 0.108, 0.85, 1.1, 1, 1), HEAD, SKIN);
  for (const s of [-1, 1]) { add(ball(0.0135, s * 0.037, 1.302, 0.094, 1, 1.15, 0.6, 1), HEAD, OWN, '#1c1512'); add(ball(0.022, s * 0.096, 1.282, 0.0, 0.5, 1.1, 0.8, 1), HEAD, SKIN); add(box(0.032, 0.007, 0.012, s * 0.037, 1.327, 0.096), HEAD, HAIR); }
  add(box(0.036, 0.008, 0.01, 0, 1.236, 0.1), HEAD, OWN, '#8f4b3e');
  if (woman) {
    add(ball(0.112, 0, 1.3, -0.014, 0.97, 1.06, 0.98), HEAD, HAIR); add(ball(0.085, 0, 1.2, -0.06, 1, 1.2, 0.6), HEAD, HAIR);
    add(new THREE.SphereGeometry(0.122, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.56).rotateX(-0.5).translate(0, 1.305, -0.018), HEAD, CAP); add(ball(0.05, 0, 1.22, -0.12, 1, 1.1, 0.7, 1), HEAD, CAP);
  } else {
    add(ball(0.11, 0, 1.302, -0.016, 0.98, 1.04, 0.98), HEAD, HAIR); add(ball(0.066, 0, 1.222, 0.055, 1, 0.75, 0.72), HEAD, HAIR);
    add(turned([[0.001, 1.475], [0.06, 1.468], [0.098, 1.42], [0.112, 1.36], [0.115, 1.345]], 14), HEAD, CAP); add(turned([[0.1, 1.362], [0.205, 1.335], [0.21, 1.342], [0.1, 1.378]], 16, 1, 1.08), HEAD, CAP); add(turned([[0.117, 1.35], [0.1155, 1.385]], 14), HEAD, OWN, BELT);
  }
  for (const [k, s] of [[0, -1], [2, 1]]) {
    // k: 0 for the arm and the leg on one side, 2 for the other. Sleeves end above the wrist.
    const x = s * SIDE;
    add(ball(0.063, x * 0.93, SHOULDER - 0.012, 0), ARM + k, woman ? TOP : OWN, woman ? '#ffffff' : CLOTH); add(stick([x, ELBOW, 0], [x * 0.97, SHOULDER, 0], 0.043, 0.056, 9), ARM + k, woman ? TOP : OWN, woman ? '#ffffff' : CLOTH);
    add(ball(0.044, x, ELBOW, 0, 1, 1, 1, 1), FORE + k, woman ? TOP : OWN, woman ? '#ffffff' : CLOTH); add(stick([x, 0.72, 0.0], [x, ELBOW, 0], 0.036, 0.043, 9), FORE + k, woman ? TOP : OWN, woman ? '#ffffff' : CLOTH);
    add(stick([x, 0.665, 0.0], [x, 0.73, 0], 0.026, 0.028), FORE + k, SKIN); add(ball(0.035, x, 0.645, 0.006, 0.75, 1.15, 1, 1), FORE + k, SKIN);
    const lx = s * STEP;
    add(stick([lx, KNEE, 0], [lx, HIPS, 0], 0.058, 0.08, 9), THIGH + k, LOW); add(ball(0.058, lx, KNEE, 0, 1, 1, 1, 1), SHIN + k, LOW);
    add(stick([lx, 0.2, -0.004], [lx, KNEE, 0], 0.05, 0.057, 9), SHIN + k, LOW); add(stick([lx, 0.05, -0.004], [lx, 0.23, -0.002], 0.05, 0.062, 9), SHIN + k, OWN, BOOTS); add(ball(0.056, lx, 0.036, 0.035, 0.9, 0.68, 1.65, 1), SHIN + k, OWN, BOOTS);
  }
  // What the right hand may hold. It hangs at the hand and swings with the arm.
  const R = SIDE, H = 0.645, hand = FORE + 2;
  add(stick([R, H, -0.16], [R, H, 0.42], 0.013), hand, OWN, WOOD, HOLDS.axe); add(box(0.022, 0.12, 0.075, R, H - 0.045, 0.39), hand, OWN, IRON, HOLDS.axe);
  add(stick([R, H, -0.16], [R, H, 0.44], 0.014), hand, OWN, WOOD, HOLDS.pick); add(stick([R, H - 0.17, 0.39], [R, H, 0.44], 0.008, 0.02), hand, OWN, IRON, HOLDS.pick); add(stick([R, H + 0.17, 0.39], [R, H, 0.44], 0.008, 0.02), hand, OWN, IRON, HOLDS.pick);
  add(stick([R, H, -0.1], [R, H, 0.24], 0.012), hand, OWN, WOOD, HOLDS.hammer); add(box(0.055, 0.12, 0.05, R, H, 0.24), hand, OWN, IRON, HOLDS.hammer);
  add(stick([R, H, -0.35], [R, H, 0.62], 0.012), hand, OWN, WOOD, HOLDS.hoe); add(box(0.13, 0.1, 0.012, R, H - 0.045, 0.62), hand, OWN, IRON, HOLDS.hoe);
  add(stick([R, H, -0.12], [R, H + 0.14, 1.35], 0.013, 0.004, 5), hand, OWN, WOOD, HOLDS.rod); add(stick([R, H + 0.14, 1.35], [R, H - 0.72, 1.42], 0.0025, 0.0025, 3), hand, OWN, '#e8e8e0', HOLDS.rod);
  for (let i = 0; i < 6; i++) { const a = -1.05 + i * 0.35, b = a + 0.35; add(stick([R, H + Math.sin(a) * 0.36, Math.cos(a) * 0.36 - 0.3], [R, H + Math.sin(b) * 0.36, Math.cos(b) * 0.36 - 0.3], 0.012, 0.012, 5), hand, OWN, WOOD, HOLDS.bow); } add(stick([R, H - 0.31, -0.12], [R, H + 0.31, -0.12], 0.003, 0.003, 3), hand, OWN, CLOTH, HOLDS.bow);
  add(stick([R + 0.03, 0.0, 0.05], [R + 0.03, 1.3, 0.05], 0.013), TRUNK, OWN, WOOD, HOLDS.crook); add(new THREE.TorusGeometry(0.07, 0.012, 5, 10, Math.PI * 1.25).rotateY(Math.PI / 2).translate(R + 0.03, 1.3, 0.12), TRUNK, OWN, WOOD, HOLDS.crook);
  add(turned([[0.001, H - 0.3], [0.07, H - 0.3], [0.09, H - 0.12], [0.08, H - 0.12], [0.062, H - 0.27]], 10).translate(R, 0, 0.01), hand, OWN, WOOD, HOLDS.bucket); add(new THREE.TorusGeometry(0.085, 0.006, 4, 10, Math.PI).translate(R, H - 0.12, 0.01), hand, OWN, IRON, HOLDS.bucket);
  // A trunk on the shoulder, a sack on the back, and a basket before the chest.
  add(stick([0.15, 1.23, -0.62], [0.17, 1.23, 0.62], 0.075, 0.07, 9), TRUNK, OWN, '#7a5638', HOLDS.log); for (const s of [-1, 1]) add(new THREE.CircleGeometry(0.066, 9).rotateY(s < 0 ? Math.PI : 0).translate(0.16 + s * 0.01, 1.23, s * 0.624), TRUNK, OWN, '#d8b27a', HOLDS.log);
  add(ball(0.17, 0.05, 1.02, -0.26, 0.95, 1.2, 0.85), TRUNK, OWN, '#c4ad80', HOLDS.sack); add(ball(0.05, 0.1, 1.24, -0.2, 1, 1, 1, 1), TRUNK, OWN, '#b59d70', HOLDS.sack);
  add(turned([[0.001, 0.8], [0.1, 0.8], [0.15, 0.95], [0.155, 0.96], [0.14, 0.94], [0.001, 0.9]], 12, 1.15, 0.9).translate(0, 0, 0.27), TRUNK, OWN, '#a87c48', HOLDS.basket); for (let i = 0; i < 7; i++) { const a = i * 0.9; add(ball(0.045, Math.sin(a) * 0.09 * (i ? 1 : 0), 0.945, 0.27 + Math.cos(a) * 0.07 * (i ? 1 : 0), 1, 1, 1, 1), TRUNK, OWN, ['#c9542f', '#8fae3a', '#e0a531'][i % 3], HOLDS.basket); }
  add(stick([R, H - 0.02, 0.05], [R, H + 0.22, 0.05], 0.008, 0.006, 5), hand, OWN, WOOD, HOLDS.sprout); add(ball(0.065, R, H + 0.25, 0.05, 1, 1.3, 1, 1), hand, OWN, '#5d9b3f', HOLDS.sprout);
  for (const d of [-0.03, 0.03]) add(ball(0.045, R + d, H - 0.13, 0.02, 0.45, 2.3, 0.9, 1), hand, OWN, '#9fb0b4', HOLDS.fish);
  return parts;
}

function join(parts) {
  const lists = parts.map(({ shape, ...more }) => ({ flat: shape.index ? shape.toNonIndexed() : shape, ...more })), all = lists.reduce((sum, { flat }) => sum + flat.getAttribute('position').count, 0);
  const at = new Float32Array(all * 3), normal = new Float32Array(all * 3), color = new Float32Array(all * 3), part = new Float32Array(all * 3), paint = new THREE.Color();
  let n = 0;
  for (const { flat, limb, dye, colour, holds } of lists) {
    const count = flat.getAttribute('position').count;
    at.set(flat.getAttribute('position').array, n * 3);
    normal.set(flat.getAttribute('normal').array, n * 3);
    paint.set(colour);
    for (let i = n; i < n + count; i++) { paint.toArray(color, i * 3); part.set([limb, dye, holds], i * 3); }
    n += count;
  }
  const made = new THREE.BufferGeometry();
  for (const [name, list] of [['position', at], ['normal', normal], ['color', color], ['part', part]]) made.setAttribute(name, new THREE.BufferAttribute(list, 3));
  return made;
}

const HEAD_CODE = `
  attribute vec3 part;
  attribute vec4 arms, legs, bearing, dyes;
  vec2 bent(vec2 v, float a) { float s = sin(a), c = cos(a); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }
  // Turns a point, or a direction, forward about a joint at a height.
  vec3 fold(vec3 p, float high, float a) { p.y -= high; p.yz = bent(p.yz, a); p.y += high; return p; }
  vec3 posed(vec3 p, float on) {
    float limb = part.x;
    if (limb > 5.5) {
      bool other = limb > 7.5;
      if (mod(limb, 2.0) > 0.5) p = fold(p, ${KNEE} * on, other ? legs.w : legs.z);
      return fold(p, ${HIPS} * on, -(other ? legs.y : legs.x));
    }
    if (limb > 1.5) {
      bool other = limb > 3.5;
      if (mod(limb, 2.0) > 0.5) p = fold(p, ${ELBOW} * on, -(other ? arms.w : arms.z));
      p = fold(p, ${SHOULDER} * on, -(other ? arms.y : arms.x));
    } else if (limb > 0.5) p = fold(p, 1.18 * on, bearing.w);
    return fold(p, ${HIPS} * on, bearing.x);
  }`;
const POSE = 'transformed = posed(transformed, 1.0);\ntransformed.y += bearing.y;\nif (part.z > 0.5 && abs(part.z - bearing.z) > 0.5) transformed = vec3(0.0, bearing.y + 0.7, 0.0);';
const PALETTE = {
  // Vests and dresses, trousers, hats and kerchiefs, skin, hair.
  tops: ['#9c3a2e', '#5d6f3a', '#7a4d2c', '#3f5d78', '#a8772e', '#6a3f52', '#4f6b5c', '#8a5a3a'], gowns: ['#3f6285', '#8c4038', '#5f7a4a', '#a7743a', '#6d4a6b', '#4a7a7d', '#b08a4a', '#7d5a48'],
  lows: ['#5a4632', '#6b5a40', '#46423c', '#7a6240', '#54503a'], caps: ['#6b4c2e', '#8f7440', '#4d3a28', '#7c6a4a', '#c9a55c'], scarves: ['#efe6d2', '#f2ede0', '#d9c9a4', '#c98f6b', '#e3dccb'],
  skins: ['#c98f68', '#b97d57', '#d7a27c', '#a56b48', '#dcae8c'], hairs: ['#3a2618', '#5b3a20', '#7d5530', '#241a14', '#a57840', '#8a8078'],
};
const LISTS = [PALETTE.tops, PALETTE.gowns, PALETTE.lows, PALETTE.caps, PALETTE.scarves, PALETTE.skins, PALETTE.hairs], SWATCHES = 8;
function swatches() {
  const made = new Uint8Array(SWATCHES * LISTS.length * 4), paint = new THREE.Color();
  LISTS.forEach((list, row) => { for (let i = 0; i < SWATCHES; i++) { paint.set(list[i % list.length]); made.set([paint.r * 255, paint.g * 255, paint.b * 255, 255].map(Math.round), (row * SWATCHES + i) * 4); } });
  const map = new THREE.DataTexture(made, SWATCHES, LISTS.length);
  map.needsUpdate = true;
  return map;
}

function garments(colours, woman) {
  const material = inWeather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 })), air = material.onBeforeCompile;
  const rows = [0, woman ? 1 : 0, 2, woman ? 4 : 3, 5, 6];
  material.onBeforeCompile = (shader) => {
    air(shader);
    shader.uniforms.swatches = { value: colours };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${HEAD_CODE}\nuniform sampler2D swatches;`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = posed(objectNormal, 0.0);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${POSE}`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        if (part.y > 0.5) {
          float row = part.y < 1.5 ? ${rows[1]}.0 : part.y < 2.5 ? ${rows[2]}.0 : part.y < 3.5 ? ${rows[3]}.0 : part.y < 4.5 ? ${rows[4]}.0 : ${rows[5]}.0;
          float which = part.y < 1.5 ? dyes.x : part.y < 2.5 ? dyes.y : part.y < 3.5 ? dyes.z : part.y < 4.5 ? floor(dyes.w) : floor(fract(dyes.w) * 8.0 + 0.5);
          vColor.rgb = texelFetch(swatches, ivec2(int(which + 0.5), int(row)), 0).rgb;
        }`);
  };
  material.customProgramCacheKey = () => `villagers-${woman}`;
  return material;
}
function shade() {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  material.onBeforeCompile = (shader) => { shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>${HEAD_CODE}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${POSE}`); };
  material.customProgramCacheKey = () => 'villagers-shade';
  return material;
}

const MOST = 80, EXTRA = ['arms', 'legs', 'bearing', 'dyes'];
const pose = { arms: [0, 0, 0, 0], legs: [0, 0, 0, 0], lean: 0, sinks: 0, nod: 0, holds: 0 };
const LOADS = { wood: HOLDS.log, stone: HOLDS.sack, wheat: HOLDS.sack, bread: HOLDS.basket, vegetables: HOLDS.basket, fish: HOLDS.fish, meat: HOLDS.sack, cheese: HOLDS.basket, wool: HOLDS.sack };

// What someone at work looks at, as a place in squares, or null.
const AROUND = [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const SEEN = { chop: (cell) => cell.tree, plant: (cell) => cell.tree, mine: (cell) => cell.type === 'rock', fish: (cell) => cell.type === 'water' };
function gazeOf(world, one) {
  const suits = SEEN[one.state], found = suits && AROUND.find(([dx, dy]) => { const cell = cellAt(world, one.x + dx, one.y + dy); return cell && suits(cell); });
  if (found) return { x: one.x + found[0] + 0.5, y: one.y + found[1] + 0.5 };
  if (['idle', 'talk', 'eat', 'play'].includes(one.state)) { const fire = homeOf(world.village); return fire && Math.hypot(fire.x + 1.5 - one.x, fire.y + 1.5 - one.y) < 6 ? { x: fire.x + 1.5, y: fire.y + 1.5 } : null; }
  // Whoever stands in a garden or a field is turned as it happens.
  const at = buildingAt(world, one.x, one.y), b = buildingById(world.village, one.task) ?? buildingById(world.village, one.job);
  return b && b !== at ? { x: b.x + b.w / 2, y: b.y + b.d / 2 } : null;
}

// How someone holds themselves: what they do, and where in the movement they are.
function posing(one, going, step, t) {
  const { state, load } = one, swing = Math.sin(step), beat = Math.max(0, Math.sin(t * 4.2)) ** 2;
  Object.assign(pose, { arms: [0.05, 0.05, 0.18, 0.18], legs: [0, 0, 0, 0], lean: 0.02, sinks: 0, nod: Math.sin(t * 0.7) * 0.05, holds: 0 });
  if (load) pose.holds = LOADS[load.good] ?? HOLDS.basket;
  if (going) {
    Object.assign(pose, { legs: [swing * 0.62, -swing * 0.62, Math.max(0, -Math.cos(step)) * 0.75 + 0.06, Math.max(0, Math.cos(step)) * 0.75 + 0.06], arms: [-swing * 0.5, swing * 0.5, 0.35, 0.35], lean: 0.07, sinks: -0.03 + 0.02 * Math.abs(swing) });
  }
  const { arms, legs } = pose, both = (a, b) => { arms[0] = arms[1] = a; arms[2] = arms[3] = b; };
  if (pose.holds === HOLDS.log) { arms[1] = 1.25; arms[3] = 1.75; } else if (pose.holds === HOLDS.sack) { arms[1] = 0.55; arms[3] = 2.2; arms[0] = 0.5; arms[2] = 2.1; pose.lean += 0.13; } else if (pose.holds === HOLDS.basket) both(0.55, 1.15);
  if (going) { if (!load && state === 'creep') { pose.holds = HOLDS.bow; pose.lean = 0.42; pose.sinks -= 0.05; } return pose; }
  // Lifts a tool, and brings it down.
  const strike = (from, to, tool, lean = 0.22) => { both(from + (to - from) * beat, 0.35); arms[0] -= 0.12; pose.lean = lean * (0.35 + 0.65 * beat); pose.nod = 0.15; pose.holds = tool; legs[0] = 0.24; legs[1] = -0.2; };
  if (state === 'chop') strike(2.35, 0.75, HOLDS.axe);
  else if (state === 'mine') strike(2.5, 0.6, HOLDS.pick, 0.34);
  else if (state === 'build') strike(1.9, 1.05, HOLDS.hammer, 0.12);
  else if (state === 'hoe' || state === 'reap') strike(1.25, 0.62, HOLDS.hoe, 0.42);
  else if (state === 'plant') { both(0.75 + 0.15 * beat, 0.4); pose.lean = 0.85; legs[0] = legs[1] = 0.5; legs[2] = legs[3] = 0.95; pose.sinks = -0.1; pose.holds = HOLDS.sprout; }
  else if (state === 'fish') { arms[1] = 1.0 + 0.05 * Math.sin(t); arms[3] = 0.45; arms[0] = 0.8; arms[2] = 0.7; pose.holds = HOLDS.rod; }
  else if (state === 'aim') { arms[0] = 1.5; arms[2] = 0.9; arms[1] = 1.52; arms[3] = 0.02; pose.holds = HOLDS.bow; }
  else if (state === 'draw') { both(1.1 + 0.55 * Math.sin(t * 3), 0.7 + 0.4 * Math.cos(t * 3)); pose.lean = 0.16; }
  else if (state === 'tend') { pose.holds = HOLDS.crook; arms[1] = 0.35; arms[3] = 0.7; }
  else if (state === 'sell') { arms[1] = 0.6 + 0.45 * Math.max(0, Math.sin(t * 1.3)); arms[3] = 0.9; }
  else if (state === 'pray') { both(0.7, 1.7); pose.nod = 0.35; }
  else if (state === 'talk') { arms[1] = 0.35 + 0.4 * Math.max(0, Math.sin(t * 1.9)); arms[3] = 1.1; pose.nod = 0.06 * Math.sin(t * 3); }
  else if (state === 'play') { pose.sinks = 0.16 * Math.abs(Math.sin(t * 5)); both(1.6 + 0.5 * Math.sin(t * 5), 0.3); }
  else if (state === 'eat') { legs[0] = legs[1] = 1.45; legs[2] = legs[3] = 1.4; pose.sinks = -0.4; arms[1] = 0.5; arms[3] = 1.4 + 0.5 * Math.max(0, Math.sin(t * 1.6)); }
  else if (state === 'lie' || state === 'sleep') { pose.lies = true; }
  return pose;
}

export function createVillagers() {
  const group = new THREE.Group(), colours = swatches(), depth = shade();
  const kinds = [false, true].map((woman) => {
    const shape = join(body(woman)), mesh = new THREE.InstancedMesh(shape, garments(colours, woman), MOST);
    for (const name of EXTRA) shape.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage));
    Object.assign(mesh, { count: 0, castShadow: true, receiveShadow: true, frustumCulled: false, customDepthMaterial: depth });
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(mesh);
    return mesh;
  });
  const shown = new Map(), trails = new Map(), gazes = new Map(), place = new THREE.Matrix4(), spin = new THREE.Quaternion(), tip = new THREE.Quaternion(), size = new THREE.Vector3(), at = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);

  return {
    group,
    positionOf: (id) => (shown.get(id)?.out ? shown.get(id).position : null),
    entries: () => [...shown].filter(([, one]) => one.out),
    reset() { shown.clear(); trails.clear(); },
    // The ways that everyone takes in the hour that has just begun.
    turn(world) { trails.clear(); gazes.clear(); for (const one of world.village?.people ?? []) { trails.set(one.id, one.trail); const seen = gazeOf(world, one); if (seen) gazes.set(one.id, seen); } },
    // heightAt: how high the ground, or a bridge, is at a place.
    update(world, progress, time, dt, heightAt) {
      const people = world.village?.people ?? [], half = world.size / 2, seen = new Set();
      for (const mesh of kinds) mesh.count = 0;
      for (const one of people) {
        seen.add(one.id);
        const trail = trails.get(one.id) ?? one.trail ?? [], legs = trail.length - 1;
        let mine = shown.get(one.id);
        if (!mine) shown.set(one.id, mine = { position: new THREE.Vector3(), yaw: one.look * 0.63, step: one.look, out: false, off: [((one.look * 7) % 10) / 10 - 0.45, ((one.look * 13) % 10) / 10 - 0.45] });
        // Whoever goes in is seen until the door, and whoever comes out from there on.
        mine.out = legs > 0 || !one.inside;
        if (!mine.out || !trail.length) { mine.out = false; continue; }
        const along = Math.min(progress * Math.max(1, legs) * 1.02, Math.max(0, legs)), i = Math.min(Math.floor(along), Math.max(0, legs - 1)), a = trail[i], b = trail[Math.min(i + 1, legs)] ?? a, share = legs > 0 ? along - i : 0;
        if (one.inside && share >= 0.99 && i >= legs - 1) { mine.out = false; continue; }
        const x = a.x + (b.x - a.x) * share + 0.5 + mine.off[0] * 0.55, y = a.y + (b.y - a.y) * share + 0.5 + mine.off[1] * 0.55, dx = b.x - a.x, dy = b.y - a.y, going = (dx || dy) && share < 0.995;
        const faces = going ? Math.atan2(dx, dy) : gazes.has(one.id) ? Math.atan2(gazes.get(one.id).x - x, gazes.get(one.id).y - y) : mine.yaw;
        mine.yaw += Math.atan2(Math.sin(faces - mine.yaw), Math.cos(faces - mine.yaw)) * Math.min(1, dt * 7);
        const child = one.age < 40 ? 0.52 + 0.38 * (one.age / 40) : 0.96 + (one.look % 9) * 0.01, moved = Math.hypot(x - half - mine.position.x, y - half - mine.position.z);
        if (moved < 1) mine.step += (moved / child) * 4.6;
        mine.position.set(x - half, heightAt(x, y), y - half);
        const mesh = kinds[one.sex === 'female' ? 1 : 0], n = mesh.count;
        if (n >= MOST) continue;
        mesh.count += 1;
        const held = posing(one, going, mine.step, time + one.look), dye = (k, many) => Math.floor(one.look / k) % many;
        spin.setFromAxisAngle(UP, mine.yaw);
        at.copy(mine.position);
        if (held.lies) { spin.multiply(tip.setFromAxisAngle(X, -Math.PI / 2)); at.y += 0.1; }
        held.lies = false;
        mesh.setMatrixAt(n, place.compose(at, spin, size.setScalar(child)));
        const { geometry: { attributes } } = mesh;
        attributes.arms.setXYZW(n, ...held.arms);
        attributes.legs.setXYZW(n, ...held.legs);
        attributes.bearing.setXYZW(n, held.lean, held.sinks, held.holds, held.nod);
        attributes.dyes.setXYZW(n, dye(1, 8), dye(3, 5), dye(5, 5), dye(7, 5) + dye(11, 6) / 8);
      }
      for (const id of shown.keys()) if (!seen.has(id)) shown.delete(id);
      for (const mesh of kinds) { mesh.visible = mesh.count > 0; if (!mesh.count) continue; mesh.instanceMatrix.needsUpdate = true; for (const name of EXTRA) mesh.geometry.attributes[name].needsUpdate = true; }
    },
  };
}
