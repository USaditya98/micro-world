import * as THREE from 'three';
import { dense } from './native-bodies.js';
import { ball, canine, cone, deer, drawn, duck, goat, loft, owl, rabbit, squirrel } from './models.js';

// The eight animals of the home forest. Their bodies are drawn as one skin over a spine,
// with fur that is darker along the back and paler underneath.
// Rings are [y, z, half width, half height], in the space of the bone they hang on.

export const furOf = ({ coat, back, pale, under = -0.45 }) => (at, facing) => (facing.y < under ? pale : facing.y > 0.72 ? back : coat);
export const pair = (make) => [-1, 1].flatMap(make);
export const eyes = (x, y, z, r, dark, iris) => pair((s) => (iris
  ? [[ball(r), iris, s * x, y, z, { eye: 'ball' }], [ball(r * 0.6), dark, s * (x + r * 0.42), y + 0.002, z + r * 0.62, { eye: 'pupil' }]]
  : [[ball(r), dark, s * x, y, z, { eye: 'ball' }]]));
// Every second and third number of a ring stretched, for a longer leg.
export const taller = (rings, by) => rings.map(([y, z, w, h]) => [y * by, z, w, h]);

// Rounds off the top of a leg, so it runs into the body without an edge.
export const shoulder = ([[y, z, w, h], ...rest]) => [[y + h * 0.75, z, w * 0.2, h * 0.3], [y + h * 0.4, z, w * 0.72, h * 0.8], [y, z, w, h], ...rest];

// An upright ear: a thin shell, open to the front, with a paler hollow. wide: half its foot. high: to its tip.
export const pointed = (s, x, y, z, wide, high, { coat, pale, tips = coat }) => [
  [loft([[-0.02, 0, wide * 0.8, 0.034], [high * 0.18, 0, wide, 0.03], [high * 0.42, -0.004, wide * 0.84, 0.021], [high * 0.68, -0.01, wide * 0.55, 0.014], [high * 0.88, -0.014, wide * 0.27, 0.009], [high, -0.016, 0.004, 0.004]], 10).rotateY(s * 0.35).rotateZ(-s * 0.16),
    (at, facing) => (at.y - y > high * 0.72 ? tips : coat), s * x, y, z, { sheet: true, fur: 0.5 }],
  [loft([[0.004, 0.016, wide * 0.5, 0.02], [high * 0.2, 0.017, wide * 0.72, 0.017], [high * 0.42, 0.01, wide * 0.58, 0.013], [high * 0.64, 0, wide * 0.32, 0.007], [high * 0.78, -0.007, 0.004, 0.004]], 8).rotateY(s * 0.35).rotateZ(-s * 0.16),
    pale, s * x, y, z, { sheet: true, fur: 0.4 }],
];

