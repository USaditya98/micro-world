import * as THREE from 'three';
import { ball, bone, canine, cone, deer, drawn, duck, fourLegs, glance, goat, horned, loft, mix, neckOf, owl, rabbit, rearOf, squirrel, TURN } from './models.js';
import { FOLDS, LYING } from './legs.js';
import { dog, eyes, furOf, hoofed, pair, shoulder, taller } from './home-models.js';

// Bodies for the animals of the real world biomes: one skin over a spine, like those of the
// home forest, with the colours, markings and proportions of each species.
// Rings are [y, z, half width, half height], in the space of the bone they hang on.

// A colour made darker, or lighter above 1.
export const tone = (hex, by) => `#${new THREE.Color(hex).multiplyScalar(by).getHexString()}`;
const sized = (rings, wide, high = wide) => rings.map(([y, z, w, h]) => [y, z, w * wide, h * high]);

// More rings between the rings, so that markings have an outline.
export function dense(rings, times = 3) {
  const out = [];
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < times; k++) {
    const t = k / times, at = (n) => rings[Math.max(0, Math.min(rings.length - 1, i + n))];
    out.push(rings[i].map((_, j) => {
      const [a, b, c, d] = [at(-1)[j], at(0)[j], at(1)[j], at(2)[j]];
      const value = 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
      return j > 1 ? Math.max(0.004, value) : value;
    }));
  }
  return [...out, rings.at(-1)];
}

// Markings, by the place on the skin: how far around the body, and how far along it.
const rough = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
function cells(u, v) {
  let first = 9, second = 9;
  const i = Math.floor(u), j = Math.floor(v);
  for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) {
    const d = Math.hypot(a + 0.2 + 0.6 * rough(a, b) - u, b + 0.2 + 0.6 * rough(b + 7, a) - v);
    if (d < first) { second = first; first = d; } else if (d < second) second = d;
  }
  return [first, second];
}
const around = (at) => Math.atan2(at.x, at.y + 0.02) * 0.17;
const MARKS = {
  // Narrow bands that wander and break off towards the belly.
  tiger: (at, along) => Math.sin(along * 62 + Math.sin(Math.abs(around(at)) * 22) * 1.3) > 0.5 + Math.max(0, Math.abs(around(at)) - 0.24) * 5,
  zebra: (at, along) => Math.sin(along * 66 + Math.abs(around(at)) * 7) > 0.05,
  // Broken rings, and plain spots where the coat is thin.
  rosettes: (at, along) => { const [d] = cells(around(at) * 13, along * 13); return d > 0.24 && d < 0.44; },
  spots: (at, along) => cells(around(at) * 15, along * 15)[0] < 0.27,
  patches: (at, along) => { const [a, b] = cells(around(at) * 9, along * 8); return b - a > 0.17; },
};
const marked = (paint, kind, colour, where = () => true, along = (at) => at.z) => {
  if (!kind) return paint;
  const marks = (at, facing) => where(at, facing) && MARKS[kind](at, along(at));
  // The two are also told apart, so that a skin can give the markings an edge: see skin.js.
  return Object.assign((at, facing) => (marks(at, facing) ? colour : paint(at, facing)), { base: paint, marks, ink: colour });
};

export function hound({ COAT, PALE = '#fbeedd', DARK = '#33241f', LEG = '#33241f', TIPS = DARK, TAIL, ear = 1, muzzle = 0.26, longer = 1, brush = 1, saddle = null, size = 0.8, markerAt = 1.15, iris = '#c98a35', heavy = 1 }) {
  return dog({
    coat: COAT, back: saddle ?? tone(COAT, 0.76), pale: PALE, dark: DARK, leg: LEG, chest: PALE, tip: TAIL ?? (brush < 1 ? DARK : PALE), iris,
    longer, heavy, snout: 0.35 + 0.65 * (muzzle / 0.26), ear, tips: TIPS, brush, saddled: Boolean(saddle), options: { size, markerAt },
  });
}

export function cat({ COAT, PALE = '#fbeedd', DARK = '#2b2019', NOSE = '#b9756c', IRIS = '#d6a83a', stripes = null, spots = null, solid = false, size = 1, markerAt = 1.2, longer = 1, bulk = 1, thick = 1, tuft = null, mane = null, ear = 1, long = 1 }) {
  const kind = stripes ? 'tiger' : spots ? (solid ? 'spots' : 'rosettes') : null, ink = stripes ?? spots;
  const fur = furOf({ coat: COAT, back: tone(COAT, 0.86), pale: PALE, under: -0.5 });
  const many = kind ? 3 : 1, sides = kind ? 16 : 10;
  const skin = marked(fur, kind, ink, (at, facing) => facing.y > -0.45 && (at.z < 0.34 || facing.z < 0.6));
  const paw = [[-0.315, 0.008, 0.036, 0.042], [-0.342, 0.02, 0.044, 0.058], [-0.36, 0.024, 0.042, 0.056]];
  const fore = [[0.07, 0, 0.062, 0.095], [-0.06, 0, 0.054, 0.07], [-0.17, 0, 0.042, 0.047], [-0.27, 0, 0.035, 0.038], ...paw];
  const hind = [[0.09, 0, 0.066, 0.13], [-0.05, 0.015, 0.06, 0.1], [-0.15, -0.025, 0.043, 0.053], [-0.21, -0.055, 0.032, 0.04], [-0.29, -0.03, 0.031, 0.034], ...paw.slice(1).map(([y, z, w, h]) => [y, z - 0.02, w, h])];
  const legFur = marked((at) => (at.y < -0.3 * longer ? tone(PALE, 0.95) : COAT), stripes ? 'tiger' : kind && 'spots', ink, (at) => at.y > -0.29 * longer && (stripes ? at.y > -0.22 * longer : true), (at) => at.y);
  return canine({
    longer, size, markerAt, tail: 'rope',
    build: {
      body: [[loft(dense(sized([[0.03, -0.44, 0.04, 0.05], [0.025, -0.38, 0.105, 0.125], [0.005, -0.26, 0.142, 0.168], [-0.01, -0.1, 0.132, 0.152], [-0.015, 0.07, 0.14, 0.168], [0.005, 0.2, 0.15, 0.182], [0.05, 0.31, 0.13, 0.16], [0.11, 0.4, 0.105, 0.122], [0.17, 0.46, 0.08, 0.088]], bulk), many), sides), skin, 0, 0, 0]],
      head: [
        [loft(dense([[0.03, -0.12, 0.065, 0.065], [0.042, -0.055, 0.12, 0.108], [0.038, 0.025, 0.133, 0.11], [0.02, 0.095, 0.108, 0.088], [0.004, 0.145, 0.077, 0.068], [-0.008, 0.195, 0.062, 0.054], [-0.013, 0.225, 0.036, 0.036]], many), sides),
          marked((at, facing) => (facing.y < -0.35 || at.y < -0.028 || (at.z > 0.15 && at.y < 0) ? PALE : kind && Math.abs(Math.abs(at.x) - 0.055) < 0.018 && at.z > 0.09 && at.y > 0.072 && at.y < 0.1 ? PALE : at.z > 0.17 ? tone(COAT, 0.9) : COAT), stripes ? 'tiger' : kind && 'spots', ink, (at, facing) => at.z < 0.08 && facing.y > -0.2), 0, 0, 0],
        // Cheek pads, chin and nose.
        ...pair((s) => [
          [ball(0.04, 0.95, 0.78, 0.95), PALE, s * 0.029, -0.034, 0.2],
          drawn([[0, -0.018, 0.236], [s * 0.004, -0.05, 0.226], [s * 0.026, -0.064, 0.214], [s * 0.05, -0.054, 0.186], [s * 0.066, -0.036, 0.15]], '#2a1712'),
          ...(ear > 0.5 ? [[ball(0.05 * ear, 1, 1.05, 0.42), COAT, s * 0.105, 0.15, -0.015], [ball(0.034 * ear, 1, 1, 0.42), tone(PALE, 0.8), s * 0.104, 0.147, 0.004], [ball(0.042 * ear, 1, 0.5, 0.4), DARK, s * 0.11, 0.178, -0.022]] : []),
          ...(kind ? [[ball(0.012, 0.5, 0.35, 1), DARK, s * 0.05, 0.035, 0.158]] : []),
        ]),
        [ball(0.03, 1.05, 0.8, 1), PALE, 0, -0.066, 0.18],
        [ball(0.018, 1.3, 0.75, 0.7), NOSE, 0, 0, 0.236],
        ...eyes(0.066, 0.053, 0.115, 0.022, '#15100d', IRIS),
        ...(mane ? [
          [loft([[0.03, -0.27, 0.1, 0.12], [0.01, -0.19, 0.18, 0.2], [0, -0.1, 0.19, 0.205], [0.01, -0.035, 0.15, 0.16], [0.02, 0, 0.1, 0.1]], 12), (at) => (at.z < -0.12 ? tone(mane, 0.62) : mane), 0, 0, 0, { fur: 2.5 }],
          [loft([[-0.08, 0, 0.11, 0.1], [-0.18, -0.03, 0.14, 0.13], [-0.27, -0.06, 0.11, 0.1], [-0.33, -0.09, 0.04, 0.04]], 9), tone(mane, 0.72), 0, 0, 0, { fur: 2.5 }],
          ...locks([[0.012, -0.002, 0.128, 0.132, 26, 0.13, 0.05], [0.006, -0.05, 0.16, 0.165, 28, 0.14, 0.058], [0, -0.11, 0.178, 0.19, 28, 0.15, 0.062], [0, -0.18, 0.172, 0.19, 24, 0.17, 0.062], [-0.01, -0.235, 0.145, 0.165, 20, 0.17, 0.066, -0.5], [-0.02, -0.275, 0.105, 0.125, 16, 0.16, 0.066, -0.8]], mane),
          ...[-0.1, -0.2, -0.28].flatMap((y, i) => pair((s) => [-1, 0, 1].map((k) => lock([s * (0.04 + 0.035 * i * (i < 2 ? 1 : 0.4)) + k * 0.03, y, 0.07 - i * 0.05 - Math.abs(k) * 0.03], [k * 0.3 + s * 0.25, -1, 0.15], 0.13, 0.045, tone(mane, 0.62 + ((k + i + 4) % 3) * 0.1))))),
        ] : []),
      ],
      tail: [
        [loft(dense(sized([[0, 0.04, 0.034, 0.04], [-0.01, -0.1, 0.03, 0.032], [-0.04, -0.25, 0.028, 0.03], [-0.05, -0.39, 0.027, 0.028], [-0.02, -0.52, 0.025, 0.026], [0.015, -0.57, 0.012, 0.012]], thick).map(([y, z, w, h]) => [y * long, z * long, w, h]), kind ? 4 : 1), 8),
          (at) => (tuft ? COAT : at.z < -0.5 * long ? (ink && !solid ? ink : solid ? COAT : DARK) : kind && !solid && Math.sin(at.z * 62) > 0.45 ? ink : solid && cells(at.z * 14, at.x * 14 + 3)[0] < 0.27 ? ink : COAT), 0, 0, 0],
        ...(tuft ? [[ball(0.055, 0.9, 0.9, 1.7), tuft, 0, 0.005, -0.56]] : []),
      ],
      leg: (front) => [[loft(dense(shoulder(taller(front ? fore : hind, longer)), kind ? 2 : 1), kind ? 12 : 8), legFur, 0, 0, 0]],
    },
  });
}

