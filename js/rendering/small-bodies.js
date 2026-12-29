import * as THREE from 'three';
import { ball, bone, cone, glance, loft, mix, TURN } from './models.js';
import { eyes, pair } from './home-models.js';
import { climberOfTrees, dense, tone } from './native-bodies.js';

// Bodies for the animals that no relative at home looks like: birds of the trees, snakes,
// monitors and frogs, and climbers with a mane or a skin to glide on.
// Rings are [y, z, half width, half height], in the space of the bone they hang on.

const EYE = '#15100d';

// Hornbills, parakeets, barbets, thrushes and pigeons.
// bill: length, thickness, how far its tip hooks down, and the size of a casque on top.
export function perchingBird({
  COAT, WING = COAT, BELLY = COAT, HEAD = COAT, NECK = HEAD, TAIL = WING, FEET = '#5a5048', IRIS = '#8a4a24', SKIN = null, BILL = '#3a3430', TIP = BILL,
  bill = [0.12, 0.03, 0.02, 0], CASQUE = BILL, tail = 0.3, BAND = null, BAR = null, crest = 0, plump = 1, neck = 1, up = 0.55, size, markerAt = 1,
}) {
  const root = new THREE.Object3D();
  const body = bone(root, 0, 0.27, 0, [
    [loft(dense([[0, -0.27, 0.035, 0.035], [0, -0.18, 0.1 * plump, 0.095 * plump], [-0.005, -0.04, 0.14 * plump, 0.145 * plump], [0.005, 0.08, 0.13 * plump, 0.135 * plump], [0.035, 0.17, 0.09, 0.095], [0.07, 0.21 + 0.03 * neck, 0.062, 0.066]], 2), 12),
      (at, facing) => (at.z > 0.13 ? NECK : facing.y < -0.15 ? BELLY : COAT), 0, 0, 0],
  ]);
  const [long, thick, hook, casque] = bill, y = 0.028, z = 0.03 * neck;
  const head = bone(body, 0, 0.075 + 0.045 * neck, 0.2 + 0.035 * neck, [
    ...(neck > 1.2 ? [[loft([[-0.07, -0.05, 0.07, 0.075], [-0.02, -0.01, 0.062, 0.064], [0.02, 0.01, 0.07, 0.07]], 10), NECK, 0, 0, 0]] : []),
    [loft([[y, z - 0.09, 0.03, 0.032], [y + 0.012, z - 0.05, 0.074, 0.075], [y + 0.01, z + 0.01, 0.082, 0.08], [y - 0.002, z + 0.065, 0.055, 0.055], [y - 0.008, z + 0.09, 0.03, 0.032]], 12), (at, facing) => (at.y < y - 0.045 ? NECK : facing.y > 0.7 ? tone(HEAD, 0.88) : HEAD), 0, 0, 0],
    // The bill bends down along its length.
    [loft([[y - 0.004, z + 0.06, thick * 0.95, thick * 1.1], [y, z + 0.075 + long * 0.35, thick * 0.78, thick], [y - hook * 0.4, z + 0.075 + long * 0.72, thick * 0.5, thick * 0.66], [y - hook, z + 0.075 + long, 0.005, 0.006]], 8), (at) => (at.z > z + 0.075 + long * 0.62 ? TIP : BILL), 0, 0, 0],
    ...(casque ? [[loft([[y + thick + 0.035, z - 0.005, 0.03 * casque, 0.03 * casque], [y + thick + 0.05, z + 0.06, 0.04 * casque, 0.036 * casque], [y + thick * 0.9 + 0.036, z + 0.075 + long * 0.42, 0.03 * casque, 0.024 * casque], [y + thick * 0.8 + 0.012, z + 0.075 + long * 0.56, 0.01, 0.008]], 8), (at) => (at.z > z + 0.07 + long * 0.36 && casque < 0.9 ? TIP : CASQUE), 0, 0, 0]] : []),
    ...(SKIN ? pair((s) => [[ball(0.034, 0.5, 0.85, 1.1), SKIN, s * 0.062, y + 0.012, z + 0.035]]) : []),
    ...eyes(0.074, y + 0.018, z + 0.035, 0.014, EYE, IRIS),
    ...(crest ? [-0.03, 0, 0.03].map((x) => [ball(0.06 * crest, 0.3, 0.3, 1).rotateX(0.5), tone(HEAD, 0.85), x, y + 0.075, z - 0.075]) : []),
  ]);
  const fan = bone(body, 0, 0, -0.23, [
    [loft(dense([[0, 0.05, 0.035, 0.026], [-0.004, -tail * 0.35, 0.05, 0.014], [-0.01, -tail * 0.8, 0.056, 0.01], [-0.012, -tail, 0.03, 0.005]], 3), 8), (at) => (BAND && at.z < -tail * 0.58 && at.z > -tail * 0.82 ? BAND : TAIL), 0, 0, 0],
  ]);
  const feet = bone(root, 0, 0, 0, pair((s) => [
    [new THREE.CylinderGeometry(0.012, 0.013, 0.14, 5), FEET, s * 0.05, 0.08, 0],
    ...[-1, 0, 1].map((toe) => [ball(0.014, 0.7, 0.6, 2.4).rotateY(toe * 0.5), FEET, s * 0.05 + toe * 0.018, 0.01, 0.028]),
  ]));
  const wings = [-1, 1].map((s) => {
    const wing = bone(body, s * 0.105 * plump, 0.045, 0.06, [
      [loft(dense([[0, -0.02, 0.075, 0.03], [0.005, 0.12, 0.11, 0.024], [0, 0.27, 0.1, 0.016], [-0.005, 0.4, 0.07, 0.01], [-0.008, 0.48, 0.02, 0.005]], 2), 8).rotateY(s * Math.PI / 2), (at) => (BAR && Math.abs(at.x) > 0.17 && Math.abs(at.x) < 0.235 ? BAR : Math.abs(at.x) > 0.3 ? tone(WING, 0.78) : WING), 0, 0, -0.02],
    ]);
    wing.rotation.order = 'YXZ';
    return wing;
  });
  return {
    root, size, markerAt, hop: 0.12, cadence: 1.4,
    pose({ walk, fly, rest, eat, time }) {
      const calm = (1 - fly) * (1 - rest) * (1 - eat);
      const flap = Math.sin(time * 13) * 0.75, still = 1 - fly;
      body.position.y = mix(mix(0.27, 0.21, rest), 0.27, fly);
      body.rotation.x = mix(mix(-up, 0.25 + Math.sin(time * 5) * 0.12, eat), 0.04, fly);
      head.rotation.x = mix(mix(up * 0.85, 0.35, eat), 0, fly) + 0.25 * rest * still;
      head.rotation.y = glance(time * 1.8) * 0.9 * calm + 0.9 * rest * still;
      fan.rotation.x = mix(up * 0.35 + Math.sin(time * 1.7) * 0.05, -0.05, fly);
      fan.scale.x = 1 + fly * 0.9;
      feet.scale.setScalar(Math.max(0.05, 1 - fly));
      feet.position.y = 0.25 * fly;
      wings.forEach((wing, i) => {
        const s = i ? 1 : -1;
        wing.rotation.set(mix(1.25, 0, fly), s * mix(1.5, 0.12, fly), s * flap * fly);
        wing.scale.set(mix(0.72, 1.15, fly), 1, mix(0.8, 1.1, fly));
      });
      body.position.y += walk * still * 0.02;
    },
  };
}