export function dog({ coat, back, pale, dark, leg, chest, tip, iris, longer = 1, heavy = 1, snout = 1, ear = 1, tips = dark, brush = 1, saddled = false, options }) {
  const wide = Math.min(1.5, ear), lift = 0.095 + 0.09 * ear;
  const plain = furOf({ coat, back, pale });
  const fur = saddled ? (at, facing) => (at.y > 0.03 && at.z > -0.36 && facing.y > -0.1 ? back : plain(at, facing)) : plain;
  const sock = longer * -0.15;
  const legFur = (at) => (at.y < sock ? leg : coat);
  const paw = [[-0.335, 0.012, 0.034, 0.044], [-0.36, 0.02, 0.035, 0.05]];
  const fore = [[0.07, 0, 0.055, 0.085], [-0.07, 0, 0.046, 0.06], [-0.18, 0, 0.032, 0.036], [-0.3, 0, 0.026, 0.028], ...paw];
  const hind = [[0.09, 0, 0.06, 0.12], [-0.05, 0.015, 0.054, 0.09], [-0.16, -0.025, 0.035, 0.045], [-0.215, -0.055, 0.026, 0.034], [-0.305, -0.03, 0.025, 0.027], ...paw.map(([y, z, w, h]) => [y, z - 0.02, w, h])];
  return canine({
    longer,
    ...options,
    build: {
      body: [
        [loft([[0.04, -0.43, 0.04, 0.05], [0.03, -0.37, 0.11, 0.12], [0.01, -0.25, 0.145, 0.165], [0.01, -0.09, 0.128, 0.145], [-0.005, 0.07, 0.14, 0.17], [0, 0.2, 0.15, 0.195], [0.04, 0.32, 0.128, 0.18], [0.11, 0.41, 0.1, 0.135], [0.18, 0.47, 0.07, 0.09]].map(([y, z, w, h]) => [y, z, w * heavy, h * heavy])),
          (at, facing) => (at.z > 0.24 && facing.y < 0.45 && at.y < 0.17 ? chest : fur(at, facing)), 0, 0, 0],
      ],
      head: [
        [loft([[0.03, -0.12, 0.07, 0.07], [0.035, -0.05, 0.13, 0.115], [0.03, 0.04, 0.137, 0.118], [0.012, 0.115, 0.092, 0.084], [-0.012, 0.165, 0.054, 0.052], [-0.022, 0.165 + 0.1 * snout, 0.04, 0.038], [-0.026, 0.165 + 0.17 * snout, 0.024, 0.024]]),
          (at, facing) => (at.y < 0.002 || facing.y < -0.3 ? pale : facing.y > 0.75 ? back : coat), 0, 0, 0],
        [ball(0.021, 1.15, 0.85, 0.8), dark, 0, -0.012, 0.165 + 0.172 * snout],
        ...pair((s) => [drawn([[0, -0.05, 0.165 + 0.16 * snout], [s * 0.022, -0.045, 0.165 + 0.13 * snout], [s * 0.038, -0.036, 0.165 + 0.05 * snout], [s * 0.055, -0.026, 0.135]], '#1d1412')]),
        ...pair((s) => [
          ...pointed(s, 0.09 + 0.02 * (ear - 1), 0.075, -0.03, 0.062 * wide, 0.205 * ear, { coat, pale, tips }),
          [ball(0.062, 1, 0.95, 1.1), chest, s * 0.088, -0.03, 0.02, { fur: 1.6 }],
        ]),
        ...eyes(0.08, 0.055, 0.118, 0.022, '#15100d', iris ?? '#8a5a24'),
      ],
      tail: [[loft([[0, 0.03, 0.03, 0.035], [0, -0.08, 0.05, 0.055], [-0.012, -0.22, 0.088, 0.092], [-0.02, -0.37, 0.095, 0.098], [-0.015, -0.5, 0.068, 0.07], [0, -0.61, 0.014, 0.014]].map(([y, z, w, h]) => [y, z * (0.6 + 0.4 * brush), w * brush, h * brush])), (at, facing) => (at.z < -0.45 * (0.6 + 0.4 * brush) ? tip : facing.y > 0.72 ? back : coat), 0, 0, 0]],
      leg: (front) => [[loft(shoulder(taller(front ? fore : hind, longer))), legFur, 0, 0, 0]],
    },
  });
}

const fox = () => dog({
  coat: '#d3622a', back: '#b04a1f', pale: '#f8ead8', dark: '#2a1c18', leg: '#33241f', chest: '#fbf1e2', tip: '#fbf1e2',
  options: { size: 0.65, markerAt: 0.95 },
});

const wolf = () => dog({
  coat: '#80858a', back: '#54585f', pale: '#d3cfc6', dark: '#2a2b30', leg: '#a19f99', chest: '#bdbcb7', tip: '#3c3f45', iris: '#ead779',
  longer: 1.28, heavy: 1.08, snout: 1.12, options: { size: 1 },
});

// Hoofed legs: a strong thigh, a knee or hock, and a thin shank.
// marks: a finer skin with a paint of its own.
export const hoofed = (rings, coat, low, dark, at, foot, marks = null) => [
  marks ? [loft(dense(shoulder(rings), marks.times), 10), marks.paint, 0, 0, 0] : [loft(shoulder(rings)), (p) => (p.y < at ? low : coat), 0, 0, 0],
  [new THREE.CylinderGeometry(foot * 0.85, foot * 1.1, 0.07, 6), dark, 0, rings.at(-1)[0] - 0.025, rings.at(-1)[1]],
];

