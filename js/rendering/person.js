import * as THREE from 'three';
import { refine, SOFT_NOISE } from './close-up.js';
import { ball, bone, loft, merge, mix, TURN } from './models.js';
import { inWeather, wetUniforms } from './wet.js';

// The glass of the lantern, with its flame inside.
const FLAME = '#ffd08a';
const SHIRT = '#d9cdb0', LEATHER = '#5f4029', STRAP = '#74583a', SOLES = '#241d18', BRASS = '#b09355', GLASS = '#22252a', LENS = '#6f97a8';
const SKIN = '#bd8660', LIPS = '#96584a', HAIR = '#38271c', EYES = '#1d1512', WHITES = '#e8e0d6';
// Two people: whoever walks, and the one who drives the jeep.
const HIKER = { jacket: '#8d7c51', seams: '#6f6140', trousers: '#51523a', boots: '#5b3c25', hat: '#5d4733', band: '#33261c', pack: '#6d6844', flap: '#5b5738', roll: '#8a5a3a' };
// The hiker at the wheel.
const OWN = { ...HIKER, grips: true };
const DRIVER = { ...HIKER, jacket: '#6b7350', seams: '#525940', trousers: '#7a6a4a', hat: '#8b7a55', band: '#4a3a28', grips: true };

// Lengths of the parts of a leg and an arm, and where they begin.
const THIGH = 0.315, SHIN = 0.3, ANKLE = 0.066, HIPS = 0.69, ARM = 0.225;
// Squares covered by one left and one right step, walking and running.
const STRIDE = [1.3, 2.3];

const both = (make) => [-1, 1].flatMap(make);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const rod = (r, long, sides = 8) => new THREE.CylinderGeometry(r, r, long, sides);
// Something soft that is filled: a box whose sides bulge.
function padded(w, h, d, soft = 0.22) {
  const made = new THREE.BoxGeometry(w, h, d, 4, 4, 3), at = made.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i) / (w / 2), y = at.getY(i) / (h / 2), z = at.getZ(i) / (d / 2);
    const pull = (a, b) => 1 - soft * (a * a + b * b) * 0.5;
    at.setXYZ(i, (x * pull(y, z) * w) / 2, (y * pull(x, z) * h) / 2, (z * pull(x, y) * d) / 2);
  }
  return made;
}
// The brim of a felt hat: turned up at the sides, and down in front and behind.
function brim(inner, outer, sides = 28) {
  const rim = (a, r, y) => [Math.sin(a) * r * 0.95, y + 0.03 * ((r - inner) / (outer - inner)) ** 1.5 * (Math.abs(Math.sin(a)) ** 2 * 1.35 - 0.5), Math.cos(a) * r * 1.06];
  const faces = [], reach = [inner, (inner * 2 + outer) / 3, (inner + outer * 2) / 3, outer];
  for (let k = 0; k < sides; k++) {
    const a = (k / sides) * TURN, b = ((k + 1) / sides) * TURN;
    for (let i = 0; i < 3; i++) for (const [y, up] of [[0.004, 1], [-0.004, 0]]) {
      const p = rim(a, reach[i], y), q = rim(b, reach[i], y), r = rim(a, reach[i + 1], y), s = rim(b, reach[i + 1], y);
      faces.push(...(up ? [p, r, q, q, r, s] : [p, q, r, q, s, r]));
    }
    const [p, q, r, s] = [rim(a, outer, 0.004), rim(b, outer, 0.004), rim(a, outer, -0.004), rim(b, outer, -0.004)];
    faces.push(p, r, q, q, r, s);
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(faces.flat(), 3));
}

// Fingers, a little bent, and a thumb. s: 1 for a left hand and -1 for a right one.
const straight = (s) => [
  ...[-1.5, -0.5, 0.5, 1.5].map((k) => [loft([[-0.236, 0, 0.0085, 0.0085], [-0.264, 0.0, 0.0085, 0.008], [-0.286, 0, 0.0075, 0.007], [-0.298 + Math.abs(k - 0.5) * 0.004, 0, 0.005, 0.0045]].map(([y, z, w, h], i) => [y, z + 0.0095 + k * 0.0168 * (1 - i * 0.05), w, h]), 7).rotateZ(0), SKIN, -s * 0.002, 0, 0]),
  [loft([[-0.195, 0.03, 0.009, 0.01], [-0.218, 0.05, 0.01, 0.01], [-0.244, 0.057, 0.0085, 0.008], [-0.256, 0.057, 0.005, 0.005]], 7), SKIN, -s * 0.008, 0, 0],
];
// The same around the rim of a steering wheel, which runs through RIM along the hand's z.
const RIM = { x: 0.03, y: -0.226, thick: 0.012, wide: 0.155 };
const bent = (points, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((at) => new THREE.Vector3(...at))), 12, r, 7);
const closed = (s) => [-1.5, -0.5, 0.5, 1.5].flatMap((k) => {
  const z = 0.0095 + k * 0.0172, around = RIM.thick + 0.0088, end = 3.7 - Math.abs(k - 0.5) * 0.25;
  const path = [0.15, 0.75, 1.4, 2.1, 2.9, end].map((a) => [-s * (RIM.x - around * Math.cos(a)), RIM.y - around * Math.sin(a), z]);
  return [[bent(path, 0.0083), SKIN, 0, 0, 0], [ball(0.0083), SKIN, ...path.at(-1)]];
}).concat([[bent([[-s * 0.006, -0.192, 0.026], [-s * 0.014, -0.199, 0.046], [-s * 0.027, -0.2045, 0.062], [-s * 0.036, -0.206, 0.072]], 0.0095), SKIN, 0, 0, 0], [ball(0.0095), SKIN, -s * 0.036, -0.206, 0.072]]);