// A lock of long hair: from a place, one way, so long and so wide.
export function lock([x, y, z], way, long, wide, colour) {
  const shape = loft([[0, -long * 0.25, wide * 0.5, 0.012], [0.004, 0, wide * 0.95, 0.016], [0.004, long * 0.35, wide * 0.8, 0.013], [-0.004, long * 0.7, wide * 0.45, 0.008], [-0.02, long, 0.004, 0.003]], 7);
  const turn = new THREE.Matrix4().lookAt(new THREE.Vector3(...way), new THREE.Vector3(), new THREE.Vector3(0, 1, 0.01));
  shape.applyMatrix4(turn);
  return [shape, colour, x, y, z, { sheet: true, fur: 1.6 }];
}
// Rings of locks around a neck, that point outwards and back: [y, z, half width, half height, how many, how long, how wide].
// spread: how far they stand off.
export const locks = (rings, colour) => rings.flatMap(([y, z, w, h, many, long, wide, spread = 1], ring) => Array.from({ length: many }, (_, i) => {
  const wild = rough(i * 1.7, ring + 3), turn = ((i + (ring % 2) * 0.5) / many) * Math.PI * 2 + (wild - 0.5) * 0.2, out = Math.cos(turn), up = Math.sin(turn);
  return lock([out * w, y + up * h, z], [out * 0.2 * spread, up * 0.16 * spread - 0.42, -0.85 + (wild - 0.5) * 0.35], long * (0.75 + wild * 0.5), wide * 1.3, tone(colour, 0.78 + rough(ring + 9, i * 2.3) * 0.34 - ring * 0.05));
}));

// Deer, gazelles and zebras.
export function hind({ COAT, PALE = '#efdcc0', DARK = '#2e211b', SIDE = null, stout = 1, mane = null, stripes = null, tusks = false, LOW = null, ...options }) {
  const fur = furOf({ coat: COAT, back: stripes ? COAT : tone(COAT, 0.8), pale: PALE, under: -0.5 });
  const ink = (paint, where, along) => marked(paint, stripes && 'zebra', stripes, where, along);
  const many = stripes ? 4 : 1, sides = stripes ? 14 : 10;
  const horse = Boolean(stripes);
  const muzzle = horse ? DARK : tone(COAT, 0.7);
  return deer({
    COAT, PALE, DARK, ...options,
    build: {
      body: [
        [loft(dense(sized([[0.07, -0.47, 0.04, 0.05], [0.06, -0.41, 0.12, 0.13], [0.03, -0.29, 0.168, 0.19], [0, -0.12, 0.158, 0.185], [-0.015, 0.06, 0.165, 0.205], [0.01, 0.22, 0.16, 0.215], [0.05, 0.34, 0.125, 0.18], [0.1, 0.42, 0.07, 0.1]], stout), many), sides),
          ink((at, facing) => (!horse && at.z < -0.41 ? PALE : SIDE && at.y < -0.03 && at.y > -0.095 && Math.abs(facing.x) > 0.5 ? SIDE : SIDE && at.y <= -0.095 ? PALE : fur(at, facing)), (at, facing) => facing.y > -0.75 && !(at.z > 0.3 && facing.z > 0.55)), 0, 0, 0],
        horse ? [loft([[0.07, -0.46, 0.022, 0.024], [-0.08, -0.52, 0.02, 0.022], [-0.25, -0.54, 0.034, 0.036], [-0.42, -0.53, 0.012, 0.012]], 7), (at) => (at.y < -0.12 ? DARK : COAT), 0, 0, 0]
          : [ball(0.05, 0.8, 1.6, 0.6), options.TAIL ?? PALE, 0, 0.03, -0.465],
      ],
      neck: [
        [loft(dense(sized([[-0.08, -0.07, 0.11, 0.17], [0.06, -0.01, 0.09, 0.13], [0.2, 0.05, 0.07, 0.096], [0.34, 0.1, 0.057, 0.073], [0.45, 0.14, 0.04, 0.05]], horse ? 1.12 : stout), many), sides), ink((at, facing) => (mane && !horse && facing.z > 0.1 ? mane : COAT), undefined, (at) => at.y * 1.05), 0, 0, 0],
        [loft(dense(horse
          ? [[0.46, 0.04, 0.045, 0.05], [0.465, 0.11, 0.078, 0.092], [0.445, 0.19, 0.074, 0.088], [0.405, 0.29, 0.054, 0.064], [0.37, 0.38, 0.046, 0.052], [0.352, 0.43, 0.048, 0.048], [0.345, 0.455, 0.03, 0.03]]
          : [[0.46, 0.05, 0.045, 0.045], [0.46, 0.11, 0.077, 0.08], [0.45, 0.19, 0.075, 0.075], [0.425, 0.27, 0.052, 0.055], [0.4, 0.35, 0.041, 0.043], [0.39, 0.4, 0.028, 0.03]], many), sides),
          ink((at, facing) => (at.z > (horse ? 0.39 : 0.35) ? muzzle : facing.y < -0.35 ? PALE : !horse && facing.y > 0.7 ? tone(COAT, 0.8) : COAT), (at) => at.z < 0.37, (at) => at.z * 1.15 + at.y * 0.5), 0, 0, 0],
        ...(horse ? pair((s) => [[ball(0.012), '#0e0b0a', s * 0.022, 0.365, 0.448]]) : [[ball(0.022, 1.15, 0.9, 0.7), DARK, 0, 0.4, 0.405]]),
        ...pair((s) => [drawn(horse ? [[0, 0.31, 0.45], [s * 0.03, 0.315, 0.42], [s * 0.04, 0.33, 0.37]] : [[0, 0.366, 0.4], [s * 0.022, 0.37, 0.37], [s * 0.034, 0.378, 0.32]], '#17100d', 0.003)]),
        ...eyes(0.069, 0.472, 0.185, 0.021, '#120c0a'),
        ...pair((s) => (horse
          ? [[ball(0.06, 0.55, 1.35, 0.4).rotateZ(-s * 0.22), COAT, s * 0.062, 0.58, 0.075], [ball(0.042, 0.5, 1.3, 0.3).rotateZ(-s * 0.22), DARK, s * 0.064, 0.578, 0.093]]
          : [[ball(0.1, 1.15, 0.5, 0.3).rotateZ(s * 0.35), COAT, s * 0.155, 0.51, 0.09], [ball(0.07, 1.15, 0.45, 0.25).rotateZ(s * 0.35), PALE, s * 0.158, 0.508, 0.108]])),
        ...(tusks ? pair((s) => [[cone(0.011, 0.1, 6).rotateX(Math.PI), '#f6f0e2', s * 0.032, 0.335, 0.34]]) : []),
        // An upright mane for a zebra, and shaggy hair at the throat for the others.
        ...(horse ? [[loft(dense([[0.05, -0.16, 0.012, 0.04], [0.2, -0.075, 0.017, 0.06], [0.36, -0.005, 0.017, 0.06], [0.5, 0.05, 0.016, 0.05], [0.565, 0.11, 0.01, 0.02]], 5), 6), (at) => (Math.sin(at.y * 69) > 0.05 ? stripes : COAT), 0, 0, 0]] : []),
        ...(mane && !horse ? [[loft([[-0.12, 0.08, 0.06, 0.07], [-0.02, 0.12, 0.085, 0.085], [0.12, 0.13, 0.07, 0.065], [0.26, 0.15, 0.04, 0.04]], 8), mane, 0, 0, 0]] : []),
      ],
      leg: (front) => hoofed((front
        ? [[0.09, 0, 0.06, 0.11], [-0.08, 0, 0.046, 0.066], [-0.27, 0, 0.028, 0.033], [-0.32, 0.005, 0.031, 0.036], [-0.38, 0, 0.022, 0.025], [-0.56, 0, 0.02, 0.022], [-0.61, 0.01, 0.027, 0.031]]
        : [[0.11, 0, 0.07, 0.15], [-0.06, 0.015, 0.062, 0.105], [-0.22, -0.025, 0.034, 0.046], [-0.3, -0.06, 0.027, 0.038], [-0.37, -0.055, 0.022, 0.026], [-0.55, -0.025, 0.021, 0.023], [-0.61, -0.01, 0.027, 0.031]])
        .map(([y, z, w, h]) => [y, z, w * (horse ? 1.2 : 1), h * (horse ? 1.2 : 1)]), COAT, LOW ?? (horse ? COAT : tone(COAT, 0.82)), DARK, -0.3, horse ? 0.042 : 0.036,
      horse && { times: 4, paint: ink(() => COAT, (at) => at.y < 0.06, (at) => at.y * 1.3) }),
    },
  });
}

