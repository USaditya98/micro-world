import * as THREE from 'three';

export const ball = (r, sx = 1, sy = 1, sz = 1) => new THREE.IcosahedronGeometry(r, 1).scale(sx, sy, sz);
export const cone = (r, h, sides = 4) => new THREE.ConeGeometry(r, h, sides);

// One skin stretched over rings along a spine: [y, z, half width, half height] each.
export function loft(rings, sides = 8) {
  const points = rings.map(([y, z, w, h], i) => {
    const [y0, z0] = rings[Math.max(0, i - 1)], [y1, z1] = rings[Math.min(rings.length - 1, i + 1)];
    const length = Math.hypot(y1 - y0, z1 - z0) || 1, ty = (y1 - y0) / length, tz = (z1 - z0) / length;
    return Array.from({ length: sides }, (_, k) => {
      const turn = ((k + 0.5) / sides) * Math.PI * 2, up = Math.sin(turn) * h;
      return [Math.cos(turn) * w, y + up * tz, z - up * ty];
    });
  });
  const faces = [];
  const end = ([y, z]) => [0, y, z];
  for (let k = 0; k < sides; k++) {
    const next = (k + 1) % sides;
    for (let i = 0; i < rings.length - 1; i++) {
      const [p, q] = [points[i], points[i + 1]];
      faces.push(p[k], p[next], q[next], p[k], q[next], q[k]);
    }
    faces.push(end(rings[0]), points[0][next], points[0][k], end(rings.at(-1)), points.at(-1)[k], points.at(-1)[next]);
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(faces.flat(), 3));
}

// A horn that tapers to a point along a curve.
export function horned(points, thick, sides = 7) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const steps = points.length * 2, tube = new THREE.TubeGeometry(curve, steps, thick, sides);
  const at = tube.getAttribute('position'), middle = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    curve.getPointAt(i / steps, middle);
    for (let k = 0; k <= sides; k++) {
      const n = i * (sides + 1) + k;
      v.fromBufferAttribute(at, n).sub(middle).multiplyScalar(1 - 0.88 * (i / steps) ** 1.3).add(middle);
      at.setXYZ(n, v.x, v.y, v.z);
    }
  }
  return tube;
}

// Joins coloured parts into one mesh, so a whole body costs a single draw call.
// A colour can also be a function of where a face is and which way it faces.
export function merge(parts) {
  const positions = [], colors = [], paints = [];
  const at = new THREE.Vector3(), facing = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const [geometry, hex, x, y, z] of parts) {
    const flat = (geometry.index ? geometry.toNonIndexed() : geometry).translate(x, y, z);
    const paint = typeof hex === 'function';
    const color = new THREE.Color(paint ? '#ffffff' : hex);
    const vertices = flat.getAttribute('position').array;
    for (let i = 0; i < vertices.length; i += 3) {
      if (paint && i % 9 === 0) {
        a.fromArray(vertices, i); b.fromArray(vertices, i + 3); c.fromArray(vertices, i + 6);
        at.copy(a).add(b).add(c).divideScalar(3);
        color.set(hex(at, facing.copy(b).sub(a).cross(c.sub(a)).normalize()));
      }
      if (i % 9 === 0) paints.push(paint ? hex : null);
      positions.push(vertices[i], vertices[i + 1], vertices[i + 2]);
      colors.push(color.r, color.g, color.b);
    }
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  merged.computeVertexNormals();
  // How each face was painted, for close-ups that paint them finer.
  merged.userData.paints = paints;
  return merged;
}

export function bone(parent, x, y, z, parts) {
  const node = new THREE.Object3D();
  node.position.set(x, y, z);
  if (parts) node.userData.geometry = merge(parts);
  parent.add(node);
  return node;
}

// Between a and b.
export const mix = (a, b, t) => a + (b - a) * t;
export const TURN = Math.PI * 2;

// Now and then an animal that has nothing to do looks to one side.
export const glance = (time) => Math.sin(time * 0.43) * THREE.MathUtils.smoothstep(Math.sin(time * 0.31 + 1), 0.1, 0.6);

// Four legs, front pair first. They trot in diagonal pairs, and gallop with front and
// hind legs together. A leg is drawn up while it swings forward.
export function stepLegs(legs, { walk, run, rest, gait }, reach, folded) {
  legs.forEach((leg, i) => {
    const front = i < 2, right = i % 2;
    const trot = front === Boolean(right) ? Math.PI : 0;
    const gallop = (front ? 0 : Math.PI * 0.85) + right * 0.55;
    const at = TURN * gait + mix(trot, gallop, run);
    leg.rotation.x = mix(Math.sin(at) * reach * (1 + run * 0.45) * walk, front ? -folded : folded, rest);
    leg.scale.y = 1 - 0.24 * walk * (1 - rest) * Math.max(0, -Math.cos(at));
  });
}