const COAT = '#a5683e', DARK = '#2e211b';
const stag = () => {
  const fur = furOf({ coat: COAT, back: '#83502e', pale: '#efdcc0', under: -0.55 });
  return deer({
    size: 1.15, markerAt: 2.3,
    horns: 'stag',
    build: {
      body: [
        [loft([[0.07, -0.47, 0.04, 0.05], [0.06, -0.41, 0.12, 0.13], [0.03, -0.29, 0.168, 0.19], [0, -0.12, 0.158, 0.185], [-0.015, 0.06, 0.165, 0.205], [0.01, 0.22, 0.16, 0.215], [0.05, 0.34, 0.125, 0.18], [0.1, 0.42, 0.07, 0.1]]),
          (at, facing) => (at.z < -0.4 ? '#efdcc0' : fur(at, facing)), 0, 0, 0],
        [ball(0.055, 0.8, 1.5, 0.7), '#f6ead6', 0, 0.04, -0.47],
      ],
      neck: [
        [loft([[-0.08, -0.07, 0.11, 0.17], [0.06, -0.01, 0.09, 0.13], [0.2, 0.05, 0.068, 0.094], [0.34, 0.1, 0.056, 0.072], [0.45, 0.14, 0.04, 0.05]]), (at, facing) => (facing.z > 0.75 && at.y > 0.18 ? '#d9b48c' : COAT), 0, 0, 0],
        [loft([[0.46, 0.05, 0.045, 0.045], [0.46, 0.11, 0.077, 0.08], [0.45, 0.19, 0.075, 0.075], [0.425, 0.27, 0.052, 0.055], [0.4, 0.35, 0.041, 0.043], [0.39, 0.4, 0.028, 0.03]]), (at, facing) => (facing.y < -0.35 ? '#efdcc0' : at.z > 0.33 ? '#c99b70' : facing.y > 0.7 ? '#83502e' : COAT), 0, 0, 0],
        [ball(0.022, 1.15, 0.9, 0.7), DARK, 0, 0.4, 0.405],
        ...pair((s) => [drawn([[0, 0.366, 0.4], [s * 0.022, 0.37, 0.37], [s * 0.034, 0.378, 0.32]], '#2a1a14', 0.003)]),
        ...eyes(0.069, 0.468, 0.185, 0.021, '#120c0a'),
        ...pair((s) => [[ball(0.1, 1.15, 0.5, 0.3).rotateZ(s * 0.35), COAT, s * 0.155, 0.51, 0.09], [ball(0.07, 1.15, 0.45, 0.25).rotateZ(s * 0.35), '#efdcc0', s * 0.158, 0.508, 0.108]]),
      ],
      leg: (front) => hoofed(front
        ? [[0.09, 0, 0.06, 0.11], [-0.08, 0, 0.046, 0.066], [-0.27, 0, 0.028, 0.033], [-0.32, 0.005, 0.031, 0.036], [-0.38, 0, 0.022, 0.025], [-0.56, 0, 0.02, 0.022], [-0.61, 0.01, 0.027, 0.031]]
        : [[0.11, 0, 0.07, 0.15], [-0.06, 0.015, 0.062, 0.105], [-0.22, -0.025, 0.034, 0.046], [-0.3, -0.06, 0.027, 0.038], [-0.37, -0.055, 0.022, 0.026], [-0.55, -0.025, 0.021, 0.023], [-0.61, -0.01, 0.027, 0.031]],
      COAT, '#8a5733', DARK, -0.3, 0.036),
    },
  });
};