// Goats, sheep and antelopes of the rocks, and a peccary.
export function climber({ COAT, SHADE, DARK = '#3a332d', saddle = null, ruff = null, collar = null, mask = null, snout = false, beard = true, ...options }) {
  const slim = snout ? 0.95 : 0.84;
  const fur = furOf({ coat: COAT, back: tone(COAT, 0.8), pale: SHADE });
  const body = (at, facing) => (saddle && at.y > 0.03 && at.z < 0.1 && at.z > -0.36 ? saddle
    : collar && Math.abs(at.z - 0.27 - at.y * 0.35) < 0.035 ? collar : ruff && at.z > 0.12 ? ruff : fur(at, facing));
  return goat({
    COAT, SHADE, DARK, ...options,
    build: {
      body: [
        [loft(dense(sized([[0.09, -0.45, 0.05, 0.06], [0.06, -0.39, 0.14, 0.16], [0.02, -0.27, 0.198, 0.225], [-0.02, -0.09, 0.2, 0.235], [-0.02, 0.09, 0.2, 0.245], [0.04, 0.23, 0.185, 0.24], [0.1, 0.35, 0.13, 0.18], [0.14, 0.42, 0.07, 0.1]], slim), saddle || collar || ruff ? 2 : 1), 10), body, 0, 0, 0],
        ...(ruff ? [[loft([[0, 0.1, 0.17, 0.2], [0.02, 0.24, 0.2, 0.26], [0.08, 0.36, 0.16, 0.22], [0.14, 0.44, 0.08, 0.12]], 10), (at, facing) => (facing.y > 0.6 ? tone(ruff, 0.75) : ruff), 0, 0, 0]] : []),
        [cone(0.04, 0.12).rotateX(-0.7), snout ? COAT : DARK, 0, 0.12, -0.43],
      ],
      neck: snout ? [
        [loft([[-0.06, -0.06, 0.15, 0.2], [0.04, 0.02, 0.14, 0.17], [0.12, 0.09, 0.118, 0.14], [0.14, 0.18, 0.09, 0.1], [0.125, 0.27, 0.062, 0.068], [0.115, 0.36, 0.048, 0.05], [0.113, 0.4, 0.046, 0.046]], 10), (at, facing) => (at.z > 0.28 ? SHADE : facing.y > 0.6 ? tone(COAT, 0.7) : COAT), 0, 0, 0],
        [new THREE.CylinderGeometry(0.046, 0.046, 0.022, 12).rotateX(Math.PI / 2), tone(SHADE, 0.75), 0, 0.113, 0.405],
        ...pair((s) => [[ball(0.01), DARK, s * 0.016, 0.115, 0.418], [ball(0.06, 0.75, 1.1, 0.4).rotateZ(-s * 0.4), COAT, s * 0.085, 0.24, 0.1]]),
        ...eyes(0.076, 0.17, 0.205, 0.015, '#15100d'),
      ] : [
        [loft(sized([[-0.07, -0.06, 0.13, 0.19], [0.05, 0, 0.112, 0.155], [0.17, 0.05, 0.088, 0.115], [0.29, 0.1, 0.06, 0.075]], ruff ? 1.25 : 0.88), 10), ruff ?? COAT, 0, 0, 0],
        [loft([[0.31, 0.02, 0.045, 0.045], [0.315, 0.08, 0.083, 0.088], [0.302, 0.16, 0.08, 0.083], [0.277, 0.25, 0.057, 0.062], [0.256, 0.33, 0.047, 0.05], [0.25, 0.375, 0.032, 0.034]], 10),
          (at, facing) => (mask ? (Math.abs(at.x) > 0.045 && at.z > 0.13 && at.y > 0.25 ? DARK : at.z > 0.1 ? mask : COAT) : at.z > 0.32 || facing.y < -0.5 ? SHADE : COAT), 0, 0, 0],
        [ball(0.018, 1.4, 0.8, 0.8), DARK, 0, 0.262, 0.378],
        ...pair((s) => [drawn([[0, 0.228, 0.375], [s * 0.028, 0.23, 0.34], [s * 0.042, 0.238, 0.29]], tone(SHADE, 0.35), 0.003)]),
        ...(beard ? [[loft([[0.235, 0.27, 0.028, 0.032], [0.17, 0.275, 0.023, 0.027], [0.1, 0.27, 0.013, 0.016], [0.05, 0.262, 0.004, 0.005]], 8), tone(SHADE, 0.8), 0, 0, 0, { fur: 1.3 }]] : []),
        ...eyes(0.074, 0.325, 0.16, 0.019, '#1b1410', mask ? null : '#b98a3c'),
        ...pair((s) => [[ball(0.08, 1.2, 0.45, 0.32).rotateZ(-s * 0.15), COAT, s * 0.145, 0.34, 0.07], [ball(0.056, 1.2, 0.4, 0.28).rotateZ(-s * 0.15), SHADE, s * 0.147, 0.34, 0.086]]),
      ],
      leg: (front) => hoofed(sized(front
        ? [[0.1, 0, 0.08, 0.12], [-0.08, 0, 0.066, 0.08], [-0.21, 0, 0.044, 0.05], [-0.26, 0.005, 0.04, 0.045], [-0.38, 0, 0.03, 0.033], [-0.43, 0.005, 0.036, 0.041]]
        : [[0.12, 0, 0.085, 0.15], [-0.06, 0.01, 0.074, 0.11], [-0.18, -0.02, 0.046, 0.058], [-0.24, -0.045, 0.036, 0.045], [-0.38, -0.02, 0.03, 0.033], [-0.43, -0.01, 0.036, 0.041]], 0.9),
      COAT, snout ? tone(COAT, 0.8) : SHADE, DARK, -0.24, 0.042),
    },
  });
}

export function hare({ FUR, PALE = '#f6ead9', PINK = '#dc9b92', NAPE = null, ...options }) {
  const back = tone(FUR, 0.82);
  return rabbit({
    FUR, PALE, PINK, ...options,
    build: {
      body: [
        [loft([[0.2, -0.37, 0.05, 0.05], [0.22, -0.31, 0.14, 0.14], [0.26, -0.18, 0.18, 0.2], [0.275, -0.04, 0.165, 0.188], [0.28, 0.09, 0.14, 0.16], [0.32, 0.19, 0.115, 0.137], [0.4, 0.26, 0.075, 0.09]], 10),
          (at, facing) => (facing.y < -0.35 || (facing.z > 0.35 && at.y < 0.34) ? PALE : NAPE && at.z > 0.17 && facing.y > 0.2 ? NAPE : facing.y > 0.72 ? back : FUR), 0, 0, 0],
        [ball(0.075), PALE, 0, 0.29, -0.385],
        ...pair((s) => [
          [ball(0.14, 0.5, 1, 1.2), FUR, s * 0.145, 0.19, -0.16, { limb: 'hind' }],
          [loft([[0.045, -0.2, 0.035, 0.035], [0.04, -0.08, 0.042, 0.038], [0.035, 0.05, 0.036, 0.03], [0.03, 0.09, 0.015, 0.015]]), tone(FUR, 1.12), s * 0.145, 0, 0, { limb: 'foot' }],
          [loft([[0.27, 0.15, 0.05, 0.06], [0.14, 0.2, 0.036, 0.04], [0.055, 0.22, 0.032, 0.034], [0.026, 0.235, 0.034, 0.044], [0.004, 0.245, 0.02, 0.028]]), FUR, s * 0.078, 0, 0, { limb: 'fore' }],
        ]),
      ],
      head: [
        [loft([[0.04, -0.12, 0.06, 0.06], [0.055, -0.05, 0.106, 0.11], [0.05, 0.04, 0.11, 0.114], [0.028, 0.12, 0.084, 0.088], [0.008, 0.185, 0.055, 0.057], [0, 0.22, 0.025, 0.027]], 10), (at, facing) => (NAPE && at.z < -0.06 && facing.y > -0.2 ? NAPE : at.y < -0.01 || facing.y < -0.4 ? PALE : facing.y > 0.75 ? back : FUR), 0, 0, 0],
        [ball(0.018, 1.2, 0.8, 0.8), PINK, 0, 0.022, 0.22],
        ...eyes(0.093, 0.068, 0.078, 0.025, '#15100d', '#8a5a2c'),
      ],
    },
  });
}