// A row of short pieces, laid along a line that bends as the snake moves, or coiled at rest.
// skin(t, around, facing): the colour at a share of the way from head to tail, and around the
// body from -1 to 1. raised: how high the front stands up. hood: how wide it spreads.
export function serpent({ skin, BELLY = '#d9cfae', HEAD, IRIS = '#c98a2c', long = 2, thick = 0.05, wideHead = 1, raised = 0, hood = 0, size = 1, markerAt = 0.6, pieces = 14 }) {
  const root = new THREE.Object3D(), step = long / pieces;
  const girth = (t) => thick * (t < 0.06 ? 0.72 + t * 3 : t < 0.5 ? 0.9 + 0.2 * Math.sin((t - 0.06) * 3.6) : 1.1 * (1 - ((t - 0.5) / 0.5) ** 1.7) + 0.06);
  const nodes = Array.from({ length: pieces }, (_, i) => {
    const middle = (i + 0.5) / pieces;
    const rings = [-0.62, -0.4, -0.13, 0.13, 0.4, 0.62].map((k) => {
      const t = Math.max(0, Math.min(1, middle - k / pieces)), g = girth(t), spread = hood && t > 0.03 && t < 0.28 ? 1 + hood * Math.sin(((t - 0.03) / 0.25) * Math.PI) ** 2 : 1;
      return [0, k * step, g * (Math.abs(k) > 0.6 ? 0.82 : 1) * spread, g * (Math.abs(k) > 0.6 ? 0.8 : 0.92) / Math.sqrt(spread)];
    });
    const parts = [[loft(dense(rings, 2), 10), (at, facing) => {
      const t = middle - at.z / step / pieces;
      return facing.y < -0.55 ? BELLY : skin(t, Math.max(-1, Math.min(1, at.x / girth(t))), facing);
    }, 0, 0, 0, { melt: 0.1, fine: true }]];
    if (i === 0) {
      const w = thick * wideHead, z = step * 0.5;
      parts.push([loft([[0, z - 0.03, thick * 0.72, thick * 0.62], [0.004, z + w * 0.6, w * 1.12, w * 0.72], [0.004, z + w * 1.5, w * 1.02, w * 0.68], [-0.002, z + w * 2.4, w * 0.62, w * 0.48], [-0.006, z + w * 2.9, w * 0.3, w * 0.25]], 10), (at, facing) => (facing.y < -0.4 ? BELLY : HEAD), 0, 0, 0],
        ...eyes(w * 0.86, w * 0.36, z + w * 1.75, w * 0.2, EYE, IRIS));
    }
    const node = bone(root, 0, thick, 0, parts);
    node.rotation.order = 'YXZ';
    return node;
  });
  nodes.forEach((node, i) => { node.userData.kin = [nodes[i - 1], nodes[i + 1]].filter(Boolean); });
  const spot = new THREE.Vector3(), next = new THREE.Vector3();
  return {
    root, size, markerAt, hop: 0, cadence: 0.8, coat: 'scale',
    // Stretched out in a line, while its pieces are joined.
    bind() { nodes.forEach((node, i) => { node.position.set(0, thick, (0.5 - (i + 0.5) / pieces) * long); node.rotation.set(0, 0, 0); node.scale.setScalar(1); }); },
    pose({ walk, rest, down, stalk, gait, time, warn = 0 }) {
      const rear = mix(raised, Math.max(raised * 1.2, 0.4), warn) * (1 - rest) * (1 - walk * 0.75) * (1 - down) * (1 - stalk * 0.6);
      const at = (t, out) => {
        const wave = Math.sin(TURN * (t * 1.7 - gait) + Math.sin(time * 0.6) * 0.3) * long * 0.085 * (0.35 + t * 0.65) * (1 - rear * (t < 0.25 ? 0.6 : 0));
        const turn = t * TURN * 1.55 + 0.6, coil = long * (0.045 + 0.125 * t);
        const lift = Math.max(0, 0.3 - t) / 0.3;
        return out.set(
          mix(wave + Math.sin(time * 1.1) * 0.03 * (1 + warn * 1.5) * rear * lift, Math.sin(turn) * coil, rest),
          thick + mix(rear * lift ** 0.75 * 0.27 * long, (1 - t) * thick * 1.5, rest),
          mix((0.5 - t) * long * 0.88 - rear * lift * 0.2 * long, Math.cos(turn) * coil, rest),
        );
      };
      nodes.forEach((node, i) => {
        at(i / pieces, spot); at((i + 1) / pieces, next);
        node.position.addVectors(spot, next).multiplyScalar(0.5);
        spot.sub(next);
        const flat = Math.hypot(spot.x, spot.z);
        node.rotation.set(-Math.atan2(spot.y, flat), Math.atan2(spot.x, spot.z), 0);
        node.scale.z = Math.max(0.7, spot.length() / step);
        // The head looks ahead, however high it is held.
        if (i === 0 && rear > 0) node.rotation.x = mix(node.rotation.x, -0.15, rear);
      });
    },
  };
}