const mountainGoat = () => {
  const WOOL = '#f1ece2', SHADE = '#d6cdbc', HOOF = '#3a332d';
  const fur = furOf({ coat: WOOL, back: '#e4dccd', pale: SHADE });
  return goat({
    COAT: WOOL, HORN: '#4b4139', horn: 1.3,
    build: {
      body: [
        [loft([[0.09, -0.45, 0.05, 0.06], [0.06, -0.39, 0.14, 0.16], [0.02, -0.27, 0.198, 0.225], [-0.02, -0.09, 0.2, 0.24], [-0.02, 0.09, 0.2, 0.25], [0.04, 0.23, 0.185, 0.25], [0.1, 0.35, 0.13, 0.185], [0.14, 0.42, 0.07, 0.1]]), fur, 0, 0, 0],
        [ball(0.045, 0.8, 1.5, 0.8), SHADE, 0, 0.1, -0.455, { fur: 1.6 }],
      ],
      neck: [
        [loft([[-0.07, -0.06, 0.13, 0.19], [0.05, 0, 0.112, 0.155], [0.17, 0.05, 0.088, 0.115], [0.29, 0.1, 0.06, 0.075]]), WOOL, 0, 0, 0],
        [loft([[0.31, 0.02, 0.045, 0.045], [0.315, 0.08, 0.083, 0.088], [0.302, 0.16, 0.08, 0.083], [0.277, 0.25, 0.057, 0.062], [0.256, 0.33, 0.047, 0.05], [0.25, 0.375, 0.032, 0.034]]), (at, facing) => (at.z > 0.31 || facing.y < -0.5 ? SHADE : WOOL), 0, 0, 0],
        [ball(0.018, 1.4, 0.8, 0.8), HOOF, 0, 0.262, 0.378],
        ...pair((s) => [drawn([[0, 0.228, 0.375], [s * 0.028, 0.23, 0.34], [s * 0.042, 0.238, 0.29]], '#4b4139', 0.003)]),
        [loft([[0.235, 0.27, 0.03, 0.035], [0.16, 0.275, 0.026, 0.03], [0.08, 0.27, 0.015, 0.018], [0.03, 0.262, 0.004, 0.005]], 8), SHADE, 0, 0, 0, { fur: 1.3 }],
        ...eyes(0.074, 0.325, 0.16, 0.019, '#1b1410', '#b98a3c'),
        ...pair((s) => [[ball(0.08, 1.2, 0.45, 0.32).rotateZ(-s * 0.15), WOOL, s * 0.145, 0.34, 0.07]]),
      ],
      leg: (front) => hoofed(front
        ? [[0.1, 0, 0.085, 0.12], [-0.08, 0, 0.074, 0.088], [-0.21, 0, 0.05, 0.055], [-0.26, 0.005, 0.042, 0.047], [-0.38, 0, 0.033, 0.036], [-0.43, 0.005, 0.039, 0.044]]
        : [[0.12, 0, 0.09, 0.15], [-0.06, 0.01, 0.08, 0.115], [-0.18, -0.02, 0.05, 0.062], [-0.24, -0.045, 0.039, 0.048], [-0.38, -0.02, 0.033, 0.036], [-0.43, -0.01, 0.039, 0.044]],
      WOOL, SHADE, HOOF, -0.24, 0.048),
    },
  });
};

const cottontail = () => {
  const FUR = '#c0966c', PALE = '#f6ead9', EYE = '#2b211c';
  return rabbit({
    FUR, size: 0.4, markerAt: 0.75,
    build: {
      body: [
        [loft([[0.2, -0.37, 0.05, 0.05], [0.22, -0.31, 0.14, 0.14], [0.26, -0.18, 0.185, 0.205], [0.275, -0.04, 0.172, 0.195], [0.28, 0.09, 0.145, 0.165], [0.32, 0.19, 0.118, 0.14], [0.4, 0.26, 0.075, 0.09]]),
          (at, facing) => (facing.y < -0.35 || (facing.z > 0.35 && at.y < 0.36) ? PALE : facing.y > 0.72 ? '#a37b54' : FUR), 0, 0, 0],
        [ball(0.09), '#fffaf0', 0, 0.3, -0.39],
        ...pair((s) => [
          [ball(0.14, 0.5, 1, 1.2), FUR, s * 0.15, 0.19, -0.16, { limb: 'hind' }],
          [loft([[0.045, -0.2, 0.035, 0.035], [0.04, -0.08, 0.042, 0.038], [0.035, 0.05, 0.036, 0.03], [0.03, 0.09, 0.015, 0.015]]), PALE, s * 0.15, 0, 0, { limb: 'foot' }],
          [loft([[0.27, 0.15, 0.05, 0.06], [0.14, 0.2, 0.038, 0.042], [0.055, 0.22, 0.034, 0.036], [0.026, 0.235, 0.036, 0.046], [0.004, 0.245, 0.022, 0.03]]), (at) => (at.y < 0.09 ? PALE : FUR), s * 0.08, 0, 0, { limb: 'fore' }],
        ]),
      ],
      head: [
        [loft([[0.04, -0.12, 0.06, 0.06], [0.055, -0.05, 0.112, 0.115], [0.05, 0.04, 0.118, 0.12], [0.028, 0.12, 0.09, 0.092], [0.008, 0.18, 0.056, 0.058], [0, 0.21, 0.025, 0.027]]), (at, facing) => (at.y < 0 || facing.y < -0.4 || at.z > 0.165 ? PALE : facing.y > 0.75 ? '#a37b54' : FUR), 0, 0, 0],
        [ball(0.02, 1.2, 0.8, 0.8), '#dc9b92', 0, 0.022, 0.21],
        ...eyes(0.1, 0.07, 0.075, 0.026, EYE),
      ],
    },
  });
};