// Someone with a hat and a backpack, as tall as the eyes of someone on foot need. Faces +Z,
// with the ground at y = 0.
function build({ jacket: JACKET, seams: SEAMS, trousers: TROUSERS, boots: BOOTS, hat: FELT, band: BAND, pack: PACK, flap: FLAP, roll: ROLL, grips: GRIPS = false }) {
  const root = new THREE.Object3D();
  root.rotation.order = 'YXZ';
  const hips = bone(root, 0, HIPS, 0, [
    [loft([[0.09, 0, 0.112, 0.082], [0.03, 0, 0.126, 0.096], [-0.03, -0.004, 0.13, 0.102], [-0.075, -0.002, 0.118, 0.094], [-0.11, 0, 0.082, 0.07]], 12), TROUSERS, 0, 0, 0],
  ]);
  const chest = bone(hips, 0, 0.08, 0, [
    // A field jacket: loose below the belt, wide at the shoulders.
    [loft([[-0.145, 0, 0.144, 0.112], [-0.09, 0, 0.142, 0.11], [-0.04, 0, 0.129, 0.099], [0.0, 0, 0.12, 0.091], [0.05, 0.002, 0.124, 0.094], [0.14, 0.006, 0.139, 0.103], [0.23, 0.006, 0.152, 0.104], [0.3, 0.001, 0.157, 0.096], [0.35, -0.004, 0.132, 0.082], [0.385, -0.006, 0.086, 0.064], [0.41, -0.005, 0.055, 0.05]], 14), (at) => (at.z > 0.03 && Math.abs(at.x) < 0.008 ? SEAMS : at.y < -0.125 ? SEAMS : JACKET), 0, 0, 0],
    [loft([[0.018, 0, 0.128, 0.099], [-0.018, 0, 0.13, 0.1]], 14), LEATHER, 0, 0, 0],
    [box(0.034, 0.034, 0.012), BRASS, 0, 0, 0.1],
    // A collar that is turned down, and the shirt inside it.
    [loft([[0.372, 0.0, 0.078, 0.066], [0.4, -0.004, 0.066, 0.06], [0.428, -0.01, 0.058, 0.054]], 12), SEAMS, 0, 0, 0],
    [loft([[0.385, 0.012, 0.045, 0.046], [0.432, 0.004, 0.046, 0.045]], 10), SHIRT, 0, 0, 0],
    // Pockets with flaps, and straps on the shoulders.
    ...both((s) => [
      [padded(0.07, 0.07, 0.022), JACKET, s * 0.066, 0.205, 0.098],
      [padded(0.076, 0.026, 0.026), SEAMS, s * 0.066, 0.243, 0.098],
      [padded(0.08, 0.075, 0.026), JACKET, s * 0.082, -0.085, 0.095],
      [padded(0.086, 0.024, 0.03), SEAMS, s * 0.082, -0.048, 0.093],
      [box(0.075, 0.008, 0.034), SEAMS, s * 0.115, 0.363, -0.004],
    ]),
  ]);
  // The canvas backpack, with everything that hangs on it.
  const pack = bone(chest, 0, 0, 0, [
    [padded(0.262, 0.31, 0.155, 0.2), PACK, 0, 0.17, -0.19],
    // The lid, and the pocket below it.
    [padded(0.275, 0.075, 0.18, 0.3), FLAP, 0, 0.335, -0.186],
    [padded(0.272, 0.1, 0.018, 0.1), FLAP, 0, 0.29, -0.275],
    [padded(0.17, 0.13, 0.06, 0.25), PACK, 0, 0.1, -0.285],
    [padded(0.178, 0.045, 0.066, 0.2), FLAP, 0, 0.153, -0.286],
    ...both((s) => [
      [padded(0.06, 0.16, 0.105, 0.3), PACK, s * 0.15, 0.115, -0.19],
      [padded(0.066, 0.04, 0.11, 0.25), FLAP, s * 0.15, 0.19, -0.19],
      // Straps with buckles, over the lid and around the shoulders.
      [box(0.02, 0.2, 0.008), STRAP, s * 0.072, 0.245, -0.29],
      [box(0.03, 0.026, 0.012), BRASS, s * 0.072, 0.2, -0.294],
      [box(0.018, 0.05, 0.008), STRAP, s * 0.05, 0.12, -0.322],
      [padded(0.042, 0.25, 0.022, 0.1), STRAP, s * 0.1, 0.245, 0.106],
      [padded(0.042, 0.022, 0.23, 0.1), STRAP, s * 0.1, 0.372, -0.008],
      [box(0.02, 0.018, 0.2), STRAP, s * 0.137, 0.1, -0.02],
      [box(0.034, 0.026, 0.01), BRASS, s * 0.1, 0.17, 0.118],
    ]),
    // A blanket, rolled up and strapped on top.
    [rod(0.05, 0.31, 12).rotateZ(Math.PI / 2), ROLL, 0, 0.415, -0.185],
    ...both((s) => [[rod(0.033, 0.314, 10).rotateZ(Math.PI / 2), SEAMS, 0, 0.415, -0.185], [rod(0.0535, 0.018, 12).rotateZ(Math.PI / 2), STRAP, s * 0.085, 0.415, -0.185]]),
    // A tin cup on a hook.
    [new THREE.CylinderGeometry(0.03, 0.026, 0.05, 12), '#8d9294', 0.13, 0.005, -0.25],
  ]);
  const head = bone(chest, 0, 0.415, 0, [
    [loft([[-0.03, -0.004, 0.044, 0.044], [0.02, 0.0, 0.04, 0.041], [0.06, 0.004, 0.04, 0.043]], 10), SKIN, 0, 0, 0],
    // Jaw, cheeks, brow and the back of the head.
    [loft([[0.028, 0.04, 0.026, 0.028], [0.045, 0.028, 0.048, 0.054], [0.075, 0.014, 0.062, 0.073], [0.11, 0.008, 0.069, 0.083], [0.145, 0.004, 0.072, 0.087], [0.18, 0.0, 0.071, 0.085], [0.215, -0.004, 0.056, 0.066], [0.235, -0.006, 0.03, 0.036]], 14), (at) => (at.z < -0.014 || at.y > 0.182 || (Math.abs(at.x) > 0.06 && at.z < 0.022 && at.y > 0.105) ? HAIR : SKIN), 0, 0, 0],
    // Nose, mouth and ears.
    [loft([[0.142, 0.083, 0.007, 0.006], [0.118, 0.094, 0.01, 0.01], [0.101, 0.096, 0.015, 0.011], [0.093, 0.088, 0.01, 0.006]], 8), SKIN, 0, 0, 0],
    [padded(0.034, 0.009, 0.01, 0.4), LIPS, 0, 0.073, 0.083],
    ...both((s) => [
      [ball(0.0115, 1.15, 0.85, 0.6), WHITES, s * 0.029, 0.136, 0.0795],
      [ball(0.0068, 1, 1, 0.6), EYES, s * 0.029, 0.136, 0.0852],
      [padded(0.031, 0.007, 0.01, 0.4), HAIR, s * 0.03, 0.156, 0.086],
      [padded(0.03, 0.006, 0.01, 0.4), SKIN, s * 0.029, 0.1465, 0.0845],
      [ball(0.021, 0.42, 1.05, 0.75), SKIN, s * 0.074, 0.12, -0.002],
    ]),
    // A felt hat, pinched in front, with a leather band.
    [brim(0.078, 0.158).rotateX(-0.05), FELT, 0, 0.18, -0.004],
    [loft([[0.176, 0, 0.084, 0.095], [0.215, 0, 0.081, 0.092], [0.255, -0.004, 0.073, 0.085], [0.282, -0.008, 0.06, 0.074], [0.292, -0.012, 0.036, 0.052], [0.284, -0.014, 0.016, 0.03]], 16).rotateX(-0.05), FELT, 0, 0, 0],
    [loft([[0.181, 0, 0.0865, 0.0975], [0.206, 0, 0.085, 0.096]], 16).rotateX(-0.05), BAND, 0, 0, 0],
  ]);
  // Binoculars: on the chest, and at the eyes while watching an animal.
  const glasses = () => both((s) => [
    [new THREE.CylinderGeometry(0.018, 0.026, 0.085, 12).rotateX(Math.PI / 2), GLASS, s * 0.029, 0, 0],
    [rod(0.0275, 0.014, 12).rotateX(Math.PI / 2), GLASS, s * 0.029, 0, 0.038],
    [rod(0.021, 0.004, 12).rotateX(Math.PI / 2), LENS, s * 0.029, 0, 0.0445],
    [rod(0.017, 0.022, 10).rotateX(Math.PI / 2), SOLES, s * 0.029, 0, -0.05],
  ]).concat([[rod(0.009, 0.06, 8).rotateX(Math.PI / 2), GLASS, 0, 0.006, 0], [box(0.04, 0.01, 0.03), GLASS, 0, 0.006, 0.008]]);
  const hung = bone(chest, 0, 0.13, 0.138, glasses());
  hung.rotation.x = 1.2;
  const raised = bone(head, 0, 0.134, 0.14, glasses());

  const arms = [-1, 1].map((s) => {
    const upper = bone(chest, s * 0.158, 0.335, 0, [
      [loft([[0.038, 0, 0.03, 0.034], [0.018, 0, 0.049, 0.053], [-0.02, 0, 0.054, 0.058], [-0.08, 0, 0.05, 0.053], [-0.14, 0.002, 0.045, 0.049], [-0.19, 0, 0.046, 0.049], [-ARM - 0.02, 0, 0.041, 0.044]], 12), JACKET, 0, 0, 0],
    ]);
    const lower = bone(upper, 0, -ARM, 0, [
      [loft([[0.025, 0, 0.038, 0.04], [-0.01, 0, 0.044, 0.046], [-0.06, 0, 0.041, 0.043], [-0.12, 0, 0.036, 0.038], [-0.155, 0, 0.037, 0.039]], 12), JACKET, 0, 0, 0],
      [loft([[-0.145, 0, 0.0385, 0.0405], [-0.178, 0, 0.0375, 0.0395]], 12), SEAMS, 0, 0, 0],
      [loft([[-0.17, 0.002, 0.021, 0.024], [-0.19, 0.002, 0.02, 0.026], [-0.21, 0.005, 0.019, 0.035], [-0.236, 0.009, 0.017, 0.037], [-0.246, 0.01, 0.013, 0.032]], 10), SKIN, 0, 0, 0],
      ...(GRIPS ? closed(s) : straight(s)),
    ]);
    return { s, upper, lower };
  });
  const legs = [-1, 1].map((s) => {
    const thigh = bone(hips, s * 0.066, -0.04, 0, [
      [loft([[0.035, 0, 0.056, 0.076], [-0.02, 0, 0.067, 0.084], [-0.08, 0.002, 0.067, 0.079], [-0.15, 0.003, 0.061, 0.071], [-0.22, 0.004, 0.056, 0.064], [-0.28, 0.005, 0.053, 0.06], [-THIGH - 0.02, 0.004, 0.049, 0.056]], 12), TROUSERS, 0, 0, 0],
      // A pocket on the side.
      [padded(0.024, 0.095, 0.085, 0.2), TROUSERS, s * 0.062, -0.17, 0.004],
      [padded(0.028, 0.026, 0.09, 0.2), SEAMS, s * 0.063, -0.125, 0.004],
    ]);
    const shin = bone(thigh, 0, -THIGH, 0, [
      [loft([[0.028, 0.004, 0.046, 0.054], [-0.02, 0, 0.052, 0.059], [-0.07, -0.006, 0.052, 0.061], [-0.13, -0.005, 0.049, 0.057], [-0.175, -0.002, 0.051, 0.057], [-0.196, 0, 0.044, 0.05]], 12), TROUSERS, 0, 0, 0],
      // The boot: a padded rim, the shaft, and laces in front.
      [loft([[-0.168, 0, 0.047, 0.053], [-0.186, 0, 0.0525, 0.0585], [-0.2, 0, 0.048, 0.054]], 12), STRAP, 0, 0, 0],
      [loft([[-0.185, 0, 0.046, 0.052], [-0.24, 0.001, 0.044, 0.051], [-SHIN - 0.02, 0.004, 0.043, 0.054]], 12), BOOTS, 0, 0, 0],
      ...[0, 1, 2, 3].map((i) => [box(0.036, 0.0055, 0.008), SHIRT, 0, -0.215 - i * 0.02, 0.0525 + i * 0.0014]),
    ]);
    const foot = bone(shin, 0, -SHIN, 0, [
      [loft([[-0.014, -0.066, 0.026, 0.026], [-0.012, -0.05, 0.039, 0.042], [-0.008, -0.01, 0.043, 0.05], [-0.015, 0.035, 0.046, 0.042], [-0.024, 0.075, 0.049, 0.034], [-0.029, 0.112, 0.045, 0.029], [-0.036, 0.142, 0.028, 0.02]], 12), BOOTS, 0, 0, 0],
      // Treads below, with a heel.
      [padded(0.094, 0.018, 0.215, 0.12), SOLES, 0, -ANKLE + 0.011, 0.038],
      [padded(0.088, 0.018, 0.07, 0.1), SOLES, 0, -ANKLE + 0.007, -0.035],
      ...[0, 1].map((i) => [box(0.034, 0.005, 0.008), SHIRT, 0, 0.03 - i * 0.012, 0.045 + i * 0.024]),
    ]);
    return { s, thigh, shin, foot };
  });
  // A lantern, hanging from its handle.
  const lantern = bone(root, 0, 0, 0, lamp());
  return { root, hips, chest, head, pack, hung, raised, arms, legs, lantern };
}
function lamp() {
  return [
    [new THREE.TorusGeometry(0.036, 0.0032, 6, 18, Math.PI), BRASS, 0, -0.036, 0],
    [loft([[-0.03, 0, 0.007, 0.007], [-0.036, 0, 0.012, 0.012], [-0.042, 0, 0.018, 0.018], [-0.05, 0, 0.037, 0.037], [-0.056, 0, 0.039, 0.039]], 16), BRASS, 0, 0, 0],
    [loft([[-0.054, 0, 0.021, 0.021], [-0.066, 0, 0.028, 0.028], [-0.082, 0, 0.031, 0.031], [-0.098, 0, 0.028, 0.028], [-0.108, 0, 0.022, 0.022]], 16), FLAME, 0, 0, 0],
    ...[0, 1, 2, 3].map((i) => [rod(0.0024, 0.056, 6), BRASS, Math.cos(i * 1.571 + 0.785) * 0.035, -0.082, Math.sin(i * 1.571 + 0.785) * 0.035]),
    [loft([[-0.106, 0, 0.038, 0.038], [-0.112, 0, 0.041, 0.041], [-0.134, 0, 0.041, 0.041], [-0.14, 0, 0.036, 0.036]], 16), BRASS, 0, 0, 0],
  ];
}