// size keeps the animals in proportion to each other and to the trees. Small ones
// are a little larger than life, so they can still be seen.
// Models face +Z with the ground at y = 0. Each returns its movable bones and a
// pose function. That is told how far the animal is into each thing it can do, from 0
// to 1: walk, run, fly, rest, down (head lowered) and stalk. gait counts its strides; the herd copies the posed rig once per animal.
// Colours and proportions can be changed, for the relatives of each animal that live in
// other parts of the world: see native-models.js. build replaces the parts of a body, and is
// how the animals of the home forest get theirs: see home-models.js.
export function rabbit({ FUR = '#c9a27c', PALE = '#f6ead9', PINK = '#dc9b92', DARK = '#2b211c', NAPE = null, TIPS = null, ear: long = 1, size = 0.55, markerAt = 0.95, build = {} } = {}) {
  const root = new THREE.Object3D();
  const both = (make) => [-1, 1].flatMap(make);
  const body = bone(root, 0, 0, 0, build.body ?? [
    [ball(0.26, 0.85, 0.9, 1.2), FUR, 0, 0.29, -0.06],
    [ball(0.2, 0.85, 0.9, 1), FUR, 0, 0.3, 0.17],
    [ball(0.1), PALE, 0, 0.33, -0.39],
    ...both((s) => [
      [ball(0.13, 0.6, 1, 1.2), FUR, s * 0.18, 0.18, -0.14],
      [ball(0.07, 0.8, 0.55, 1.9), PALE, s * 0.15, 0.05, -0.06],
      [ball(0.055, 0.9, 1.6, 1), PALE, s * 0.09, 0.09, 0.27],
    ]),
  ]);
  const head = bone(body, 0, 0.46, 0.28, build.head ?? [
    [ball(0.17, 0.9, 0.95, 1.1), FUR, 0, 0.04, 0.05],
    [ball(0.085, 1.1, 0.8, 1), PALE, 0, -0.03, 0.19],
    [ball(0.025), PINK, 0, 0.01, 0.275],
    ...both((s) => [[ball(0.028), DARK, s * 0.135, 0.075, 0.13]]),
    ...(NAPE ? [[ball(0.12, 0.95, 1, 0.8), NAPE, 0, 0.04, -0.09]] : []),
  ]);
  const ears = [-1, 1].map((s) => {
    const ear = bone(head, s * (long < 0.5 ? 0.082 : 0.07), long < 0.5 ? 0.115 : 0.155, long < 0.5 ? -0.02 : 0, [
      [ball(0.17, 0.32 * Math.max(1, long * 0.8), long, 0.2), FUR, 0, 0.14 * long, 0],
      [ball(0.12, 0.28 * Math.max(1, long * 0.8), long, 0.12), PINK, 0, 0.14 * long, 0.028],
      ...(TIPS ? [[ball(0.05, 0.6, 1, 0.5), TIPS, 0, 0.28 * long, 0]] : []),
    ]);
    ear.rotation.z = -s * 0.16;
    return ear;
  });
  return {
    root,
    size,
    markerAt,
    hop: 0.14,
    cadence: 1.3,
    pose({ walk, rest, down, gait, time }) {
      const hop = gait % 1;
      body.rotation.x = Math.cos(Math.PI * hop) * -0.24 * walk;
      // Stretched in the air, and gathered on landing.
      body.scale.z = 1 + (Math.sin(Math.PI * hop) * 0.2 - 0.06) * walk;
      body.scale.y = mix(1 + Math.sin(time * 4) * 0.012 * (1 - walk), 0.78 + Math.sin(time * 2) * 0.015, rest);
      head.rotation.x = down * (0.65 + Math.sin(time * 14) * 0.07);
      head.rotation.y = glance(time) * 0.6 * (1 - walk) * (1 - down) * (1 - rest);
      head.position.y = mix(0.46, 0.3, down);
      const twitch = Math.max(0, Math.sin(time * 1.7) - 0.93) * 4;
      ears.forEach((ear, i) => { ear.rotation.x = mix(-0.2, -1, Math.max(rest, walk)) - (i ? twitch : 0); });
    },
  };
}