const redSquirrel = () => {
  const FUR = '#b95c26', BACK = '#97481c', PALE = '#f5e6d2', EYE = '#2b1d16';
  return squirrel({
    FUR, size: 0.38, markerAt: 0.68,
    build: {
      body: [
        [loft([[-0.04, -0.21, 0.045, 0.05], [-0.015, -0.16, 0.095, 0.105], [0, -0.05, 0.12, 0.135], [0.015, 0.05, 0.102, 0.12], [0.06, 0.13, 0.08, 0.09], [0.12, 0.19, 0.05, 0.06]]), (at, facing) => (facing.y < -0.3 || (facing.z > 0.4 && at.y < 0.1) ? PALE : facing.y > 0.72 ? BACK : FUR), 0, 0, 0],
        ...pair((s) => [
          [ball(0.088, 0.6, 1, 1.15), FUR, s * 0.1, -0.075, -0.09, { limb: 'hind' }],
          [loft([[-0.175, -0.13, 0.022, 0.02], [-0.18, -0.05, 0.028, 0.02], [-0.182, 0.02, 0.022, 0.016]]), BACK, s * 0.1, 0, 0, { limb: 'foot' }],
          [loft([[0.02, 0.09, 0.034, 0.04], [-0.08, 0.13, 0.024, 0.027], [-0.16, 0.14, 0.02, 0.022], [-0.182, 0.152, 0.023, 0.03], [-0.198, 0.16, 0.013, 0.018]]), FUR, s * 0.062, 0, 0, { limb: 'fore' }],
        ]),
      ],
      head: [
        [loft([[0, -0.08, 0.045, 0.045], [0.012, -0.02, 0.086, 0.088], [0.008, 0.05, 0.082, 0.082], [-0.012, 0.11, 0.052, 0.053], [-0.024, 0.15, 0.026, 0.027]]), (at, facing) => (at.y < -0.022 || facing.y < -0.4 ? PALE : facing.y > 0.75 ? BACK : FUR), 0, 0, 0],
        [ball(0.014), EYE, 0, -0.018, 0.156],
        ...eyes(0.072, 0.028, 0.062, 0.02, EYE),
        ...pair((s) => [[cone(0.034, 0.1).scale(1, 1, 0.6), FUR, s * 0.055, 0.115, -0.02], [cone(0.015, 0.075).scale(1, 1, 0.6), BACK, s * 0.057, 0.175, -0.024]]),
      ],
      // Up behind the back, then over and outwards at the tip.
      tail: [[loft([[-0.01, 0.02, 0.035, 0.035], [0.04, -0.06, 0.058, 0.06], [0.15, -0.115, 0.08, 0.09], [0.28, -0.115, 0.092, 0.108], [0.4, -0.1, 0.092, 0.108], [0.5, -0.14, 0.08, 0.09], [0.53, -0.23, 0.06, 0.065], [0.49, -0.3, 0.02, 0.02]]), (at) => (at.z < -0.225 ? PALE : at.z < -0.15 ? BACK : FUR), 0, 0, 0]],
    },
  });
};