// Squirrels, and the monkeys, red panda and koala that share their life in the trees.
export function climberOfTrees({ FUR, PALE = '#f5e6d2', FACE = null, BELLY = PALE, BACK = null, TIP = PALE, EARS = FUR, NOSE = null, tail = 'bushy', ear = 1, ...options }) {
  const back = BACK ?? tone(FUR, 0.8);
  const bushy = tail === 'bushy', panda = tail === 'ringed', koala = tail === null, monkey = tail === 'rope';
  const dark = FACE === '#26211e';
  const plump = koala ? 1.25 : panda ? 1.12 : 1;
  const face = [
    ...(bushy ? [
      ...eyes(0.072, 0.028, 0.062, 0.02, '#15100d'), [ball(0.014), '#2b1d16', 0, -0.018, 0.156],
      ...pair((s) => [[cone(0.034, 0.1).scale(1, 1, 0.6), EARS, s * 0.055, 0.115, -0.02], [cone(0.015, 0.075).scale(1, 1, 0.6), back, s * 0.057, 0.17, -0.024]]),
    ] : koala ? [
      [ball(0.034, 0.8, 1.5, 0.75), NOSE ?? '#26262a', 0, -0.002, 0.145], [ball(0.05, 1.1, 0.7, 0.8), PALE, 0, -0.055, 0.1],
      ...eyes(0.055, 0.034, 0.105, 0.014, '#15100d', '#7a5030'),
      ...pair((s) => [[ball(0.066, 1.1, 1, 0.5), FUR, s * 0.125, 0.06, -0.01], [ball(0.052, 1.05, 1, 0.5), EARS, s * 0.13, 0.055, 0.014]]),
    ] : panda ? [
      [ball(0.045, 1.05, 0.75, 1), PALE, 0, -0.03, 0.125], [ball(0.017, 1.3, 0.8, 0.8), '#15100d', 0, -0.012, 0.168],
      ...eyes(0.045, 0.026, 0.108, 0.013, '#15100d'),
      ...pair((s) => [
        [ball(0.034, 1, 0.75, 0.6), PALE, s * 0.052, 0.062, 0.078], [ball(0.036, 0.8, 1, 0.8), PALE, s * 0.082, -0.022, 0.062], [ball(0.018, 0.7, 1.9, 0.6), tone(FUR, 0.72), s * 0.056, -0.028, 0.098],
        [cone(0.052, 0.1, 5).scale(1, 1, 0.6), PALE, s * 0.09, 0.11, -0.01], [cone(0.034, 0.066, 5).scale(1, 1, 0.6), '#3a211b', s * 0.09, 0.103, 0.008],
      ]),
    ] : [
      // A bare, flat face between tufts of cheek hair.
      [ball(0.068, 0.95, 1.05, 0.55), FACE ?? PALE, 0, 0.004, 0.085], [ball(0.036, 1.05, 0.8, 1), dark ? FACE : '#2a211d', 0, -0.03, 0.122],
      ...eyes(0.028, 0.022, 0.115, 0.012, '#15100d', '#a8702c'),
      ...pair((s) => [[ball(0.034, 0.7, 1.2, 0.7), PALE, s * 0.075, -0.01, 0.055], [ball(0.028 * Math.max(0.8, ear), 0.6, 1, 0.5), dark ? FACE : '#c99a7c', s * 0.095, 0.015, 0.01]]),
    ]),
  ];
  const spine = [[-0.04, -0.21, 0.045, 0.05], [-0.015, -0.16, 0.095, 0.105], [0, -0.05, 0.115, 0.13], [0.015, 0.05, 0.1, 0.116], [0.06, 0.13, 0.08, 0.09], [0.12, 0.19, 0.055, 0.064]];
  return squirrel({
    FUR, PALE, tail, ...options,
    build: {
      body: [
        [loft(sized(spine, plump), 10), (at, facing) => (facing.y < -0.3 || (facing.z > 0.4 && at.y < 0.08) ? BELLY : facing.y > (BACK ? 0.25 : 0.72) ? back : FUR), 0, 0, 0],
        ...pair((s) => [
          [ball(0.088, 0.6, 1, 1.15), BACK && bushy ? back : FUR, s * 0.1, -0.075, -0.09, { limb: 'hind' }],
          [loft([[-0.17, -0.13, 0.024, 0.02], [-0.178, -0.05, 0.03, 0.022], [-0.182, 0.02, 0.022, 0.016]]), panda ? BELLY : monkey ? tone(FUR, 0.75) : back, s * 0.1, 0, 0, { limb: 'foot' }],
          [loft(sized([[0.02, 0.09, 0.034, 0.04], [-0.08, 0.13, 0.026, 0.029], [-0.155, 0.14, 0.022, 0.024], [-0.178, 0.152, 0.024, 0.032], [-0.196, 0.16, 0.014, 0.02]], koala || panda ? 1.35 : 1)), panda ? BELLY : FUR, s * 0.066, 0, 0, { limb: 'fore' }],
        ]),
      ],
      head: [
        [loft(bushy
          ? [[0, -0.08, 0.045, 0.045], [0.012, -0.02, 0.086, 0.088], [0.008, 0.05, 0.082, 0.082], [-0.012, 0.11, 0.052, 0.053], [-0.024, 0.15, 0.026, 0.027]]
          : sized([[0.005, -0.085, 0.045, 0.045], [0.012, -0.03, 0.092, 0.09], [0.01, 0.035, 0.098, 0.092], [0, 0.085, 0.078, 0.074], [-0.008, 0.112, 0.04, 0.04]], koala ? 1.18 : panda ? 1.1 : 0.98), 10),
        (at, facing) => (bushy && (at.y < -0.022 || facing.y < -0.4) ? PALE : koala && at.y < -0.05 ? PALE : facing.y > 0.75 ? back : FUR), 0, 0, 0],
        ...face,
      ],
      tail: bushy ? [[loft([[-0.01, 0.02, 0.035, 0.035], [0.04, -0.06, 0.058, 0.06], [0.15, -0.115, 0.08, 0.09], [0.28, -0.115, 0.092, 0.108], [0.4, -0.1, 0.092, 0.108], [0.5, -0.14, 0.08, 0.09], [0.53, -0.23, 0.06, 0.065], [0.49, -0.3, 0.02, 0.02]], 10), (at) => (at.z < -0.225 ? TIP : at.z < -0.15 ? back : BACK ? back : FUR), 0, 0, 0]]
        : panda ? [[loft(dense([[0.02, 0.03, 0.04, 0.04], [0.02, -0.08, 0.062, 0.062], [0, -0.22, 0.074, 0.074], [-0.04, -0.36, 0.072, 0.072], [-0.06, -0.48, 0.055, 0.055], [-0.05, -0.55, 0.018, 0.018]], 4), 10), (at) => (at.z < -0.5 ? '#3a211b' : Math.sin(at.z * 52) > 0.35 ? '#d99a68' : FUR), 0, 0, 0]]
          : monkey ? [[loft([[0, 0.02, 0.026, 0.028], [0.04, -0.1, 0.02, 0.021], [0.14, -0.18, 0.018, 0.018], [0.28, -0.2, 0.017, 0.017], [0.42, -0.17, 0.018, 0.018], [0.52, -0.19, 0.02, 0.02], [0.57, -0.24, 0.01, 0.01]], 8), (at) => (at.y > 0.42 ? (TIP === PALE ? tone(FUR, 0.4) : TIP) : FUR), 0, 0, 0]]
            : [[ball(0.03), FUR, 0, -0.02, 0.02]],
    },
  });
}