// Dogs, and cats too: those have round ears, a short face and a tail like a rope.
export function canine({
  COAT = '#d8672c', PALE = '#fbeedd', DARK = '#33241f', LEG = '#33241f', TIPS = DARK, NOSE = DARK, TAIL = null, size = 0.8, markerAt = 1.15, longer = 1, brush = 1,
  bulk = 1, muzzle = 0.26, ear = 1, ears = 'point', tail: tailed = 'brush', thick = 1, tuft = null, mane = null, saddle = null, stripes = null, spots = null, build = {},
} = {}) {
  const cat = tailed === 'rope';
  const marks = [];
  if (saddle) marks.push([ball(0.2, 0.82, 0.8, 1.7), saddle, 0, 0.045, -0.06]);
  if (stripes) for (const z of [-0.36, -0.27, -0.18, -0.09, 0, 0.09, 0.2, 0.29]) marks.push([ball(0.2 * bulk * Math.sqrt(1 - ((z + 0.03) / 0.46) ** 2), 0.86, 0.94, 0.1), stripes, 0, z > 0.15 ? 0.045 : 0.026, z]);
  if (spots) for (let i = 0; i < 30; i++) {
    const s = i % 2 ? 1 : -1, z = -0.36 + ((i * 7) % 15) * 0.045, high = -0.05 + ((i * 11) % 8) * 0.03;
    const wide = 0.176 * bulk * Math.sqrt(Math.max(0.05, 1 - (high / 0.2) ** 2 - ((z + 0.03) / 0.44) ** 2));
    marks.push([ball(0.026, 0.6, 1, 1.1), spots, s * wide, high, z]);
  }
  const stand = 0.08 + 0.36 * longer;
  const root = new THREE.Object3D();
  const body = bone(root, 0, stand, 0, build.body ?? [
    [ball(0.22, 0.8 * bulk, 0.88 * bulk, 1.75), COAT, 0, 0, -0.06],
    [ball(0.19, 0.85 * bulk, bulk, 1), COAT, 0, 0.03, 0.24],
    [ball(0.14, 0.85, 1.1, 0.8), PALE, 0, -0.03, 0.34],
    ...marks,
  ]);
  const head = bone(body, 0, 0.2, 0.42, build.head ?? [
    [ball(0.18, 1, 0.85, 0.95), COAT, 0, 0.02, 0.04],
    ...(cat ? [[ball(0.095, 1.1, 0.8, 0.6 + muzzle), PALE, 0, -0.045, 0.17]] : [[cone(0.1, muzzle, 5).rotateX(Math.PI / 2), PALE, 0, -0.03, 0.12 + muzzle / 2]]),
    [ball(cat ? 0.026 : 0.032), NOSE, 0, cat ? -0.015 : -0.03, cat ? 0.215 + muzzle * 0.08 : 0.125 + muzzle],
    ...(mane ? [[ball(0.27, 1, 1.05, 0.62), mane, 0, -0.01, -0.08], [ball(0.2, 0.95, 1.1, 0.8), mane, 0, -0.17, -0.06]] : []),
    ...(stripes ? [-1, 0, 1].map((i) => [ball(0.045, 0.25, 0.4, 1), stripes, i * 0.055, 0.165 - Math.abs(i) * 0.015, 0.09]) : []),
    ...[-1, 1].flatMap((s) => [
      [ball(0.075, 0.8, 0.8, 1), PALE, s * 0.115, -0.045, 0.1],
      [ball(0.027), DARK, s * 0.1, 0.055, 0.185],
      ...(ears === 'round' ? [[ball(0.062 * ear, 1, 1, 0.5), COAT, s * 0.115, 0.155, 0], [ball(0.038 * ear, 1, 1, 0.5), PALE, s * 0.115, 0.155, 0.02]]
        : [[cone(0.075 * Math.min(1.5, ear), 0.2 * ear), COAT, s * 0.11 * (ear > 1.5 ? 1.15 : 1), 0.1 + 0.1 * ear, 0], [cone(0.045 * Math.min(1.5, ear), 0.1 * ear), TIPS, s * 0.11 * (ear > 1.5 ? 1.15 : 1), ear > 1.5 ? 0.3 : 0.1 + 0.165 * ear, ear > 1.5 ? 0.035 : 0]]),
    ]),
  ]);
  const tail = bone(body, 0, 0.04, -0.4, build.tail ?? (cat ? [
    [new THREE.CylinderGeometry(0.03 * thick, 0.036 * thick, 0.5, 6).rotateX(-Math.PI / 2), COAT, 0, 0, -0.25],
    [ball(0.036 * thick, 1, 1, 2), tuft ?? stripes ?? (spots && COAT !== spots ? COAT : DARK), 0, 0, -0.52],
    ...(stripes || spots ? [0.18, 0.3, 0.42].map((z) => [new THREE.CylinderGeometry(0.035 * thick, 0.035 * thick, 0.035, 6).rotateX(Math.PI / 2), stripes ?? spots, 0, 0, -z]) : []),
    ...(tuft ? [[ball(0.055, 1, 1, 1.5), tuft, 0, 0, -0.55]] : []),
  ] : [
    [ball(0.13, 0.85 * brush, 0.85 * brush, 2 * brush), COAT, 0, 0, -0.24 * brush],
    [ball(0.09, 0.85 * brush, 0.85 * brush, 1.5), TAIL ?? (brush < 1 ? DARK : PALE), 0, 0, -0.47 * brush],
  ]));
  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, end]) => bone(body, s * 0.1, -0.08, end * 0.24, build.leg?.(end > 0) ?? [
    [new THREE.CylinderGeometry(0.05 * (cat ? 1.2 * bulk : 1), 0.035 * (cat ? 1.35 : 1), 0.36 * longer, 5), LEG ?? COAT, 0, -0.18 * longer, 0],
  ]));
  return {
    root,
    size,
    markerAt,
    hop: 0.04,
    cadence: 1.25 / longer,
    pose({ walk, run, rest, down, stalk, gait, time }) {
      const calm = (1 - walk) * (1 - down) * (1 - rest);
      const beat = Math.sin(TURN * gait);
      body.position.y = mix(stand - 0.04 * stalk, 0.2, rest);
      body.rotation.x = 0.16 * down + beat * mix(0.02, 0.13, run) * walk;
      body.scale.y = 1 + Math.sin(time * 2) * 0.018 * (1 - walk);
      body.scale.z = 1 + Math.cos(TURN * gait) * 0.07 * run * walk;
      head.rotation.x = mix(down * (0.6 + Math.sin(time * 10) * 0.08) - beat * 0.09 * run * walk, 0.35, rest);
      head.rotation.y = glance(time) * 0.75 * calm;
      head.position.y = mix(mix(mix(0.2, 0.12, stalk), 0.02, down), 0.08, rest);
      // Held out behind when moving.
      tail.rotation.x = mix(mix(-0.45, 0.12, walk), 0, rest);
      tail.rotation.y = mix(Math.sin(time * 2.2) * 0.22 + Math.sin(TURN * gait) * 0.12 * walk, 1.1, rest);
      stepLegs(legs, { walk, run, rest, gait }, 0.65, 1.45);
    },
  };
}