const mallard = () => {
  const BODY = '#8f7359', GREEN = '#1f7a4a', BREAST = '#6f4029', BILL = '#e8a52c', EYE = '#1e1a18';
  return duck({
    BODY, WING: '#75593f',
    build: {
      body: [[loft([[0.12, -0.4, 0.02, 0.012], [0.07, -0.31, 0.065, 0.04], [0.025, -0.21, 0.122, 0.09], [0, -0.06, 0.16, 0.13], [0, 0.07, 0.152, 0.132], [0.03, 0.17, 0.112, 0.112], [0.08, 0.24, 0.06, 0.07]]),
        (at, facing) => (at.z < -0.33 ? '#efe9dc' : at.z < -0.25 ? '#2c2a2b' : at.z > 0.1 ? BREAST : facing.y > 0.7 ? '#6b5039' : BODY), 0, 0, 0]],
      head: [
        [loft([[-0.05, -0.03, 0.058, 0.07], [0.03, 0, 0.046, 0.052], [0.045, 0, 0.046, 0.05], [0.12, 0.005, 0.042, 0.046], [0.2, 0.01, 0.045, 0.05]]), (at) => (at.y < 0.01 ? BREAST : at.y < 0.05 ? '#f3efe4' : GREEN), 0, 0, 0],
        [loft([[0.2, -0.075, 0.035, 0.035], [0.21, -0.02, 0.07, 0.073], [0.205, 0.05, 0.068, 0.068], [0.187, 0.105, 0.036, 0.036]]), (at, facing) => (facing.y > 0.6 ? '#2c955b' : GREEN), 0, 0, 0],
        [loft([[0.183, 0.085, 0.03, 0.026], [0.172, 0.15, 0.034, 0.014], [0.168, 0.2, 0.034, 0.01], [0.166, 0.22, 0.018, 0.006]]), BILL, 0, 0, 0],
        ...eyes(0.061, 0.222, 0.055, 0.014, EYE),
      ],
    },
  });
};

const hornedOwl = () => {
  const BROWN = '#8a6a50', WING = '#67503f', PALE = '#ead9bd';
  return owl({
    BROWN, WING, PALE, EYES: '#f0c23a', tufts: 1.35,
    build: {
      body: [
        // A pale breast, barred with brown.
        [loft([[-0.27, -0.03, 0.06, 0.06], [-0.21, -0.01, 0.13, 0.12], [-0.13, 0.005, 0.168, 0.15], [-0.05, 0.01, 0.182, 0.163], [0.03, 0.01, 0.182, 0.162], [0.11, 0.005, 0.17, 0.152], [0.2, 0, 0.145, 0.132], [0.29, 0, 0.11, 0.11]], 10),
          (at, facing) => (facing.z < 0.35 ? (facing.z < -0.5 ? WING : BROWN) : Math.round((at.y + 0.27) / 0.045) % 3 ? PALE : '#a9845f'), 0, 0, 0],
        [loft([[-0.1, -0.13, 0.08, 0.03], [-0.24, -0.19, 0.085, 0.022], [-0.33, -0.23, 0.07, 0.012]]), WING, 0, 0, 0],
        ...pair((s) => [-1, 0, 1].map((toe) => [ball(0.026, 0.8, 0.6, 1.7), '#d9a441', s * 0.07 + toe * 0.028, -0.283, 0.07 - Math.abs(toe) * 0.012])),
      ],
    },
  });
};

// The step and hop in models.js suit a body of this size. Smaller ones take more and lower
// steps over the same ground, so their feet do not slide.
const paced = (make, from) => () => {
  const model = make();
  if (!model.hop) return model;
  return Object.assign(model, { cadence: (model.cadence * from) / model.size, hop: (model.hop * model.size) / from });
};

export const MODELS = {
  rabbit: paced(cottontail, 0.55), deer: paced(stag, 0.95), fox: paced(fox, 0.8), owl: hornedOwl,
  squirrel: paced(redSquirrel, 0.62), duck: paced(mallard, 0.75), goat: mountainGoat, wolf: paced(wolf, 1.12),
};