// Ducks and geese. long: the neck.
export function waterfowl({ BODY, HEAD, BREAST, PALE = '#efe9dc', BILL, RING = PALE, NECK = HEAD, TIP = null, CAP = null, EYE = null, WING, long = 1, ...options }) {
  const lift = 0.2 * (long - 1) * 1.05;
  const up = ([y, z, w, h]) => [y + lift, z, w, h];
  return duck({
    BODY, HEAD, BREAST, PALE, BILL, RING, NECK, WING, long, ...options,
    build: {
      body: [[loft(dense([[0.12, -0.4, 0.02, 0.012], [0.07, -0.31, 0.065, 0.04], [0.025, -0.21, 0.122, 0.09], [0, -0.06, 0.16, 0.13], [0, 0.07, 0.152, 0.132], [0.03, 0.17, 0.112, 0.112], [0.08, 0.24, 0.06, 0.07]], 2), 10),
        (at, facing) => (at.z < -0.33 ? tone(BODY, 0.55) : at.z < -0.24 || (facing.y < -0.5 && at.z < 0) ? PALE : at.z > 0.1 ? BREAST : facing.y > 0.7 ? tone(BODY, 0.75) : BODY), 0, 0, 0]],
      head: [
        [loft(dense([[-0.05, -0.03, 0.058, 0.07], [0.03, 0, 0.046, 0.052], [0.045, 0, 0.044, 0.05], [0.12 + lift * 0.6, 0.004, 0.038, 0.042], [0.2 + lift, 0.01, 0.042, 0.048]], 2), 10), (at) => (at.y < 0.01 ? BREAST : at.y < 0.05 ? RING : at.y < 0.15 + lift ? NECK : HEAD), 0, 0, 0],
        [loft(dense([[0.2, -0.075, 0.035, 0.035], [0.21, -0.02, 0.066, 0.069], [0.205, 0.05, 0.063, 0.064], [0.187, 0.105, 0.036, 0.036]].map(up), 2), 10), (at, facing) => {
          if (CAP && facing.y > -0.2 && (Math.abs(at.z + 0.045) < 0.017 || Math.abs(at.z) < 0.013)) return CAP;
          if (EYE && Math.abs(at.z - 0.055) < 0.035 && at.y > 0.195 + lift && at.y < 0.245 + lift) return EYE;
          return facing.y > 0.6 ? tone(HEAD, 0.85) : HEAD;
        }, 0, 0, 0],
        [loft([[0.186, 0.085, 0.03, 0.028], [0.174, 0.14, 0.031, 0.017], [0.169, 0.19, 0.031, 0.011], [0.167, 0.212, 0.018, 0.006]].map(up), 8), (at) => (TIP && at.z > 0.185 ? TIP : BILL), 0, 0, 0],
        ...eyes(0.056, 0.222 + lift, 0.055, 0.013, '#15100d'),
        ...pair((s) => [[ball(0.006), '#15100d', s * 0.02, 0.194 + lift, 0.125]]),
      ],
    },
  });
}

// Owls with a round face, and eagles with a hooked beak and a crest.
export function raptor({ BROWN, WING, PALE = '#f0e3cd', BEAK = '#e0a13c', EYES = null, tufts = 1, eagle = false, crest = 0, ...options }) {
  const white = new THREE.Color(BROWN).getHSL({}).l > 0.85;
  const bar = white ? '#b9b4aa' : tone(BROWN, 0.9);
  const feet = eagle ? '#e3b13c' : tone(PALE, 0.9);
  const lens = EYES ?? (eagle ? '#e8b53a' : '#1a1410');
  return owl({
    BROWN, WING, PALE, BEAK, eagle, ...options,
    build: {
      body: [
        [loft(dense([[-0.27, -0.03, 0.06, 0.06], [-0.21, -0.01, 0.13, 0.12], [-0.13, 0.005, 0.166, 0.148], [-0.05, 0.01, 0.18, 0.16], [0.03, 0.01, 0.18, 0.16], [0.11, 0.005, 0.166, 0.15], [0.2, 0, 0.138, 0.128], [0.29, 0, 0.1, 0.105]], 3), 14),
          (at, facing) => (facing.z < 0.3 ? (white && cells(at.x * 16, at.y * 18)[0] < 0.2 ? bar : facing.z < -0.4 ? WING : BROWN)
            : eagle ? (at.y > 0.13 ? BROWN : cells(at.x * 22, at.y * 14)[0] < 0.2 ? tone(BROWN, 0.95) : PALE)
              : Math.sin(at.y * 105 + Math.abs(at.x) * 14) > 0.62 ? bar : PALE), 0, 0, 0],
        [loft([[-0.1, -0.13, 0.08, 0.03], [-0.24, -0.19, 0.085, 0.022], [-0.35, -0.23, 0.07, 0.012]], 8), (at) => (Math.sin(at.y * 75) > 0.6 ? tone(WING, white ? 0.85 : 0.6) : WING), 0, 0, 0],
        ...pair((s) => [
          [loft([[-0.18, 0.02, 0.055, 0.06], [-0.25, 0.04, 0.032, 0.035], [-0.285, 0.05, 0.022, 0.025]], 8), eagle ? PALE : tone(PALE, 0.95), s * 0.075, 0, 0],
          ...[-1, 0, 1].flatMap((toe) => [[ball(0.02, 0.8, 0.7, 2), feet, s * 0.075 + toe * 0.03, -0.288, 0.085 - Math.abs(toe) * 0.012], [cone(0.009, 0.035, 5).rotateX(2.2), '#1d1916', s * 0.075 + toe * 0.032, -0.292, 0.13 - Math.abs(toe) * 0.012]]),
        ]),
      ],
      head: eagle ? [
        [loft([[-0.13, -0.02, 0.1, 0.105], [-0.05, 0, 0.098, 0.105], [0.02, 0.01, 0.1, 0.108], [0.075, 0.01, 0.085, 0.09], [0.115, 0, 0.045, 0.05]], 12), (at, facing) => (facing.y > 0.5 || at.z < -0.05 ? tone(BROWN, 0.85) : BROWN), 0, 0, 0],
        [loft([[0.02, 0.06, 0.062, 0.062], [0.012, 0.115, 0.044, 0.045], [0.006, 0.145, 0.03, 0.034]], 10), BROWN, 0, 0, 0],
        // Cere, then a beak that hooks down.
        [loft([[0.006, 0.12, 0.03, 0.033], [0.005, 0.155, 0.027, 0.031]], 8), '#e3b13c', 0, 0, 0],
        [loft([[0.006, 0.15, 0.027, 0.032], [-0.002, 0.185, 0.02, 0.026], [-0.025, 0.21, 0.012, 0.016], [-0.055, 0.213, 0.003, 0.004]], 8), '#2b2826', 0, 0, 0],
        ...eyes(0.072, 0.03, 0.082, 0.019, '#15100d', lens),
        ...pair((s) => [[ball(0.036, 0.9, 0.28, 1.35).rotateZ(-s * 0.25), tone(BROWN, 0.7), s * 0.07, 0.055, 0.088]]),
        ...(crest ? [-0.045, 0, 0.045].map((x) => [ball(0.07 * crest, 0.22, 0.12, 1).rotateX(0.65), WING, x, 0.09 + 0.035 * crest, -0.07 - 0.04 * crest]) : []),
      ] : [
        [loft([[-0.12, -0.02, 0.11, 0.105], [-0.05, -0.005, 0.158, 0.13], [0.02, 0, 0.17, 0.138], [0.09, -0.005, 0.145, 0.12], [0.145, -0.01, 0.075, 0.07]], 14), (at, facing) => (white && facing.z < 0.4 && cells(at.x * 18, at.y * 18)[0] < 0.17 ? bar : facing.z < -0.4 ? tone(BROWN, 0.85) : BROWN), 0, 0, 0],
        ...pair((s) => [
          [ball(0.083, 1, 1.12, 0.36).rotateY(s * 0.32), tone(PALE, 0.98), s * 0.068, 0.012, 0.112],
          [ball(0.047, 0.95, 1, 0.35).rotateY(s * 0.32), tone(PALE, 0.8), s * 0.068, 0.018, 0.13],
          [ball(0.034, 1, 1, 0.6).rotateY(s * 0.2), lens, s * 0.067, 0.02, 0.138], [ball(0.021, 1, 1, 0.6), '#0c0908', s * 0.069, 0.02, 0.152],
          [ball(0.05, 1.2, 0.3, 0.5).rotateZ(s * 0.35), tone(BROWN, white ? 0.92 : 0.72), s * 0.06, 0.088, 0.128],
          ...(tufts ? [[cone(0.036, 0.13 * tufts, 6).rotateZ(-s * 0.3).scale(1, 1, 0.6), BROWN, s * 0.115, 0.14 + 0.03 * tufts, 0.01]] : []),
        ]),
        [loft([[-0.005, 0.135, 0.017, 0.018], [-0.03, 0.168, 0.015, 0.018], [-0.06, 0.168, 0.006, 0.008]], 7), BEAK === '#e0a13c' ? '#c9a85a' : BEAK, 0, 0, 0],
      ],
    },
  });
}