// A long, low lizard with its legs out to the sides.
export function lizard({ COAT, PALE, DARK, size = 1, markerAt = 0.7 }) {
  const root = new THREE.Object3D();
  const skin = (at, facing) => (facing.y < -0.35 ? PALE : Math.sin(at.z * 46) * Math.sin(at.x * 52 + 1.5) > 0.45 ? PALE : Math.sin(at.z * 31 + at.x * 25) > 0.55 ? DARK : COAT);
  const body = bone(root, 0, 0.16, 0, [
    [loft(dense([[0, -0.36, 0.06, 0.055], [0, -0.26, 0.095, 0.08], [-0.005, -0.08, 0.13, 0.092], [0, 0.12, 0.118, 0.088], [0.012, 0.26, 0.078, 0.068], [0.03, 0.36, 0.058, 0.055]], 4), 12), skin, 0, 0, 0],
  ]);
  const head = bone(body, 0, 0.03, 0.34, [
    [loft(dense([[0, -0.03, 0.055, 0.052], [0.012, 0.07, 0.054, 0.05], [0.02, 0.15, 0.062, 0.05], [0.014, 0.24, 0.044, 0.038], [0.006, 0.32, 0.028, 0.024], [0.004, 0.35, 0.012, 0.012]], 2), 10), (at, facing) => (facing.y < -0.3 ? PALE : facing.y > 0.6 ? tone(COAT, 0.85) : COAT), 0, 0, 0],
    ...eyes(0.052, 0.036, 0.185, 0.013, EYE, '#c98a2c'),
  ]);
  const tongue = bone(head, 0, 0.002, 0.34, pair((s) => [[new THREE.BoxGeometry(0.008, 0.004, 0.14).rotateY(s * 0.08), '#5b4a6e', s * 0.005, 0, 0.07]]));
  const lengths = [[0.066, 0.05, 0.32], [0.046, 0.032, 0.32], [0.03, 0.006, 0.34]];
  const tail = [];
  lengths.reduce((parent, [from, to, l], i) => {
    const piece = bone(parent, 0, 0, i ? -lengths[i - 1][2] : -0.33, [[loft(dense([[0, 0.03, from * 0.8, from * 0.8], [0, -l * 0.3, from, from], [-0.004, -l, to, to], [-0.004, -l - 0.02, to * 0.5, to * 0.5]], 4), 9), (at, facing) => (facing.y < -0.4 ? PALE : Math.sin(at.z * 50) > 0.3 ? DARK : COAT), 0, 0, 0]]);
    tail.push(piece);
    return piece;
  }, body);
  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, end]) => bone(body, s * 0.09, -0.01, end * 0.2, [
    [loft([[0.01, -0.02, 0.05, 0.045], [0.025, 0.08, 0.042, 0.04], [0.01, 0.15, 0.03, 0.03], [0, 0.17, 0.02, 0.02]], 8).rotateY(s * Math.PI / 2), COAT, 0, 0, 0],
    [new THREE.CylinderGeometry(0.028, 0.02, 0.15, 7), COAT, s * 0.16, -0.07, 0],
    ...[-1, 0, 1].map((toe) => [ball(0.017, 0.7, 0.55, 2.6).rotateY(s * 0.4 + toe * 0.5), tone(COAT, 0.7), s * 0.165 + toe * 0.02, -0.14, 0.035]),
  ]));
  return {
    root, size, markerAt, hop: 0, cadence: 1, coat: 'scale',
    pose({ walk, rest, down, gait, time }) {
      const at = TURN * gait, sway = Math.sin(at) * walk;
      body.position.y = mix(0.16, 0.095, rest);
      body.rotation.y = sway * 0.16;
      head.rotation.y = -sway * 0.2 + glance(time) * 0.7 * (1 - walk) * (1 - rest);
      head.rotation.x = mix(-0.18 * (1 - rest), 0.3 + Math.sin(time * 6) * 0.08, down);
      // The tongue flicks out now and then, to taste the air.
      tongue.scale.z = Math.max(0.02, Math.sin(time * 9) * (Math.sin(time * 0.8) > 0.35 ? 1 : 0)) * (1 - rest);
      tail.forEach((piece, i) => { piece.rotation.y = -Math.sin(at - (i + 1) * 0.9) * 0.3 * walk + Math.sin(time * 0.7 - i) * 0.09 * (1 - walk) + 0.35 * rest; piece.rotation.x = i ? 0.02 : 0.05 * (1 - rest); });
      legs.forEach((leg, i) => {
        const swing = at + (i === 0 || i === 3 ? 0 : Math.PI), side = i % 2 ? -1 : 1;
        leg.rotation.y = side * Math.sin(swing) * 0.6 * walk;
        leg.rotation.z = side * -0.22 * Math.max(0, Math.cos(swing)) * walk;
        leg.position.y = mix(-0.01, 0.045, rest);
      });
    },
  };
}