export function deer({
  COAT = '#a8693f', PALE = '#efdcc0', DARK = '#2e211b', HORN = '#d9c3a0', TAIL = PALE, SIDE = null, size = 0.95, markerAt = 1.95, stout = 1,
  horns = 'branched', bothHorned = false, mane = null, stripes = null, tusks = false, build = {},
} = {}) {
  const bands = stripes ? [-0.4, -0.31, -0.22, -0.13, -0.04, 0.05, 0.14, 0.24, 0.33].map((z) => [ball(0.245 * stout * Math.sqrt(1 - ((z + 0.03) / 0.52) ** 2), 0.84, 0.95, 0.09), stripes, 0, z > 0.18 ? 0.05 : 0.01, z]) : [];
  const root = new THREE.Object3D();
  const body = bone(root, 0, 0.78, 0, build.body ?? [
    [ball(0.25, 0.8 * stout, 0.9 * stout, 1.65), COAT, 0, 0, -0.06],
    [ball(0.22, 0.85 * stout, 1.05, 1), COAT, 0, 0.03, 0.26],
    [ball(0.17, 0.8, 0.6, 1.6), PALE, 0, -0.12, -0.02],
    [ball(0.09, 0.9, 1.2, 0.8), TAIL, 0, 0.06, -0.44],
    ...bands,
    ...(SIDE ? [-1, 1].map((s) => [ball(0.1, 0.3, 0.5, 3), SIDE, s * 0.17, -0.055, -0.04]) : []),
  ]);
  // The neck carries the head down to graze.
  const neck = bone(body, 0, 0.1, 0.36, build.neck ?? [
    [new THREE.CylinderGeometry(0.08, 0.13, 0.46, 6).rotateX(0.35), COAT, 0, 0.18, 0.06],
    [ball(0.13, 0.85, 0.85, 1.25), COAT, 0, 0.42, 0.18],
    [ball(0.08, 0.9, 0.8, 1.3), PALE, 0, 0.375, 0.32],
    [ball(0.03), DARK, 0, 0.39, 0.42],
    ...[-1, 1].flatMap((s) => [
      [ball(0.024), DARK, s * 0.1, 0.46, 0.24],
      [ball(0.1, 1.2, 0.5, 0.35), COAT, s * 0.17, 0.5, 0.1],
      ...(tusks ? [[cone(0.012, 0.09).rotateX(Math.PI), '#f6f0e2', s * 0.045, 0.31, 0.36]] : []),
    ]),
    ...(mane ? [0.06, 0.18, 0.3, 0.42].map((y, i) => [ball(0.09, stripes ? 0.35 : 1.25, 1, 0.9), mane, 0, y + (stripes ? 0.06 : -0.02), (stripes ? -0.09 : 0.02) + i * 0.045]) : []),
    ...(stripes ? [0.06, 0.15, 0.24, 0.33].map((y) => [new THREE.CylinderGeometry(0.12 - y * 0.09, 0.128 - y * 0.09, 0.035, 6).rotateX(0.35), stripes, 0, y, 0.02 + y * 0.35]) : []),
  ]);
  const antler = (s, x, y, z, length, lean, pitch, thick = 1) => [
    new THREE.CylinderGeometry(0.012 * thick, 0.022 * thick, length, 4).translate(0, length / 2, 0).rotateZ(-s * lean).rotateX(pitch), HORN, s * x, y, z,
  ];
  const HORNS = {
    // A main beam that bends upwards, with four points on it.
    stag: (s) => [antler(s, 0.05, 0, 0, 0.24, 0.8, -0.45, 1.35), antler(s, 0.215, 0.14, -0.07, 0.34, 0.12, -0.05, 1.2), antler(s, 0.08, 0.03, 0, 0.17, 0.25, 0.95), antler(s, 0.2, 0.13, -0.06, 0.18, 0.3, 0.75), antler(s, 0.225, 0.27, -0.08, 0.17, 0.75, 0.3), antler(s, 0.24, 0.35, -0.08, 0.15, -0.5, 0.2)],
    spikes: (s) => [antler(s, 0.05, 0, 0, 0.2, 0.2, -0.3), antler(s, 0.08, 0.1, -0.03, 0.08, 0.1, 0.7)],
    lyre: (s) => [antler(s, 0.045, 0, 0, 0.2, 0.4, -0.55), antler(s, 0.115, 0.15, -0.09, 0.18, -0.15, 0.05)],
    tall: (s) => [antler(s, 0.05, 0, 0, 0.4, 0.5, -0.5), antler(s, 0.23, 0.3, -0.18, 0.36, -0.1, 0.45), antler(s, 0.06, 0.02, 0.03, 0.2, 0.2, 1.1), antler(s, 0.26, 0.45, -0.1, 0.18, 0.5, 0.2), antler(s, 0.24, 0.38, -0.14, 0.16, 0.5, -0.5)],
  };
  const antlers = bone(neck, 0, 0.5, 0.14, horns && [-1, 1].flatMap((s) => HORNS[horns]?.(s) ?? [
    antler(s, 0.05, 0, 0, 0.4, 0.55, -0.25),
    antler(s, 0.12, 0.12, -0.03, 0.2, -0.1, 0.6),
    antler(s, 0.18, 0.22, -0.05, 0.18, 0.1, 0.4),
  ]));
  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, end]) => bone(body, s * 0.12, -0.12, end * 0.28, build.leg?.(end > 0) ?? [
    [new THREE.CylinderGeometry(0.055, 0.032, 0.6, 5), COAT, 0, -0.3, 0],
    ...(stripes ? [0.12, 0.24, 0.36, 0.48].map((y) => [new THREE.CylinderGeometry(0.056 - y * 0.035, 0.055 - y * 0.035, 0.04, 5), stripes, 0, -y, 0]) : []),
    [new THREE.CylinderGeometry(0.036, 0.04, 0.07, 5), DARK, 0, -0.625, 0],
  ]));
  return {
    root,
    size,
    markerAt,
    hop: 0.07,
    cadence: 1,
    pose({ walk, run, rest, down, gait, time, antlered }) {
      const calm = (1 - walk) * (1 - down) * (1 - rest);
      const beat = Math.sin(TURN * gait);
      // Nothing can be scaled to exactly zero.
      antlers.scale.setScalar(bothHorned ? 1 : Math.max(antlered, 0.0001));
      body.position.y = mix(0.78, 0.27, rest);
      body.rotation.x = 0.12 * down + beat * mix(0.015, 0.12, run) * walk;
      body.scale.y = 1 + Math.sin(time * 1.6) * 0.014 * (1 - walk);
      // The head nods with every step, and stays level when the body rocks.
      neck.rotation.x = mix(Math.sin(time * 0.8) * 0.05 + walk * (0.25 + Math.sin(TURN * 2 * gait) * 0.05 - beat * 0.1 * run), 1.75 + Math.sin(time * 6) * 0.06, down);
      neck.rotation.y = glance(time) * 0.7 * calm + Math.sin(time * 0.6) * 0.18 * down;
      stepLegs(legs, { walk, run, rest, gait }, 0.55, 1.5);
      if (down > 0) for (const leg of legs) leg.rotation.x -= 0.12 * down * (1 - rest) * (1 - walk);
    },
  };
}