// Kangaroos and their kin: up on long hind legs, with a tail to balance on.
export function hopper({ COAT, PALE, DARK = '#2b211c', size, markerAt, ears = 1, feet = 1, tuft = null, face = 1 }) {
  const root = new THREE.Object3D(), back = tone(COAT, 0.82);
  const body = bone(root, 0, 0.5, 0, [
    [loft([[-0.2, -0.13, 0.08, 0.09], [-0.14, -0.1, 0.165, 0.175], [-0.02, -0.055, 0.195, 0.2], [0.12, 0, 0.15, 0.155], [0.26, 0.05, 0.112, 0.118], [0.38, 0.08, 0.1, 0.098], [0.48, 0.09, 0.066, 0.068], [0.56, 0.09, 0.05, 0.052]], 12),
      (at, facing) => (facing.z > 0.55 ? PALE : facing.z < -0.6 ? back : COAT), 0, 0, 0],
    ...pair((s) => [[loft([[0.37, 0.09, 0.036, 0.042], [0.29, 0.14, 0.026, 0.03], [0.22, 0.2, 0.019, 0.022], [0.18, 0.25, 0.017, 0.02], [0.155, 0.275, 0.02, 0.022], [0.135, 0.285, 0.008, 0.01]], 7), (at) => (at.y < 0.18 ? DARK : COAT), s * 0.1, 0, 0]]),
  ]);
  const head = bone(body, 0, 0.56, 0.1, [
    [loft([[0.01, -0.09, 0.045, 0.05], [0.02, -0.03, 0.082, 0.088], [0.01, 0.04, 0.08, 0.084], [-0.012, 0.04 + 0.07 * face, 0.055, 0.06], [-0.03, 0.04 + 0.14 * face, 0.042, 0.044], [-0.036, 0.04 + 0.18 * face, 0.024, 0.026]], 10),
      (at, facing) => (facing.y < -0.35 || (at.y < -0.03 && at.z < 0.14) ? PALE : facing.y > 0.7 ? back : COAT), 0, 0, 0],
    [ball(0.021, 1.2, 0.85, 0.8), '#15100d', 0, -0.024, 0.045 + 0.18 * face],
    ...eyes(0.068, 0.035, 0.058, face < 0.8 ? 0.026 : 0.018, '#15100d'),
    ...pair((s) => [
      [ball(0.12 * ears, 0.34, 1, 0.2).rotateZ(-s * 0.2), COAT, s * 0.066, 0.085 + 0.085 * ears, -0.03],
      [ball(0.095 * ears, 0.3, 1, 0.16).rotateZ(-s * 0.2), '#d8a99a', s * 0.067, 0.085 + 0.085 * ears, -0.015],
    ]),
  ]);
  const legs = [-1, 1].map((s) => bone(body, s * 0.16, -0.08, -0.04, [
    [loft([[0.1, -0.02, 0.04, 0.07], [0.04, 0, 0.082, 0.135], [-0.05, 0.03, 0.084, 0.14], [-0.15, 0.03, 0.058, 0.085], [-0.22, -0.02, 0.036, 0.046], [-0.3, -0.09, 0.027, 0.031], [-0.37, -0.12, 0.028, 0.032]], 10), COAT, 0, 0, 0],
    [loft([[-0.375, -0.15, 0.02, 0.018], [-0.385, -0.09, 0.034, 0.028], [-0.395, 0.03 * feet, 0.033, 0.021], [-0.4, 0.15 * feet, 0.031, 0.018], [-0.402, 0.22 * feet, 0.012, 0.01]], 8), (at) => (at.z > 0.13 * feet ? DARK : tone(COAT, 0.9)), 0, 0, 0],
  ]));
  const tail = bone(body, 0, -0.1, -0.22, [
    [loft([[0.02, 0.1, 0.085, 0.09], [0, -0.02, 0.07, 0.075], [-0.07, -0.2, 0.046, 0.05], [-0.15, -0.4, 0.034, 0.036], [-0.22, -0.6, 0.025, 0.026], [-0.25, -0.76, 0.016, 0.016], [-0.25, -0.8, 0.005, 0.005]], 9), (at) => (tuft && at.z < -0.6 ? tuft : at.z < -0.6 ? tone(COAT, 0.7) : COAT), 0, 0, 0],
    ...(tuft ? [[ball(0.055, 0.8, 0.8, 1.9), tuft, 0, -0.25, -0.74]] : []),
  ]);
  return {
    root, size, markerAt, hop: 0.3, cadence: 0.75, fur: 0.014,
    pose({ walk, rest, down, gait, time }) {
      const hop = gait % 1, air = Math.sin(Math.PI * hop);
      const lean = mix(0.12, 0.7, Math.max(down, walk * 0.8));
      body.position.y = mix(0.5, 0.27, rest);
      body.rotation.x = mix(lean + Math.cos(Math.PI * hop) * 0.12 * walk, 1.05, rest);
      head.rotation.x = mix(-lean * 0.8 + down * (1 + Math.sin(time * 9) * 0.07), -0.75, rest);
      head.rotation.y = glance(time) * 0.8 * (1 - walk) * (1 - down) * (1 - rest);
      legs.forEach((leg) => { leg.rotation.x = -lean + mix(0, -0.75 + air * 1.35, walk) - 0.35 * rest; });
      tail.rotation.x = -lean * 0.7 + (air * 0.45 - 0.1) * walk;
    },
  };
}