// WEB: skin between the toes. round: a bloated body with a pointed snout.
export function frog({ COAT, BELLY, SPOT = null, WEB = null, IRIS = '#d9a13a', LEG = COAT, round = false, size, markerAt = 0.6 }) {
  const root = new THREE.Object3D(), fat = round ? 1.4 : 1;
  const skin = (at, facing) => (facing.y < -0.25 ? BELLY : SPOT && Math.sin(at.x * 41 + 2) * Math.sin(at.z * 37) > 0.42 ? SPOT : COAT);
  const foot = (x, y, z, s, big) => [
    ...[-1, 0, 1].flatMap((toe) => [[ball(0.017, 0.7, 0.5, 3.1 * big).rotateY(s * 0.35 + toe * 0.5), LEG, x + s * 0.02 + toe * 0.024 * big, y, z + 0.035 * big], ...(round ? [] : [[ball(0.017, 1, 0.6, 1), LEG, x + s * 0.03 + toe * 0.052 * big, y, z + 0.09 * big]])]),
    ...(WEB ? [[ball(0.062 * big, 1, 0.12, 1.05), WEB, x + s * 0.025, y - 0.002, z + 0.045 * big]] : []),
  ];
  const body = bone(root, 0, 0.17, 0, [
    [loft(dense(round
      ? [[-0.04, -0.27, 0.05, 0.05], [0, -0.2, 0.17, 0.14], [0.012, -0.04, 0.235, 0.18], [0, 0.12, 0.19, 0.145], [-0.02, 0.23, 0.1, 0.082], [-0.032, 0.3, 0.05, 0.042], [-0.036, 0.335, 0.026, 0.024]]
      : [[-0.06, -0.27, 0.04, 0.035], [-0.035, -0.2, 0.105, 0.085], [0.01, -0.05, 0.15, 0.115], [0.045, 0.09, 0.148, 0.105], [0.06, 0.19, 0.12, 0.075], [0.05, 0.26, 0.055, 0.04]], 3), 14), (at, facing) => (round && at.z > 0.3 ? '#d9cbd6' : skin(at, facing)), 0, 0, 0],
    ...pair((s) => [
      ...(round ? eyesAt(s, 0.085, 0.052, 0.205, 0.016, IRIS) : [[ball(0.044), COAT, s * 0.085, 0.112, 0.135], ...eyesAt(s, 0.104, 0.122, 0.148, 0.032, IRIS)]),
    ]),
  ]);
  // Forelegs, which stay on the ground while it sits up.
  const arms = [-1, 1].map((s) => bone(body, s * 0.125 * fat, 0.01, 0.12, [
    [loft([[0.01, -0.01, 0.032 * fat, 0.034 * fat], [-0.08, 0.03, 0.024 * fat, 0.026 * fat], [-0.15, 0.03, 0.02 * fat, 0.022 * fat]], 7), LEG, 0, 0, 0],
    [ball(0.024 * fat, 1.1, 0.7, 1.4), LEG, s * 0.006, -0.16, 0.045], ...foot(0, -0.165, 0.045, s, round ? 0.6 : 0.75),
  ]));
  const legs = [-1, 1].map((s) => bone(body, s * 0.1 * fat, -0.045, -0.16, [
    [loft([[0, -0.03, 0.045, 0.05], [0.015, 0.08, 0.05 * (round ? 0.8 : 1), 0.055], [0.01, 0.17, 0.03, 0.034]], 8).rotateY(s * 0.55), (at, facing) => (facing.y < -0.4 ? BELLY : LEG), s * 0.02, 0, 0],
    [loft([[0, 0.15, 0.03, 0.032], [-0.045, 0.03, 0.034, 0.034], [-0.1, -0.06, 0.02, 0.02]], 8), LEG, s * 0.115, 0, 0],
    ...foot(s * 0.115, -0.112, -0.04, s, round ? 0.7 : 1.05),
  ]));
  return {
    root, size, markerAt, coat: 'wet', hop: round ? 0.05 : 0.5, cadence: round ? 1.6 : 0.9,
    pose({ walk, fly, rest, eat, gait, time }) {
      const hop = gait % 1, air = Math.max(Math.sin(Math.PI * hop) * walk * (round ? 0.35 : 1), fly);
      body.position.y = mix(0.17, 0.13, rest);
      body.rotation.x = mix(-0.28 * (round ? 0.2 : 1), 0, rest) - Math.cos(Math.PI * hop) * 0.35 * walk * (round ? 0.2 : 1) * (1 - fly) + 0.25 * eat * Math.max(0, Math.sin(time * 5));
      arms.forEach((arm) => { arm.rotation.x = -body.rotation.x - 1.1 * air; arm.position.y = 0.01 + Math.sin(Math.min(0, body.rotation.x)) * 0.13 * (1 - air); });
      // The throat and sides move as it breathes.
      body.scale.set(1 + Math.sin(time * 5) * 0.012, 1 + Math.sin(time * 5) * 0.02 * (1 - walk), 1);
      legs.forEach((leg, i) => {
        const s = i ? 1 : -1;
        leg.rotation.set(-0.9 * air, s * -2.3 * air, 0);
        leg.scale.z = 1 + air * 0.5;
      });
    },
  };
}
const eyesAt = (s, x, y, z, r, iris) => [[ball(r), iris, s * x, y, z], [ball(r * 0.62), EYE, s * (x + r * 0.5), y + r * 0.1, z + r * 0.35]];