// eagle: a bare face with a hooked beak and a crest, in place of an owl's round one.
export function owl({ BROWN = '#8d6e58', WING = '#725744', PALE = '#f0e3cd', DARK = '#241c18', BEAK = '#e0a13c', EYES = null, tufts = 1, eagle = false, crest = 0, size = 0.62, build = {} } = {}) {
  const root = new THREE.Object3D();
  const body = bone(root, 0, 0.3, 0, build.body ?? [
    [ball(0.2, 0.95, 1.3, 0.9), BROWN, 0, 0, 0],
    [ball(0.16, 0.9, 1.25, 0.6), PALE, 0, -0.02, 0.1],
    [ball(0.13, 0.8, 0.35, 1.3), WING, 0, -0.2, -0.16],
    ...[-1, 1].map((s) => [ball(0.045, 1, 0.6, 1.4), BEAK, s * 0.07, -0.27, 0.06]),
  ]);
  const head = bone(body, 0, 0.32, 0.02, build.head ?? [
    [ball(0.18, 1.1, 0.9, 0.95), BROWN, 0, 0, 0],
    ...(eagle ? [
      [ball(0.045, 0.7, 0.8, 1.3), BEAK, 0, -0.01, 0.18], [cone(0.026, 0.09).rotateX(Math.PI), '#33302e', 0, -0.055, 0.23],
      ...(crest ? [-0.05, 0, 0.05].map((x) => [cone(0.03, 0.17 * crest).rotateX(-0.75), WING, x, 0.14 + 0.05 * crest, -0.09 - 0.03 * crest]) : []),
      ...[-1, 1].flatMap((s) => [[ball(0.026), '#e8b53a', s * 0.105, 0.035, 0.12], [ball(0.05, 1, 0.3, 1.2), WING, s * 0.1, 0.075, 0.11]]),
    ] : [[cone(0.03, 0.09).rotateX(Math.PI * 0.75), BEAK, 0, -0.04, 0.19]]),
    ...(eagle ? [] : [-1, 1]).flatMap((s) => [
      ...(EYES ? [[ball(0.046, 1, 1, 0.6), EYES, s * 0.08, 0.015, 0.165]] : []),
      [ball(0.085, 1, 1, 0.45), PALE, s * 0.08, 0.01, 0.135],
      [ball(EYES ? 0.026 : 0.036), DARK, s * 0.08, 0.015, EYES ? 0.18 : 0.175],
      ...(tufts ? [[cone(0.045, 0.12 * tufts), BROWN, s * 0.12, 0.17, 0]] : []),
    ]),
  ]);
  const wings = [-1, 1].map((s) => bone(body, s * 0.15, 0.13, -0.02, [
    [ball(0.22, 1.05, 0.2, 0.72), WING, s * 0.2, 0, 0],
    [ball(0.16, 1.1, 0.16, 0.62), BROWN, s * 0.42, 0, -0.03],
  ]));
  return {
    root,
    size,
    markerAt: 0.95,
    hop: 0,
    cadence: 1,
    pose({ fly, rest, eat, time }) {
      // A few beats, then a glide.
      const glide = THREE.MathUtils.smoothstep(Math.sin(time * 0.9), 0.35, 0.75);
      const flap = mix(Math.sin(time * 9) * 0.6, 0.14 + Math.sin(time * 2.3) * 0.04, glide);
      body.rotation.x = 0.95 * fly;
      body.scale.y = 1 + Math.sin(time * 1.5) * 0.014 * (1 - fly);
      head.rotation.x = mix(mix(0.7 * eat + eat * Math.sin(time * 9) * 0.15, 0.3, rest), -0.85, fly);
      head.rotation.y = Math.sin(time * 0.9) * 0.9 * (1 - fly) * (1 - rest);
      wings.forEach((wing, i) => {
        const s = i ? 1 : -1;
        wing.rotation.z = mix(-s * 1.45, s * flap, fly);
        wing.rotation.x = -0.95 * fly;
        wing.scale.x = mix(0.72, 1.35, fly);
      });
    },
  };
}