// Large, heavy animals. trunk, tusks, horns, hump, mane and a long neck make them an
// elephant, a giraffe, a bison, a camel or a tapir.
export function beast({
  COAT, PALE = COAT, DARK = '#2e2822', size, markerAt, leg = 0.62, stout = 1, long = 1, neck = 0.3, up = 0.35, headSize = 1, muzzle = 1,
  trunk = 0, tusks = 0, ears = 0.1, hump = null, shoulder = 0, horns = null, HORN = '#d8cdb8', skirt = null, beard = null, patches = null, mane = null, tailTuft = DARK, tailed = true, socks = null, chest = null, browses = false, paws = false, fur = trunk ? 0 : 0.014,
}) {
  const root = new THREE.Object3D();
  const g = 0.33 * stout, r = 0.17 * headSize, back = tone(COAT, trunk ? 0.92 : 0.82);
  const plain = (at, facing) => (skirt && hump && at.y > 0.6 * g && Math.abs(at.z) < 0.16 ? hump : facing.y > 0.72 ? back : facing.y < -0.6 && !trunk ? tone(COAT, 1.15) : COAT);
  const skin = marked(plain, patches && 'patches', patches, (at, facing) => facing.y > -0.7);
  const many = patches ? 4 : 1, sides = patches ? 16 : 12;
  const spine = [[0.18 * g, -0.56 * long, 0.12 * g, 0.16 * g], [0.12 * g, -0.5 * long, 0.5 * g, 0.55 * g], [0.02 * g, -0.34 * long, 0.84 * g, 0.92 * g], [(-0.04 + shoulder * 0.2) * g, -0.08 * long, 0.88 * g, (1.02 + shoulder * 0.3) * g],
    [(0.02 + shoulder * 0.4) * g, 0.14 * long, 0.86 * g, (1 + shoulder * 0.55) * g], [(0.12 + shoulder * 0.32) * g, 0.32 * long, 0.68 * g, (0.84 + shoulder * 0.42) * g], [0.2 * g, 0.46 * long, 0.36 * g, 0.45 * g]];
  const body = bone(root, 0, leg + g * 0.75, 0, [
    [loft(dense(spine, Math.max(3, many)), sides), skin, 0, 0, 0],
    ...(hump && !skirt ? [[loft([[0.6 * g, -0.27, 0.06, 0.1], [0.98 * g, -0.17, 0.11, 0.17], [1.16 * g, -0.03, 0.115, 0.2], [0.95 * g, 0.12, 0.09, 0.16], [0.6 * g, 0.2, 0.05, 0.09]], 10), hump, 0, 0, 0]] : []),
    // Long hair that hangs almost to the knees.
    ...(skirt ? [[loft([[-0.3 * g, -0.5 * long, 0.4 * g, 0.4 * g], [-0.42 * g, -0.3 * long, 0.86 * g, 0.72 * g], [-0.5 * g, 0, 0.92 * g, 0.78 * g], [-0.42 * g, 0.28 * long, 0.82 * g, 0.75 * g], [-0.2 * g, 0.44 * long, 0.4 * g, 0.45 * g]], 14), (at, facing) => (facing.y < -0.2 ? tone(skirt, 0.75) : skirt), 0, 0, 0]] : []),
    ...(skirt ? pair((s) => Array.from({ length: 13 }, (_, i) => { const z = (-0.44 + (i / 12) * 0.84) * long, wild = rough(i, s + 4); return lock([s * g * (0.9 - Math.abs(z / long) * 0.75), (-0.42 - wild * 0.12) * g, z], [s * 0.12, -1, (wild - 0.5) * 0.3], g * (0.62 + wild * 0.4), 0.07, tone(skirt, 0.75 + wild * 0.5)); })) : []),
    ...(chest ? pair((s) => [[ball(0.03, 0.7, 2.6, 0.5).rotateZ(-s * 0.6), chest, s * 0.065, -0.02 * g, 0.475 * long]]) : []),
    ...(!tailed ? [] : [[loft([[0.12 * g, -0.54 * long, 0.024, 0.026], [-0.12, -0.58 * long, 0.016, 0.017], [-0.26, -0.59 * long, 0.013, 0.013]], 6), COAT, 0, 0, 0],
    [ball(0.034, 0.8, 1.9, 0.8), tailTuft, 0, -0.3, -0.59 * long]]),
  ]);
  const tip = [Math.sin(up) * neck, Math.cos(up) * neck]; // up, out
  const thickNeck = neck > 0.6 ? 0.62 : 1;
  const path = [[-0.05, -0.12, 0.2 * stout, 0.27 * stout], [tip[0] * 0.25, tip[1] * 0.2, 0.17 * stout * thickNeck, 0.22 * stout * thickNeck], [tip[0] * 0.6, tip[1] * 0.58, 0.125 * stout * thickNeck, 0.16 * stout * thickNeck], [tip[0], tip[1] + r * 0.15, Math.min(r * 0.8, 0.12 * stout * thickNeck), Math.min(r * 0.85, 0.14 * stout * thickNeck)]];
  const H = ([y, z, w, h]) => [tip[0] + y * r, tip[1] + z * r, w * r, h * r];
  const dome = trunk ? 1.12 : 1;
  const nose = 1.3 + 1.05 * muzzle;
  const head = bone(body, 0, 0.1, 0.4 * long, [
    [loft(dense(path, many), sides), marked(mane && !patches ? (at, facing) => (facing.y > 0.45 ? mane : COAT) : shoulder ? () => tone(COAT, 0.88) : plain, patches && 'patches', patches, undefined, (at) => at.y * 1.1), 0, 0, 0],
    [loft([[0, -0.55, 0.3, 0.35], [0.12 * dome, -0.1, 0.82, 0.9 * dome], [0.05 * dome, 0.65, 0.86, 0.92 * dome], [-0.22, 1.25, 0.62, 0.66], ...(trunk ? [[-0.38, 1.42, 0.5, 0.52], [-0.52, 1.52, 0.38, 0.4], [-0.62, 1.56, 0.2, 0.2]] : [[-0.4, 1.3 + 0.6 * muzzle, 0.52, 0.5], [-0.47, nose, 0.42, 0.38], [-0.48, nose + 0.16, 0.2, 0.2]])].map(H), 12),
      (at, facing) => (at.z > tip[1] + (1.05 + 0.5 * muzzle) * r && !trunk ? PALE : facing.y > 0.75 ? back : COAT), 0, 0, 0],
    ...(mane && patches ? [[loft([[0.02, -0.14, 0.014, 0.05], [tip[0] * 0.5, tip[1] * 0.5 - 0.1, 0.018, 0.055], [tip[0] + r * 0.6, tip[1] - r * 0.3, 0.014, 0.04]], 6), mane, 0, 0, 0]] : []),
    ...(beard ? [[loft([[tip[0] - r * 0.5, tip[1] + r * 0.9, 0.05, 0.08], [tip[0] - r * 1.3, tip[1] + r * 0.8, 0.055, 0.075], [tip[0] - r * 2.1, tip[1] + r * 0.65, 0.012, 0.015]], 8), beard, 0, 0, 0], [ball(r * 0.85, 0.95, 0.75, 0.8), beard, 0, tip[0] + r * 0.75, tip[1] + r * 0.15]] : []),
    ...pair((s) => [drawn((trunk ? [[0.35, -0.75, 1.2], [0.6, -0.6, 0.9]] : [[0, -0.8, nose + 0.1], [0.3, -0.78, nose - 0.15], [0.5, -0.7, nose - 0.65], [0.6, -0.55, nose - 1.05]]).map(([x, y, z]) => [s * r * x, tip[0] + r * y, tip[1] + r * z]), '#1d1613', 0.004)]),
    ...eyes(r * 0.8, tip[0] + r * 0.28, tip[1] + r * 0.85, 0.011 + r * 0.022, '#15100d'),
    ...pair((s) => [
      ...(trunk ? [] : [[ball(0.007 + r * 0.03, 0.8, 1.1, 0.8), '#15100d', s * r * 0.24, tip[0] - r * 0.36, tip[1] + r * (nose + 0.1)]]),
      ...(trunk ? [] : [[ball(ears, 0.95, 0.55, 0.3).rotateZ(s * 0.15), COAT, s * (r * 0.8 + ears * 0.65), tip[0] + r * 0.55, tip[1] + r * 0.05], [ball(ears * 0.7, 0.95, 0.5, 0.25).rotateZ(s * 0.15), tone(COAT, 0.6), s * (r * 0.82 + ears * 0.65), tip[0] + r * 0.55, tip[1] + r * 0.05 + ears * 0.12]]),
      ...(tusks ? [[loft([[-0.75, 1.15, 0.13, 0.13], [-1.25, 1.7, 0.12, 0.12], [-1.45, 2.25, 0.09, 0.09], [-1.35, 2.7, 0.02, 0.02]].map(([y, z, w, h]) => H([y * (0.6 + tusks), z * (0.75 + tusks * 0.6), w, h])), 8), '#efe6d2', s * r * 0.52, 0, 0]] : []),
      ...(horns === 'curved' ? [
        [horned([[0.5, 0.6, 0.35], [1.0, 0.68, 0.32], [1.5, 0.86, 0.36], [1.72, 1.32, 0.44], [1.52, 1.85, 0.46]].map(([x, y, z]) => [s * r * x, tip[0] + r * y, tip[1] + r * z]), 0.043 * headSize, 9), HORN, 0, 0, 0],
      ] : horns === 'drooping' ? [
        [horned([[0.12, 0.95, 0.45], [0.6, 0.92, 0.55], [1.02, 0.45, 0.7], [1.2, -0.25, 0.8], [1.55, -0.38, 0.95], [1.78, 0.1, 1.05]].map(([x, y, z]) => [s * r * x, tip[0] + r * y, tip[1] + r * z]), 0.056 * headSize, 9), HORN, 0, 0, 0],
      ] : horns === 'knobs' ? [[new THREE.CylinderGeometry(0.017, 0.022, 0.13, 8), COAT, s * 0.05, tip[0] + r * 1.05, tip[1] + r * 0.35], [ball(0.026), DARK, s * 0.05, tip[0] + r * 1.05 + 0.07, tip[1] + r * 0.35]] : []),
    ]),
  ]);
  const poll = [tip[0] * 0.9, tip[1] * 0.9 + 0.01], [middle, skull] = neckOf(head, tip, [tip[0] * 0.45, tip[1] * 0.45, Math.max(0.05, neck * 0.25)], [...poll, Math.max(0.04, r * 0.4)]);
  head.rotation.order = 'YXZ';
  // Hangs from the face in three joints, and reaches down to feed.
  const joints = [];
  for (let i = 0, parent = skull, at = [tip[0] - r * 0.4 - poll[0], tip[1] + r * 1.4 - poll[1]]; trunk && i < 3; i++) {
    const wide = 0.082 - i * 0.018, l = trunk / 3;
    parent = bone(parent, 0, at[0], at[1], [[loft([[0.035, 0, wide * 0.8, wide * 0.8], [0, 0, wide, wide], [-l * 0.5, 0, wide * 0.88, wide * 0.88], [-l, 0, wide * 0.77, wide * 0.77], [-l - 0.03, 0, wide * 0.5, wide * 0.5]], 10), (p) => (Math.sin(p.y * 150) > 0.7 ? tone(COAT, 0.88) : COAT), 0, 0, 0]]);
    at = [-l, 0];
    joints.push(parent);
  }
  // Wide ears that lie back along the neck, fan, and spread out as a warning.
  const fans = trunk ? [-1, 1].map((s) => bone(skull, s * r * 0.72, tip[0] + r * 0.12 - poll[0], tip[1] + r * 0.05 - poll[1], [
    [ball(ears, 0.85, 1.12, 0.1), tone(COAT, 0.95), s * ears * 0.72, -ears * 0.18, 0],
    [ball(ears * 0.62, 0.8, 1.15, 0.12), tone(COAT, 0.92), s * ears * 0.5, -ears * 0.78, 0],
  ])) : [];
  const t = 0.085 * stout, L = leg + g * 0.3, pillar = trunk ? 1 : 0.7;
  const back2 = rearOf(body, -0.08 * long, 0.2 * long), foot = t * (trunk ? 1.02 : 0.72);
  const legs = fourLegs(body, back2, {
    x: g * 0.5, y: -g * 0.45, z: 0.31 * long, size, sole: -L, lift: trunk ? 0.1 : 0.14, lying: trunk ? LYING.kneeling : paws ? LYING.bear : g > 0.3 && leg < 0.7 ? LYING.heavy : LYING.tucked,
    folds: trunk ? [FOLDS.pillarFore, FOLDS.pillarHind] : undefined, loose: [t * 0.8, t * 0.55, t * 0.35],
    parts: (front) => {
      const rear = front ? 0 : 1;
      const rings = [[0.12 + t * 1.15, 0, t * 0.12, t * 0.3], [0.12 + t * 0.9, 0, t * 0.5, t * 0.95], [0.12 + t * 0.5, 0, t * 0.78, t * 1.45], [0.12, 0, t * 0.9, t * 1.7], [-0.12 * L, 0.01, t * 1.05, t * 1.45], [-0.36 * L, 0.012 * rear, t * 0.95 * mix(1, pillar, 0.6), t * 1.08 * mix(1, pillar, 0.6)], [-0.5 * L, -0.035 * rear, t * 0.88 * pillar, t * 0.98 * pillar], [-0.58 * L, -0.03 * rear, t * 0.78 * pillar, t * 0.85 * pillar], [-0.86 * L, -0.008 * rear, t * 0.8 * pillar, t * 0.84 * pillar], [-0.94 * L, 0, foot, foot * 1.05]];
      return [
        [loft(dense(rings, many), sides > 12 ? 12 : 9), marked((at) => (socks && at.y < -0.42 * L ? socks : skirt && at.y < -0.45 * L ? PALE : COAT), patches && 'patches', patches, (at) => at.y > -0.5 * L, (at) => at.y), 0, 0, 0],
        ...(trunk ? [
          // Round, soft feet with nails.
          [loft([[-L + 0.12, 0, t * 0.86, t * 0.92], [-L + 0.055, 0.004, t * 1.02, t * 1.08], [-L + 0.016, 0.006, t * 1.08, t * 1.14], [-L, 0.004, t * 0.9, t * 0.94]], 12), COAT, 0, 0, 0],
          ...[-1.1, -0.38, 0.38, 1.1].map((a) => [ball(0.019 * stout, 1, 1.05, 0.55).rotateY(a), '#b9ab98', Math.sin(a) * t * 1.05, -L + 0.026, Math.cos(a) * t * 1.12, { hard: true }]),
        ] : paws ? [
          [ball(t * 0.95, 0.95, 0.52, 1.35), COAT, 0, -L + t * 0.46, t * 0.35, { fur: 0.6 }],
          ...[-2, -1, 0, 1, 2].map((k) => [horned([[0, 0, 0], [0, 0.004, 0.03], [0, -0.016, 0.062]], 0.008, 6), '#d8cdb4', k * t * 0.32, -L + t * 0.36, t * (1.52 - Math.abs(k) * 0.12), { hard: true }]),
        ] : [[new THREE.CylinderGeometry(foot, foot * 1.1, 0.06 * L + 0.02, 12), DARK, 0, -L + 0.03, 0]]),
      ];
    },
    fore: [[-0.16 * L, -0.01], [-0.51 * L, 0.005], [-0.9 * L, 0]], hind: trunk ? [[-0.16 * L, 0.01], [-0.5 * L, 0.01], [-0.9 * L, 0]] : [[-0.16 * L, 0.03], [-0.5 * L, -0.035], [-0.9 * L, 0]],
  });
  const stand = leg + g * 0.75;
  return {
    root, size, markerAt, hop: 0, cadence: legs.cadence, coat: trunk ? 'hide' : 'fur', fur,
    pose({ walk, run, rest, down, eat = 0, gait, time, trot = 0, sleep = 0, warn = 0 }) {
      const calm = (1 - walk) * (1 - down) * (1 - rest) * (1 - warn), at = TURN * gait, beat = Math.sin(at), asleep = rest * sleep, gallop = (trunk ? 0 : run) * walk;
      // Those with long necks look for leaves above them, and only bow to drink.
      const low = down * (browses ? 1 - eat : 1), high = browses ? down * eat : 0;
      body.position.y = mix(stand - 0.035 * L * walk + Math.cos(at * 2) * 0.012 * walk - 0.06 * L * low * (trunk ? 0 : 1), g * 0.85, rest);
      body.rotation.x = mix(beat * 0.07 * gallop + (trunk ? 0 : Math.min(0.24, 0.3 * L) * low), 0, rest);
      body.rotation.z = beat * 0.025 * walk;
      body.scale.y = 1 + Math.sin(time * 1.2) * 0.01 * (1 - walk);
      back2.rotation.x = -Math.cos(at + 0.5) * 0.12 * gallop;
      back2.rotation.y = beat * 0.05 * walk;
      const reach = trunk ? 0.14 : up + 1.15 / Math.max(0.8, neck * 1.25), bent = neck > 0.6 ? 0.68 : 0.55, nod = Math.sin(at * 2) * 0.03 * walk;
      head.rotation.x = mix(Math.sin(time * 0.7) * 0.02 + nod + (neck > 0.5 ? 0.22 * walk + 0.1 * gallop : 0) + low * reach * bent - 0.12 * high, neck > 0.5 ? mix(0.05, 0.9, sleep) : 0.25 * sleep, rest)
        // Elephants raise the head as a warning. Others lower it, with the horns to the front.
        + warn * (trunk ? -0.2 : 0.36 + Math.sin(time * 2.1) * 0.06);
      head.rotation.y = warn * Math.sin(time * 1.5) * (paws ? 0.24 : 0.07) + glance(time) * 0.3 * calm + 0.7 * asleep * (trunk ? 0 : 1);
      middle.rotation.x = mix(low * reach * (1 - bent) * 1.1 + 0.18 * high, 0.1, rest);
      skull.rotation.x = mix((neck > 0.5 ? -0.2 * walk : 0) - nod + low * (Math.sin(time * 4) * 0.03 + (neck > 0.5 ? -0.35 : 0.08)) - high * (0.42 + Math.sin(time * 5) * 0.03), neck > 0.5 ? -0.3 * sleep : 0.15 * sleep, rest) + warn * (trunk ? -0.05 : paws ? -0.1 : 0.3);
      skull.rotation.y = glance(time) * (trunk ? 0.2 : 0.5) * calm + high * Math.sin(time * 0.7) * 0.3;
      // Up to call, and down again.
      const calls = warn * (0.3 + 0.7 * Math.max(0, Math.sin(time * 0.9)) ** 0.5);
      joints.forEach((joint, i) => { joint.rotation.x = Math.sin(time * 1.1 - i * 0.8) * 0.12 * (1 - down) * (1 - calls) - 0.12 + down * [-0.15, 0.25, 0.9][i] * (0.75 + Math.sin(time * 1.6) * 0.25) - calls * [0.75, 0.6, 0.45][i]; });
      const fanned = Math.max(0, Math.sin(time * 1.3)) ** 2 * 0.32 * (1 - warn) * (1 - 0.7 * rest) + warn * (0.93 + Math.sin(time * 3.2) * 0.07);
      fans.forEach((fan, i) => { fan.rotation.y = (i ? 1 : -1) * mix(ears > 0.2 ? 0.82 : 1.0, 0.02, fanned); });
      legs.step({ walk, trot: trunk ? 0 : trot, run: trunk ? 0 : run, rest, gait });
    },
  };
}