// Monkeys with a mane around the face and a tufted tail.
export function maned({ MANE, TUFT = null, full = 1, ...options }) {
  const model = climberOfTrees({ tail: 'rope', ...options });
  const { head, tail } = model;
  bone(head, 0, 0, 0, [
    ...Array.from({ length: 11 }, (_, i) => {
      const a = -0.95 + (i / 10) * (Math.PI + 1.9);
      return [ball(0.052 * full, 0.8, 1.25, 0.75).rotateZ(a - Math.PI / 2), i % 2 ? tone(MANE, 0.86) : MANE, Math.cos(a) * 0.098 * full ** 0.5, 0.008 + Math.sin(a) * 0.1 * full ** 0.5, 0.022 - (1 - full) * 0.05];
    }),
  ]);
  if (TUFT) bone(tail, 0, 0.55, -0.23, [[ball(0.042, 0.9, 1.4, 0.9), TUFT, 0, 0, 0]]);
  return model;
}

// A climber with skin between its legs, which opens when it glides.
export function glider({ SKIN, ...options }) {
  const model = climberOfTrees(options), { body } = model;
  const sails = [-1, 1].map((s) => bone(body, s * 0.07, -0.02, 0, [
    [loft([[0, 0, 0.17, 0.02], [0.004, 0.14, 0.19, 0.014], [0.012, 0.27, 0.13, 0.01], [0.016, 0.31, 0.05, 0.006]], 8).rotateY(s * Math.PI / 2), (at, facing) => (facing.y < 0 ? options.PALE : SKIN), 0, 0, -0.01],
  ]));
  const { pose } = model;
  model.pose = (does) => {
    const { fly = 0, time } = does;
    // In the air it lies flat, with its tail straight out behind.
    pose({ ...does, walk: mix(does.walk, 0.6, fly), gait: mix(does.gait, 0.5, fly), rest: does.rest * (1 - fly) });
    sails.forEach((sail, i) => {
      sail.scale.set(mix(0.12, 1.25, fly), 1, mix(0.7, 1.25, fly));
      sail.rotation.z = (i ? 1 : -1) * (mix(-1.1, 0.12, fly) + Math.sin(time * 7) * 0.04 * fly);
    });
  };
  return model;
}