// tail: bushy, a rope for monkeys, ringed for red pandas, or none for koalas.
export function squirrel({ FUR = '#b5652f', PALE = '#f5e6d2', DARK = '#2b1d16', FACE = null, BELLY = PALE, BACK = null, TIP = PALE, EARS = FUR, NOSE = null, tail: tailed = 'bushy', ear = 1, size = 0.62, markerAt = 0.85, build = {} } = {}) {
  const sharp = tailed === 'bushy';
  const root = new THREE.Object3D();
  const body = bone(root, 0, 0.2, 0, build.body ?? [
    [ball(0.17, 0.8, 0.95, 1.25), FUR, 0, 0, -0.02],
    [ball(0.11, 0.8, 1, 0.9), BELLY, 0, -0.02, 0.12],
    ...(BACK ? [[ball(0.15, 0.82, 0.9, 1.3), BACK, 0, 0.035, -0.04]] : []),
    ...[-1, 1].flatMap((s) => [
      [ball(0.085, 0.7, 0.9, 1.2), FUR, s * 0.11, -0.08, -0.08],
      [ball(0.04, 0.8, 1.6, 0.9), FUR, s * 0.07, -0.12, 0.14],
    ]),
  ]);
  const head = bone(body, 0, 0.17, 0.2, build.head ?? [
    [ball(0.12, 0.9, 0.95, 1.1), FUR, 0, 0, 0.02],
    [ball(0.055), PALE, 0, -0.035, 0.12],
    ...(FACE ? [[ball(0.095, 0.95, 0.9, 0.6), FACE, 0, 0, 0.09]] : []),
    ...(NOSE ? [[ball(0.034, 0.8, 1.35, 0.8), NOSE, 0, -0.005, 0.165]] : FACE ? [[ball(0.018), DARK === FACE ? PALE : '#1c1614', 0, -0.02, 0.175]] : []),
    ...[-1, 1].flatMap((s) => [[ball(0.021), FACE === '#26211e' ? '#c98d3c' : DARK, s * (FACE ? 0.05 : 0.085), 0.03, FACE ? 0.14 : 0.09], sharp ? [cone(0.035, 0.12), EARS, s * 0.07, 0.14, -0.01] : [ball(0.05 * ear, 1, 1, 0.5), EARS, s * (0.075 + 0.025 * ear), 0.075 + 0.01 * ear, -0.01]]),
  ]);
  const TAILS = {
    rope: () => [
      [new THREE.CylinderGeometry(0.02, 0.026, 0.34, 5).rotateX(-0.5), FUR, 0, 0.13, -0.08],
      [new THREE.CylinderGeometry(0.017, 0.02, 0.26, 5).rotateX(0.25), TIP === PALE ? FUR : TIP, 0, 0.4, -0.13],
      [ball(0.03), TIP === PALE ? DARK : TIP, 0, 0.53, -0.1],
    ],
    ringed: () => [0, 1, 2, 3, 4, 5].map((i) => [ball(0.085 - i * 0.004, 1, 0.75, 1), i % 2 ? '#e2a878' : FUR, 0, 0.04 + i * 0.075, -0.06 - i * 0.035]),
    none: () => [[ball(0.04), FUR, 0, 0, 0.02]],
  };
  const tail = bone(body, 0, 0.02, -0.2, build.tail ?? TAILS[tailed ?? 'none']?.() ?? [
    [ball(0.12, 0.7, 1.5, 0.85), FUR, 0, 0.16, -0.07],
    [ball(0.13, 0.75, 1.1, 0.9), FUR, 0, 0.36, -0.04],
    [ball(0.09, 0.7, 0.8, 0.9), TIP, 0, 0.46, 0.04],
  ]);
  return {
    root, size, markerAt, hop: 0.16, cadence: 1.5,
    pose({ walk, rest, eat, gait, time }) {
      const hop = gait % 1;
      // Sits up to eat, with the nut in its paws.
      body.rotation.x = -0.75 * eat - Math.cos(Math.PI * hop) * 0.28 * walk;
      body.scale.z = 1 + (Math.sin(Math.PI * hop) * 0.22 - 0.06) * walk;
      body.scale.y = 1 + Math.sin(time * 3.4) * 0.016 * (1 - walk);
      head.rotation.x = mix(eat * (0.75 + Math.sin(time * 16) * 0.06), 0.4, rest);
      head.rotation.y = glance(time * 1.6) * 0.8 * (1 - walk) * (1 - rest) * (1 - eat);
      // The tail streams behind, and follows each hop a little late.
      tail.rotation.x = mix(mix(Math.sin(time * 2.4) * 0.12, 0.45, rest), -1.05 + Math.cos(Math.PI * hop - 0.8) * 0.22, walk);
    },
  };
}