// A tall bird that cannot fly.
export function emu() {
  const FEATHER = '#6d5a48', DARK = '#3b322b', SKIN = '#6f93a8', LEG = '#8a7a68';
  const root = new THREE.Object3D();
  const body = bone(root, 0, 0.92, 0, [
    [loft(dense([[-0.2, -0.5, 0.05, 0.05], [-0.08, -0.42, 0.16, 0.16], [0.01, -0.24, 0.245, 0.25], [0.02, -0.02, 0.255, 0.27], [0.03, 0.17, 0.19, 0.21], [0.09, 0.3, 0.1, 0.11]], 3), 14), (at, facing) => (Math.sin(at.z * 70 + at.y * 45 + Math.sin(at.x * 40)) > 0.5 || facing.y > 0.8 ? tone(FEATHER, 0.72) : FEATHER), 0, 0, 0],
    // Loose feathers that hang like hair.
    ...pair((s) => [-0.34, -0.2, -0.05, 0.1].map((z) => [ball(0.13, 0.5, 1.15, 0.8).rotateX(0.3), tone(FEATHER, 0.86), s * 0.16, -0.1, z])),
  ]);
  const neck = bone(body, 0, 0.1, 0.28, [
    [loft(dense([[-0.06, -0.06, 0.095, 0.11], [0.06, 0.02, 0.07, 0.078], [0.24, 0.06, 0.05, 0.055], [0.42, 0.09, 0.04, 0.043], [0.58, 0.11, 0.038, 0.042]], 2), 10), (at, facing) => (at.y > 0.3 && (Math.abs(facing.x) > 0.4 || facing.z > 0.4) ? SKIN : DARK), 0, 0, 0],
    [loft([[0.6, 0.06, 0.03, 0.035], [0.625, 0.11, 0.054, 0.056], [0.622, 0.17, 0.05, 0.05], [0.61, 0.215, 0.03, 0.028]], 10), (at, facing) => (facing.y > 0.3 ? DARK : SKIN), 0, 0, 0],
    [loft([[0.612, 0.2, 0.03, 0.022], [0.605, 0.27, 0.02, 0.013], [0.598, 0.32, 0.006, 0.005]], 7), '#2b2622', 0, 0, 0],
    ...eyes(0.047, 0.634, 0.165, 0.015, '#15100d', '#c8752c'),
  ]);
  const legs = [-1, 1].map((s) => bone(body, s * 0.12, -0.15, -0.04, [
    [loft([[0.06, 0, 0.06, 0.09], [-0.04, 0.01, 0.09, 0.12], [-0.17, 0.03, 0.06, 0.08], [-0.27, 0.02, 0.035, 0.04], [-0.36, -0.05, 0.028, 0.032], [-0.42, -0.06, 0.027, 0.03], [-0.56, -0.03, 0.021, 0.023], [-0.73, 0, 0.022, 0.026]], 9), (at) => (at.y > -0.2 ? FEATHER : LEG), 0, 0, 0],
    ...[-1, 0, 1].map((toe) => [ball(0.026, 0.8, 0.6, toe ? 2 : 2.8).rotateY(toe * 0.45), tone(LEG, 0.8), toe * 0.035, -0.752, 0.055 - Math.abs(toe) * 0.012]),
  ]));
  const shanks = legs.map((leg) => neckOf(leg, [-1, 0], [-0.4, -0.06, 0.05])[0]);
  return {
    root, size: 0.95, markerAt: 1.95, hop: 0.05, cadence: 0.95, fur: 0.03, coat: 'fur',
    pose({ walk, run, rest, down, gait, time }) {
      const at = TURN * gait;
      body.position.y = mix(0.92, 0.32, rest);
      body.rotation.x = 0.2 * down + 0.1 * run;
      neck.rotation.x = mix(walk * (0.12 + Math.sin(at * 2) * 0.08), 2.05 + Math.sin(time * 6) * 0.08, down);
      neck.rotation.y = glance(time) * 0.9 * (1 - walk) * (1 - down);
      legs.forEach((leg, i) => {
        const swing = at + i * Math.PI;
        const up = Math.max(0, -Math.cos(swing)) * walk;
        leg.rotation.x = mix(Math.sin(swing) * (0.5 + run * 0.3) * walk - 0.55 * up, -1.3, rest);
        shanks[i].rotation.x = mix((1.05 + run * 0.4) * up, 2.75, rest);
      });
    },
  };
}