// What each thing is made of, by its colour: 0 skin and metal, 1 cloth, 2 leather.
const SMOOTH = new Set([SKIN, LIPS, EYES, WHITES, GLASS, LENS, BRASS, '#8d9294']), HIDE = new Set([LEATHER, STRAP, SOLES, HIKER.boots, HIKER.band, DRIVER.band]);
const known = [...SMOOTH, ...HIDE].map((hex) => ({ paint: new THREE.Color(hex), stuff: SMOOTH.has(hex) ? 0 : 2 }));
const flame = new THREE.Color(FLAME);
function dress(geometry) {
  const { color } = geometry.attributes, list = new Float32Array(color.count);
  for (let i = 0; i < color.count; i++) {
    const found = known.find(({ paint }) => Math.abs(paint.r - color.getX(i)) + Math.abs(paint.g - color.getY(i)) + Math.abs(paint.b - color.getZ(i)) < 0.004);
    list[i] = found ? found.stuff : 1;
    if (Math.abs(flame.r - color.getX(i)) + Math.abs(flame.g - color.getY(i)) + Math.abs(flame.b - color.getZ(i)) < 0.004) list[i] = 3;
  }
  return geometry.setAttribute('stuff', new THREE.BufferAttribute(list, 1));
}

// Cloth with a weave and folds, worn leather, and skin.
export function clothes() {
  const material = inWeather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })), air = material.onBeforeCompile;
  material.onBeforeCompile = (shader) => {
    air(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float stuff;\nattribute float shine;\nvarying float vStuff;\nvarying float vShine;\nvarying vec3 vSpot;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStuff = stuff;\nvShine = shine;\nvSpot = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vStuff;
        varying float vShine;
        varying vec3 vSpot;
        float folds = 0.0;
        ${SOFT_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float cloth = 1.0 - min(1.0, abs(vStuff - 1.0)), hide = smoothstep(1.4, 1.6, vStuff) * step(vStuff, 2.5), close = 1.0 - smoothstep(0.002, 0.007, fwidth(vSpot.x) + fwidth(vSpot.y) + fwidth(vSpot.z));
        // Creases run across the limbs and the body.
        vec3 bent = vSpot + 0.03 * soft(vSpot * 9.0);
        float crease = soft(bent * vec3(11.0, 34.0, 11.0) + 3.0) * 0.65 + soft(bent * vec3(26.0, 48.0, 26.0)) * 0.35;
        float weave = 0.5 + 0.25 * (sin(vSpot.y * 1300.0) + sin((vSpot.x + vSpot.z) * 1300.0));
        float worn = soft(vSpot * 23.0), grit = soft(vSpot * 160.0);
        folds = crease * cloth * 0.9 + (hide * (0.25 * grit + 0.35 * worn)) * 0.6;
        diffuseColor.rgb *= mix(1.0, (0.72 + 0.5 * crease) * mix(1.0, 0.86 + 0.28 * weave, close) * (0.9 + 0.2 * soft(vSpot * 5.0)), cloth);
        diffuseColor.rgb *= mix(1.0, 0.7 + 0.45 * worn + 0.2 * grit, hide);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(0.62, 0.96, cloth), 0.55, hide);\nroughnessFactor = mix(roughnessFactor, 0.15, vShine);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += step(2.5, vStuff) * vec3(2.6, 1.55, 0.6) * min(1.0, lampOn) * lampRound;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 across = dFdx(-vViewPosition), down = dFdy(-vViewPosition), r1 = cross(down, normal), r2 = cross(normal, across);
        float size = dot(across, r1);
        normal = normalize(abs(size) * normal - sign(size) * (dFdx(folds) * r1 + dFdy(folds) * r2) * 0.014);`);
  };
  material.customProgramCacheKey = () => 'clothes';
  return material;
}

// The same lantern by itself, hanging from its handle.
export const lanternShape = () => dress(refine(merge(lamp()), 1));

const ease = (from, to, dt, speed) => from + (to - from) * (1 - Math.exp(-dt * speed));

// A person seen from outside: whoever walks in the Human Forest View, or drives its jeep.
// own: whoever walks, but with their hands on the wheel of the jeep.
export function createPerson({ driver = false, own = false } = {}) {
  const rig = build(own ? OWN : driver ? DRIVER : HIKER), { root, hips, chest, head, pack, hung, raised, arms, legs, lantern } = rig;
  const group = new THREE.Group();
  group.visible = false;
  const material = clothes();
  const parts = [];
  // Rounded off when they are first seen.
  function prepare() {
    root.traverse((node) => {
      if (!node.userData.geometry) return;
      const mesh = new THREE.InstancedMesh(dress(refine(node.userData.geometry, 1)), material, 1);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      group.add(mesh);
      parts.push({ node, mesh });
    });
  }
  // How far they are into each thing they do, from 0 to 1, and the count of their strides.
  const does = { walk: 0, run: 0, air: 0, wade: 0, watch: 0, crouch: 0, sit: 0, lamp: 0, swim: 0, glide: 0, crawl: 0 };
  let gait = 0, paddles = 0, time = 0, drop = 0, heading = null, lean = 0;

  // An arm that ends at a place on the rim of the wheel, whatever the elbow has to do for that.
  // Turns keep the hand between two places; further on, the rim slides through it.
  const T = Array.from({ length: 9 }, () => new THREE.Vector3()), turnsA = new THREE.Matrix4(), turnsB = new THREE.Matrix4(), chestIn = new THREE.Matrix4(), first = new THREE.Quaternion();
  const REACH = Math.hypot(RIM.x, RIM.y);
  function steer(arm, { rim, turned }) {
    const { s } = arm, a = 0.38 + s * Math.max(-0.5, Math.min(0.5, turned));
    hold(arm, rim, [s * Math.cos(a) * RIM.wide, Math.sin(a) * RIM.wide, 0], [-s * Math.sin(a), Math.cos(a), 0]);
  }
  // at, thumb: a place on a thing, and the way the thumb points there.
  function hold({ s, upper, lower }, thing, at, thumb) {
    const [place, up, along, pole, elbow, u, v, w, spot] = T;
    chestIn.copy(chest.matrixWorld).invert().multiply(thing.matrixWorld);
    place.set(...at).applyMatrix4(chestIn);
    up.set(...thumb).transformDirection(chestIn);
    along.subVectors(place, upper.position);
    const far = Math.min(along.length(), (ARM + REACH) * 0.998), out = (ARM * ARM - REACH * REACH + far * far) / (2 * far);
    along.normalize();
    pole.set(s * 0.55, -1, -0.25).addScaledVector(along, -pole.dot(along)).normalize();
    elbow.copy(along).multiplyScalar(out).addScaledVector(pole, Math.sqrt(Math.max(0, ARM * ARM - out * out)));
    spot.copy(along).multiplyScalar(far).sub(elbow).normalize();
    // The upper arm points at the elbow, with its front to where the lower one goes.
    u.copy(elbow).normalize().negate();
    w.copy(spot).addScaledVector(u, -spot.dot(u)).normalize();
    v.crossVectors(u, w);
    upper.quaternion.setFromRotationMatrix(turnsA.makeBasis(v, u, w));
    // The lower one points at the rim, with the thumb along it.
    w.copy(up).addScaledVector(spot, -up.dot(spot)).normalize();
    turnsA.makeBasis(spot, w, v.crossVectors(spot, w));
    u.set(-s * RIM.x, RIM.y, 0).normalize();
    w.set(0, 0, 1);
    turnsB.makeBasis(u, w, v.crossVectors(u, w)).transpose();
    lower.quaternion.setFromRotationMatrix(turnsA.multiply(turnsB)).premultiply(first.copy(upper.quaternion).invert());
  }

  // Swimming: arms and legs that push the water away together, or one after the other in a hurry,
  // and that only keep the head up where there is nowhere to go.
  const NECK = 1.17, to = new THREE.Vector3();
  let lying = 0, roll = 0;
  const part = (from, until, at) => { const t = Math.min(1, Math.max(0, (at - from) / (until - from))); return t * t * (3 - 2 * t); };
  function stroke(much) {
    const { glide, crawl } = does, at = paddles % 1, beat = paddles * TURN;
    lying = mix(0.22, mix(1.2, 1.42, crawl), glide);
    roll = Math.sin(beat) * 0.28 * crawl * glide;
    // Reaching out, sweeping aside and back under the chest.
    const out = part(0.02, 0.34, at) * (1 - part(0.5, 0.78, at)), tuck = part(0.34, 0.52, at) * (1 - part(0.62, 0.92, at));
    const bent = part(0.45, 0.72, at) * (1 - part(0.74, 0.86, at)), kick = part(0.72, 0.84, at) * (1 - part(0.86, 1, at));
    const set = (node, x, y, z) => { node.rotation.x = mix(node.rotation.x, x, much); node.rotation.y = mix(node.rotation.y, y, much); node.rotation.z = mix(node.rotation.z, z, much); };
    arms.forEach(({ s, upper, lower }) => {
      const turn = beat + (s > 0 ? Math.PI : 0), over = Math.max(0, Math.sin(turn)), scull = Math.sin(time * 2.6 + s) * 0.28;
      const frog = [-2.85 + 1.25 * out + 0.95 * tuck, 0, s * (0.08 + 1.15 * out * (1 - tuck * 0.7))], free = [Math.atan2(Math.sin(turn), Math.cos(turn)), 0, s * (0.12 + 0.3 * over)], rest = [-0.75, 0, s * (0.85 + scull)];
      const mixed = [0, 1, 2].map((k) => mix(rest[k], mix(frog[k], free[k], crawl), glide));
      set(upper, ...mixed);
      // Folded in under the chest, not up into the air.
      set(lower, mix(-0.75, mix(-0.12 - 0.35 * tuck, -0.15 - 1.2 * over, crawl), glide), 0, -s * 1.55 * tuck * (1 - crawl) * glide);
    });
    legs.forEach(({ s, thigh, shin, foot }) => {
      const flutter = Math.sin(beat * 3 + (s > 0 ? Math.PI : 0)), tread = Math.sin(time * 2.9 + (s > 0 ? Math.PI : 0));
      const mixed = (rest, frog, free) => mix(rest, mix(frog, free, crawl), glide);
      set(thigh, mixed(-0.45 - 0.35 * tread, -1.05 * bent, flutter * 0.2), 0, s * mixed(0.12, 0.6 * bent + 0.45 * kick, 0.03));
      set(shin, mixed(0.8 + 0.4 * tread, 1.75 * bent + 0.06, 0.12 + 0.18 * Math.max(0, -flutter)), 0, 0);
      set(foot, mixed(0.35, 0.9 - 0.9 * bent, 0.9), 0, 0);
    });
    chest.rotation.set(mix(chest.rotation.x, mix(0.02, -0.12, glide), much), 0, 0);
    hips.rotation.set(0, 0, 0);
    hips.position.y = mix(hips.position.y, HIPS, much);
  }

  // The lantern hangs from the hand and sways with every step. Its flame is never quite still.
  const grip = new THREE.Vector3();
  function shine(lamp, watch, night, beat, walk) {
    const { lampAt, lampOn, lampRound } = wetUniforms, held = lamp > 0.05 && watch < 0.6;
    lantern.scale.setScalar(held ? 1.25 : 0.0001);
    const { lower } = arms[0];
    root.worldToLocal(grip.set(RIM.x * 0.6, RIM.y + 0.012, 0.01).applyMatrix4(lower.matrixWorld));
    lantern.position.copy(grip);
    lantern.rotation.set(Math.sin(beat * 2) * 0.13 * walk + Math.sin(time * 1.1) * 0.02, 0, Math.sin(beat) * 0.1 * walk);
    lantern.updateMatrixWorld(true);
    if (lamp < 0.01) { if (lampRound.value) lampOn.value = 0; return; }
    lampRound.value = 1;
    lampAt.value.set(0, -0.08, 0).applyMatrix4(lantern.matrixWorld);
    if (!held) lampAt.value.copy(grip).applyMatrix4(root.matrixWorld);
    lampOn.value = lamp * (0.12 + 0.88 * night) * 2.1 * (1 + 0.05 * Math.sin(time * 9.3) + 0.04 * Math.sin(time * 23.7 + Math.sin(time * 5)));
  }

  // body: where the feet are, which way it faces, how fast it goes and what it does. look: where the head turns.
  // seat: an object to sit in, such as the seat of a jeep. wheel: what a driver holds, and how far it is turned.
  function update({ x, h, z, facing, speed, far, running, grounded, wet, watching, crouched, seated, yaw, tilt, seat = null, wheel = null, paddle = null, swims = false, level = 0, headless = false, lit = false, night = 0 }, dt) {
    if (!parts.length) prepare();
    time += dt;
    const goal = { walk: Math.min(1, speed / 1.2), run: running ? Math.min(1, speed / 3) : 0, air: grounded ? 0 : 1, wade: wet ? 1 : 0, watch: watching && speed < 0.3 && grounded ? 1 : 0, crouch: crouched && !seated ? 1 : 0, sit: seated ? 1 : 0 };
    goal.lamp = lit && !seat && !swims ? 1 : 0;
    // Afloat, stretched out while they swim somewhere, and with their arms over the water when in a hurry.
    Object.assign(goal, swims ? { swim: 1, walk: 0, run: 0, air: 0, wade: 0, watch: 0, crouch: 0, glide: Math.min(1, speed / 0.5), crawl: running ? 1 : 0 } : { swim: 0, glide: 0, crawl: 0 });
    for (const key of Object.keys(does)) does[key] = seat && key === 'sit' ? 1 : ease(does[key], goal[key], dt, key === 'air' ? 14 : key === 'swim' || key === 'glide' ? 4 : 8);
    const { walk, run, air, wade, watch, crouch, sit, lamp, swim } = does;
    gait += far / mix(...STRIDE, run);
    paddles += dt * mix(0.75, mix(0.85, 1.15, does.crawl), does.glide);
    const turned = heading === null ? 0 : Math.atan2(Math.sin(facing - heading), Math.cos(facing - heading));
    heading = facing;
    if (dt > 0) lean = ease(lean, Math.max(-1, Math.min(1, turned / dt / 5)) * (0.04 + 0.1 * run) * walk, dt, 7);

    const idle = 1 - walk, beat = TURN * gait, still = Math.sin(time * 0.5) * idle * (1 - air) * (1 - sit);
    const reach = mix(0.5, 0.7, run) * walk * (1 - air), lift = mix(0.85, 1.65, run) * walk * (1 - air);
    let tallest = 0;
    legs.forEach(({ s, thigh, shin, foot }) => {
      const at = beat + (s > 0 ? Math.PI : 0), swing = Math.max(0, Math.cos(at));
      const up = Math.sin(at) * reach + run * walk * 0.16 + swing * walk * 0.12 + air * (s > 0 ? 0.75 : 0.2) + s * still * 0.025 + crouch * 0.95 + sit * 1.42;
      const knee = 0.05 + swing ** 1.3 * lift + Math.max(0, -Math.sin(at)) * 0.18 * walk + air * (s > 0 ? 1.15 : 0.6) + 0.03 * Math.max(0, s * still) + crouch * 1.6 + sit * (paddle ? 0.5 : seat ? 0.95 : 1.4);
      thigh.rotation.set(-up, 0, s * (0.035 * idle + (seat ? 0.06 : 0)));
      shin.rotation.x = knee;
      // Flat on the ground, and pointing down behind.
      foot.rotation.x = (up - knee) * (1 - 0.55 * swing * walk) + 0.35 * air;
      tallest = Math.max(tallest, 0.04 + Math.cos(up) * THIGH + Math.cos(up - knee) * SHIN + ANKLE);
    });
    // Whichever foot is lower stands on the ground. Runners leave it between their steps.
    const hop = run * walk * (1 - air) * 0.05 * Math.abs(Math.cos(beat));
    drop = tallest;
    hips.position.set(Math.sin(beat) * 0.012 * walk + still * 0.012, drop + hop, 0);
    hips.rotation.set(0, -Math.sin(beat) * 0.1 * walk, Math.sin(beat) * 0.03 * walk);
    const breath = Math.sin(time * mix(1.7, 4, run)) * 0.012;
    chest.rotation.set(0.03 + 0.05 * walk + 0.15 * run * walk + 0.1 * air + breath + crouch * 0.42 + (paddle ? 0.1 + paddle.much * (0.08 + 0.2 * paddle.reach) : seat ? -0.13 : 0), (paddle ? paddle.side * paddle.much * (0.28 - 0.5 * paddle.reach) : 0) + Math.sin(beat) * (0.17 + 0.1 * run) * walk, -Math.sin(beat) * 0.03 * walk - still * 0.01);

    arms.forEach(({ s, upper, lower }) => {
      const at = beat + (s > 0 ? Math.PI : 0), swing = Math.sin(at) * mix(0.42, 0.75, run) * walk;
      const bend = mix(mix(0.22, 0.34, walk), 1.5, run * walk);
      if (wheel || paddle) return;
      const free = 1 - watch, lap = seat ? 1 : 0;
      upper.rotation.set(
        free * (swing - run * walk * -0.12 - 0.5 * air - wade * 0.25 + breath - lap * 0.42) - watch * 1.42,
        -s * watch * 0.55,
        s * free * (0.09 + 0.06 * run + 0.75 * air + 0.55 * wade) + s * watch * 0.12,
      );
      lower.rotation.set(-(free * (bend + air * 0.4 + wade * 0.5 + lap * 0.75) + watch * 1.86), 0, -s * watch * 0.12 - s * free * lap * 0.25);
      // The right hand holds up the lantern.
      if (s > 0 || lamp < 0.01) return;
      const much = lamp * free;
      upper.rotation.x = mix(upper.rotation.x, -0.5 + swing * 0.12, much);
      upper.rotation.z = mix(upper.rotation.z, -0.2, much);
      lower.rotation.x = mix(lower.rotation.x, -1.0 - 0.1 * run, much);
    });
    if (swim > 0.01) stroke(swim);
    // The head follows the eyes as far as a neck can turn.
    const side = Math.atan2(Math.sin(facing - yaw), Math.cos(facing - yaw)), sees = Math.abs(side) > 2.1 ? 0 : Math.max(-1.05, Math.min(1.05, side));
    head.rotation.y = ease(head.rotation.y, sees * 0.85 - chest.rotation.y - hips.rotation.y + idle * (1 - watch) * Math.sin(time * 0.37) * 0.1, dt, 8);
    head.rotation.x = ease(head.rotation.x, -Math.max(-0.5, Math.min(0.35, tilt)) * 0.6 - chest.rotation.x * 0.7 - swim * lying * 0.78, dt, 8);
    raised.scale.setScalar(watch > 0.6 ? 1 : 0.0001);
    hung.scale.setScalar(watch > 0.6 || driver ? 0.0001 : 1);
    // Through their own eyes, a head would only be in the way.
    head.scale.setScalar(headless ? 0.0001 : 1);
    // Nobody sits in a car with a pack on their back.
    pack.scale.setScalar(seat || driver || swim > 0.5 ? 0.0001 : 1);
    if (swim > 0.5) hung.scale.setScalar(0.0001);

    if (seat) {
      seat.updateWorldMatrix(true, false);
      seat.matrixWorld.decompose(root.position, root.quaternion, root.scale);
    } else {
      root.position.set(x, h, z);
      root.rotation.set(swim * lying, Math.PI - facing, lean + swim * roll);
      if (swim > 0.01) {
        // The neck stays at the surface, and the body hangs or lies behind it.
        const bob = Math.sin(paddles * TURN * (does.crawl > 0.5 ? 2 : 1)) * 0.018, back = NECK * Math.sin(lying);
        to.set(x - Math.sin(facing) * back, level + mix(0.035, 0.0, does.glide) + bob - NECK * Math.cos(lying), z + Math.cos(facing) * back);
        root.position.lerp(to, swim);
      }
    }
    root.updateMatrixWorld(true);
    if (!driver) shine(lamp, watch, night, beat, walk);
    if (wheel) {
      for (const arm of arms) steer(arm, wheel);
      chest.updateMatrixWorld(true);
    }
    if (paddle) {
      // One hand on the grip, the other further down on the side of the blade.
      for (const arm of arms) hold(arm, paddle.object, [0, -0.015 - 0.43 * (0.5 + 0.5 * arm.s * paddle.side), 0], [0, 1, 0]);
      chest.updateMatrixWorld(true);
    }
    for (const { node, mesh } of parts) {
      mesh.setMatrixAt(0, node.matrixWorld);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  return {
    group,
    update,
    get gait() { return gait; },
    // Unseen through their own eyes, except for their shadow.
    show(seen) { material.colorWrite = material.depthWrite = seen; },
  };
}