// long: the neck, longer for geese.
export function duck({
  BODY = '#8f8272', HEAD = '#2f7a4d', BREAST = '#7a4a34', PALE = '#efe9dc', BILL = '#e3a72f', DARK = '#1e1a18', RING = PALE, NECK = HEAD, TIP = null, CAP = null, EYE = null,
  WING = '#7b7061', FLASH = '#3a63a8', long = 1, size = 0.75, build = {},
} = {}) {
  const top = 0.2 * long;
  const root = new THREE.Object3D();
  const body = bone(root, 0, 0.13, 0, build.body ?? [
    [ball(0.2, 0.85, 0.72, 1.4), BODY, 0, 0, -0.02],
    [ball(0.14, 0.95, 0.85, 0.9), BREAST, 0, 0.01, 0.18],
    [cone(0.09, 0.2).rotateX(-1.25), PALE, 0, 0.07, -0.32],
  ]);
  const head = bone(body, 0, 0.1, 0.22, build.head ?? [
    [new THREE.CylinderGeometry(0.045, 0.065, top, 6), NECK, 0, top - 0.12 * (1 + (long - 1) * 0.8), 0],
    [ball(0.09, 0.9, 0.95, 1.15), HEAD, 0, top, 0.03],
    [new THREE.CylinderGeometry(0.052, 0.05, 0.03, 6), RING, 0, 0.03, 0],
    [ball(0.045, 0.9, 0.4, 1.7), BILL, 0, top - 0.02, 0.16],
    ...(TIP ? [[ball(0.025, 1, 0.6, 0.8), TIP, 0, top - 0.02, 0.23]] : []),
    ...(CAP ? [[ball(0.03, 2.7, 0.8, 0.7), CAP, 0, top + 0.055, -0.03], [ball(0.028, 2.4, 0.8, 0.7), CAP, 0, top, -0.065]] : []),
    ...[-1, 1].flatMap((s) => [...(EYE ? [[ball(0.034, 0.5, 1, 1.1), EYE, s * 0.065, top + 0.025, 0.07]] : []), [ball(0.016), DARK, s * (EYE ? 0.083 : 0.07), top + 0.025, 0.075]]),
  ]);
  const wings = [-1, 1].map((s) => bone(body, s * 0.13, 0.06, 0, [[ball(0.19, 1.1, 0.2, 0.75), WING, s * 0.16, 0, -0.02], [ball(0.1, 1, 0.24, 0.5), FLASH, s * 0.24, 0.005, -0.08]]));
  return {
    root, size, markerAt: 0.6 + top, hop: 0, cadence: 2.2,
    pose({ fly, rest, eat, walk, gait, time }) {
      body.rotation.x = mix(eat * (0.45 + Math.sin(time * 1.6) * 0.3), -0.1, fly);
      // Waddles on land.
      body.rotation.z = Math.sin(TURN * gait) * 0.13 * walk * (1 - fly);
      body.position.y = 0.13 + Math.sin(time * 1.7) * 0.012 * (1 - fly);
      head.rotation.x = mix(mix(eat + (1 - eat) * Math.sin(time * 1.1) * 0.07, 0.35, rest), 0.62, fly);
      head.rotation.y = glance(time) * 0.8 * (1 - fly) * (1 - eat) * (1 - rest);
      wings.forEach((wing, i) => {
        const s = i ? 1 : -1;
        wing.rotation.z = mix(-s * 1.35, s * Math.sin(time * 17) * 0.75, fly);
        // Folded along the back.
        wing.scale.set(mix(0.46, 1.5, fly), 1, mix(1.75, 1, fly));
        wing.position.set(s * mix(0.128, 0.13, fly), mix(0.085, 0.06, fly), mix(-0.03, 0, fly));
      });
    },
  };
}

// horn: how long, 0 for none, or a ram's curl.
export function goat({
  COAT = '#ebe6da', SHADE = '#cfc6b4', DARK = '#3a332d', HORN = '#6d6154', size = 0.9, markerAt = 1.55, horn = 1, beard = true, saddle = null, ruff = null, collar = null, mask = null, snout = false, build = {},
} = {}) {
  const sweep = (s) => {
    if (!horn) return [];
    if (horn === 'ram') return [[horned(Array.from({ length: 9 }, (_, i) => { const a = i * 0.62; return [s * (0.05 + i * 0.014), 0.325 + Math.cos(a) * 0.1, 0.075 - Math.sin(a) * 0.105]; }), 0.048), HORN, 0, 0, 0]];
    if (horn > 1) return [[horned(Array.from({ length: 9 }, (_, i) => { const a = i * 0.29; return [s * (0.045 + i * 0.009), 0.365 + Math.sin(a) * 0.125 * horn, 0.1 - (1 - Math.cos(a)) * 0.125 * horn]; }), 0.036), HORN, 0, 0, 0]];
    return [
      [new THREE.CylinderGeometry(0.02, 0.035, 0.2 * horn, 5).rotateX(-0.45), HORN, s * 0.055, 0.36 + 0.1 * horn, 0.08],
      [cone(0.02, 0.2 * horn, 5).rotateX(-1.1), HORN, s * 0.06, 0.36 + 0.24 * horn, 0.08 - 0.13 * horn],
    ];
  };
  const root = new THREE.Object3D();
  const body = bone(root, 0, 0.62, 0, build.body ?? [
    [ball(0.27, 0.85, 0.95, 1.5), COAT, 0, 0, -0.04],
    [ball(0.24, 0.9, 1.1, 0.95), COAT, 0, 0.05, 0.24],
    [ball(0.2, 0.85, 0.6, 1.5), SHADE, 0, -0.16, 0],
    [cone(0.05, 0.14).rotateX(-0.7), SHADE, 0, 0.12, -0.44],
    ...(saddle ? [[ball(0.2, 0.9, 0.7, 1), saddle, 0, 0.1, -0.1]] : []),
    ...(ruff ? [[ball(0.27, 1, 1.15, 0.8), ruff, 0, 0.04, 0.27]] : []),
    ...(collar ? [[ball(0.262, 0.95, 1.08, 0.2), collar, 0, 0.06, 0.32]] : []),
  ]);
  const neck = bone(body, 0, 0.14, 0.34, build.neck ? [...build.neck, ...[-1, 1].flatMap(sweep)] : [
    [new THREE.CylinderGeometry(0.1, 0.16, 0.34, 6).rotateX(0.5), COAT, 0, 0.12, 0.05],
    [ball(0.125, 0.85, 0.9, 1.35), COAT, 0, 0.29, 0.17],
    [ball(0.07, 0.9, 0.8, 1), SHADE, 0, 0.25, 0.32],
    [ball(0.024), DARK, 0, 0.27, 0.39],
    ...(beard ? [[cone(0.05, 0.2).rotateX(Math.PI), SHADE, 0, 0.1, 0.27]] : []),
    ...(mask ? [[ball(0.1, 0.8, 0.85, 1.5), mask, 0, 0.3, 0.27], [ball(0.05, 1, 0.8, 1.2), DARK, 0, 0.27, 0.37]] : []),
    ...(snout ? [[new THREE.CylinderGeometry(0.05, 0.065, 0.16, 7).rotateX(Math.PI / 2), SHADE, 0, 0.255, 0.38], [new THREE.CylinderGeometry(0.052, 0.052, 0.02, 7).rotateX(Math.PI / 2), DARK, 0, 0.255, 0.465]] : []),
    ...[-1, 1].flatMap((s) => [
      [ball(0.022), DARK, s * 0.095, 0.33, 0.22],
      [ball(0.08, 1.2, 0.45, 0.35), COAT, s * 0.15, 0.34, 0.08],
      ...sweep(s),
    ]),
  ]);
  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, end]) => bone(body, s * 0.13, -0.14, end * 0.25, build.leg?.(end > 0) ?? [
    [new THREE.CylinderGeometry(0.075, 0.042, 0.42, 5), COAT, 0, -0.21, 0],
    [new THREE.CylinderGeometry(0.044, 0.05, 0.07, 5), DARK, 0, -0.445, 0],
  ]));
  return {
    root, size, markerAt, hop: 0.12, cadence: 1.1,
    pose({ walk, run, rest, down, gait, time }) {
      const calm = (1 - walk) * (1 - down) * (1 - rest);
      const beat = Math.sin(TURN * gait);
      body.position.y = mix(0.62, 0.27, rest);
      body.rotation.x = 0.12 * down + beat * mix(0.02, 0.14, run) * walk;
      body.scale.y = 1 + Math.sin(time * 1.7) * 0.014 * (1 - walk);
      neck.rotation.x = mix(Math.sin(time * 0.8) * 0.05 + walk * (0.2 + Math.sin(TURN * 2 * gait) * 0.05 - beat * 0.1 * run), 1.35 + Math.sin(time * 6) * 0.06, down);
      neck.rotation.y = glance(time) * 0.7 * calm + Math.sin(time * 0.7) * 0.16 * down;
      stepLegs(legs, { walk, run, rest, gait }, 0.55, 1.5);
    },
  };
}
