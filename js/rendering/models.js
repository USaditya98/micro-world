import * as THREE from 'three';

export const ball = (r, sx = 1, sy = 1, sz = 1) => new THREE.IcosahedronGeometry(r, 1).scale(sx, sy, sz);
const cone = (r, h, sides = 4) => new THREE.ConeGeometry(r, h, sides);

// Joins coloured parts into one mesh, so a whole body costs a single draw call.
export function merge(parts) {
  const positions = [], colors = [];
  for (const [geometry, hex, x, y, z] of parts) {
    const flat = (geometry.index ? geometry.toNonIndexed() : geometry).translate(x, y, z);
    const color = new THREE.Color(hex);
    const vertices = flat.getAttribute('position').array;
    for (let i = 0; i < vertices.length; i += 3) {
      positions.push(vertices[i], vertices[i + 1], vertices[i + 2]);
      colors.push(color.r, color.g, color.b);
    }
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  merged.computeVertexNormals();
  return merged;
}

function bone(parent, x, y, z, parts) {
  const node = new THREE.Object3D();
  node.position.set(x, y, z);
  if (parts) node.userData.geometry = merge(parts);
  parent.add(node);
  return node;
}

// size keeps the animals in proportion to each other and to the trees. Small ones
// are a little larger than life, so they can still be seen.
// Models face +Z with the ground at y = 0. Each returns its movable bones and a
// pose function; the herd copies the posed rig once per animal.
function rabbit() {
  const FUR = '#c9a27c', PALE = '#f6ead9', PINK = '#dc9b92', DARK = '#2b211c';
  const root = new THREE.Object3D();
  const both = (make) => [-1, 1].flatMap(make);
  const body = bone(root, 0, 0, 0, [
    [ball(0.26, 0.85, 0.9, 1.2), FUR, 0, 0.29, -0.06],
    [ball(0.2, 0.85, 0.9, 1), FUR, 0, 0.3, 0.17],
    [ball(0.1), PALE, 0, 0.33, -0.39],
    ...both((s) => [
      [ball(0.13, 0.6, 1, 1.2), FUR, s * 0.18, 0.18, -0.14],
      [ball(0.07, 0.8, 0.55, 1.9), PALE, s * 0.15, 0.05, -0.06],
      [ball(0.055, 0.9, 1.6, 1), PALE, s * 0.09, 0.09, 0.27],
    ]),
  ]);
  const head = bone(body, 0, 0.46, 0.28, [
    [ball(0.17, 0.9, 0.95, 1.1), FUR, 0, 0.04, 0.05],
    [ball(0.085, 1.1, 0.8, 1), PALE, 0, -0.03, 0.19],
    [ball(0.025), PINK, 0, 0.01, 0.275],
    ...both((s) => [[ball(0.028), DARK, s * 0.135, 0.075, 0.13]]),
  ]);
  const ears = [-1, 1].map((s) => {
    const ear = bone(head, s * 0.07, 0.17, 0, [
      [ball(0.17, 0.32, 1, 0.2), FUR, 0, 0.14, 0],
      [ball(0.12, 0.28, 1, 0.12), PINK, 0, 0.14, 0.028],
    ]);
    ear.rotation.z = -s * 0.16;
    return ear;
  });
  return {
    root,
    size: 0.55,
    markerAt: 0.95,
    hop: 0.14,
    pose({ state, moving, stride, time }) {
      const resting = state === 'rest';
      const down = state === 'eat' || state === 'drink';
      body.rotation.x = moving ? Math.cos(Math.PI * stride) * -0.22 : 0;
      body.scale.y = resting ? 0.78 + Math.sin(time * 2) * 0.015 : 1;
      head.rotation.x = down ? 0.65 + Math.sin(time * 14) * 0.07 : 0;
      head.position.y = down ? 0.3 : 0.46;
      const twitch = Math.max(0, Math.sin(time * 1.7) - 0.93) * 4;
      ears.forEach((ear, i) => { ear.rotation.x = (resting || moving ? -1 : -0.2) - (i ? twitch : 0); });
    },
  };
}

const fox = () => canine({ COAT: '#d8672c', PALE: '#fbeedd', DARK: '#33241f', LEG: '#33241f', size: 0.8, markerAt: 1.15, longer: 1, brush: 1 });

function canine({ COAT, PALE, DARK, LEG, size, markerAt, longer, brush }) {
  const stand = 0.08 + 0.36 * longer;
  const root = new THREE.Object3D();
  const body = bone(root, 0, stand, 0, [
    [ball(0.22, 0.8, 0.88, 1.75), COAT, 0, 0, -0.06],
    [ball(0.19, 0.85, 1, 1), COAT, 0, 0.03, 0.24],
    [ball(0.14, 0.85, 1.1, 0.8), PALE, 0, -0.03, 0.34],
  ]);
  const head = bone(body, 0, 0.2, 0.42, [
    [ball(0.18, 1, 0.85, 0.95), COAT, 0, 0.02, 0.04],
    [cone(0.1, 0.26, 5).rotateX(Math.PI / 2), PALE, 0, -0.03, 0.25],
    [ball(0.032), DARK, 0, -0.03, 0.385],
    ...[-1, 1].flatMap((s) => [
      [ball(0.075, 0.8, 0.8, 1), PALE, s * 0.115, -0.045, 0.1],
      [ball(0.027), DARK, s * 0.1, 0.055, 0.185],
      [cone(0.075, 0.2), COAT, s * 0.11, 0.2, 0],
      [cone(0.045, 0.1), DARK, s * 0.11, 0.265, 0],
    ]),
  ]);
  const tail = bone(body, 0, 0.04, -0.4, [
    [ball(0.13, 0.85 * brush, 0.85 * brush, 2 * brush), COAT, 0, 0, -0.24 * brush],
    [ball(0.09, 0.85 * brush, 0.85 * brush, 1.5), brush < 1 ? DARK : PALE, 0, 0, -0.47 * brush],
  ]);
  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, end]) => bone(body, s * 0.1, -0.08, end * 0.24, [
    [new THREE.CylinderGeometry(0.05, 0.035, 0.36 * longer, 5), LEG, 0, -0.18 * longer, 0],
  ]));
  return {
    root,
    size,
    markerAt,
    hop: 0.04,
    pose({ state, moving, stride, time }) {
      const resting = state === 'rest';
      const down = state === 'eat' || state === 'drink';
      const stalking = state === 'hunt';
      body.position.y = resting ? 0.2 : stalking ? stand - 0.04 : stand;
      body.rotation.x = down ? 0.16 : 0;
      head.rotation.x = down ? 0.6 + Math.sin(time * 10) * 0.08 : resting ? 0.35 : 0;
      head.position.y = down ? 0.02 : resting ? 0.08 : stalking ? 0.12 : 0.2;
      tail.rotation.x = resting ? 0 : moving ? 0.12 : -0.45;
      tail.rotation.y = resting ? 1.1 : Math.sin(time * 2.2) * 0.22;
      legs.forEach((leg, i) => {
        const swing = Math.sin(Math.PI * 2 * stride + (i === 0 || i === 3 ? 0 : Math.PI));
        leg.rotation.x = resting ? (i < 2 ? -1.45 : 1.45) : moving ? swing * 0.65 : 0;
      });
    },
  };
}

function deer() {
  const COAT = '#a8693f', PALE = '#efdcc0', DARK = '#2e211b', HORN = '#d9c3a0';
  const root = new THREE.Object3D();
  const body = bone(root, 0, 0.78, 0, [
    [ball(0.25, 0.8, 0.9, 1.65), COAT, 0, 0, -0.06],
    [ball(0.22, 0.85, 1.05, 1), COAT, 0, 0.03, 0.26],
    [ball(0.17, 0.8, 0.6, 1.6), PALE, 0, -0.12, -0.02],
    [ball(0.09, 0.9, 1.2, 0.8), PALE, 0, 0.06, -0.44],
  ]);
  // The neck carries the head down to graze.
  const neck = bone(body, 0, 0.1, 0.36, [
    [new THREE.CylinderGeometry(0.08, 0.13, 0.46, 6).rotateX(0.35), COAT, 0, 0.18, 0.06],
    [ball(0.13, 0.85, 0.85, 1.25), COAT, 0, 0.42, 0.18],
    [ball(0.08, 0.9, 0.8, 1.3), PALE, 0, 0.375, 0.32],
    [ball(0.03), DARK, 0, 0.39, 0.42],
    ...[-1, 1].flatMap((s) => [
      [ball(0.024), DARK, s * 0.1, 0.46, 0.24],
      [ball(0.1, 1.2, 0.5, 0.35), COAT, s * 0.17, 0.5, 0.1],
    ]),
  ]);
  const antler = (s, x, y, z, length, lean, pitch) => [
    new THREE.CylinderGeometry(0.012, 0.022, length, 4).translate(0, length / 2, 0).rotateZ(-s * lean).rotateX(pitch), HORN, s * x, y, z,
  ];
  const antlers = bone(neck, 0, 0.5, 0.14, [-1, 1].flatMap((s) => [
    antler(s, 0.05, 0, 0, 0.4, 0.55, -0.25),
    antler(s, 0.12, 0.12, -0.03, 0.2, -0.1, 0.6),
    antler(s, 0.18, 0.22, -0.05, 0.18, 0.1, 0.4),
  ]));
  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, end]) => bone(body, s * 0.12, -0.12, end * 0.28, [
    [new THREE.CylinderGeometry(0.055, 0.032, 0.6, 5), COAT, 0, -0.3, 0],
    [new THREE.CylinderGeometry(0.036, 0.04, 0.07, 5), DARK, 0, -0.625, 0],
  ]));
  return {
    root,
    size: 0.95,
    markerAt: 1.95,
    hop: 0.07,
    pose({ state, moving, stride, time, antlered }) {
      const resting = state === 'rest';
      const down = state === 'eat' || state === 'drink';
      // Nothing can be scaled to exactly zero.
      antlers.scale.setScalar(antlered ? 1 : 0.0001);
      body.position.y = resting ? 0.27 : 0.78;
      body.rotation.x = down ? 0.12 : 0;
      neck.rotation.x = down ? 1.75 + Math.sin(time * 6) * 0.06 : moving ? 0.25 : Math.sin(time * 0.8) * 0.05;
      legs.forEach((leg, i) => {
        const swing = Math.sin(Math.PI * 2 * stride + (i === 0 || i === 3 ? 0 : Math.PI));
        leg.rotation.x = resting ? (i < 2 ? -1.5 : 1.5) : moving ? swing * 0.55 : down ? -0.12 : 0;
      });
    },
  };
}

function owl() {
  const BROWN = '#8d6e58', WING = '#725744', PALE = '#f0e3cd', DARK = '#241c18', BEAK = '#e0a13c';
  const root = new THREE.Object3D();
  const body = bone(root, 0, 0.3, 0, [
    [ball(0.2, 0.95, 1.3, 0.9), BROWN, 0, 0, 0],
    [ball(0.16, 0.9, 1.25, 0.6), PALE, 0, -0.02, 0.1],
    [ball(0.13, 0.8, 0.35, 1.3), WING, 0, -0.2, -0.16],
    ...[-1, 1].map((s) => [ball(0.045, 1, 0.6, 1.4), BEAK, s * 0.07, -0.27, 0.06]),
  ]);
  const head = bone(body, 0, 0.32, 0.02, [
    [ball(0.18, 1.1, 0.9, 0.95), BROWN, 0, 0, 0],
    [cone(0.03, 0.09).rotateX(Math.PI * 0.75), BEAK, 0, -0.04, 0.19],
    ...[-1, 1].flatMap((s) => [
      [ball(0.085, 1, 1, 0.45), PALE, s * 0.08, 0.01, 0.135],
      [ball(0.036), DARK, s * 0.08, 0.015, 0.175],
      [cone(0.045, 0.12), BROWN, s * 0.12, 0.17, 0],
    ]),
  ]);
  const wings = [-1, 1].map((s) => bone(body, s * 0.15, 0.13, -0.02, [
    [ball(0.22, 1.05, 0.2, 0.72), WING, s * 0.2, 0, 0],
    [ball(0.16, 1.1, 0.16, 0.62), BROWN, s * 0.42, 0, -0.03],
  ]));
  return {
    root,
    size: 0.62,
    markerAt: 0.95,
    hop: 0,
    pose({ state, flying, time }) {
      const flap = Math.sin(time * 9) * 0.55;
      body.rotation.x = flying ? 0.95 : 0;
      head.rotation.x = flying ? -0.85 : state === 'eat' ? 0.7 + Math.sin(time * 9) * 0.15 : state === 'rest' ? 0.3 : 0;
      head.rotation.y = flying || state === 'rest' ? 0 : Math.sin(time * 0.9) * 0.9;
      wings.forEach((wing, i) => {
        const s = i ? 1 : -1;
        wing.rotation.z = flying ? s * flap : -s * 1.45;
        wing.rotation.x = flying ? -0.95 : 0;
        wing.scale.x = flying ? 1.35 : 0.72;
      });
    },
  };
}

function squirrel() {
  const FUR = '#b5652f', PALE = '#f5e6d2', DARK = '#2b1d16';
  const root = new THREE.Object3D();
  const body = bone(root, 0, 0.2, 0, [
    [ball(0.17, 0.8, 0.95, 1.25), FUR, 0, 0, -0.02],
    [ball(0.11, 0.8, 1, 0.9), PALE, 0, -0.02, 0.12],
    ...[-1, 1].flatMap((s) => [
      [ball(0.085, 0.7, 0.9, 1.2), FUR, s * 0.11, -0.08, -0.08],
      [ball(0.04, 0.8, 1.6, 0.9), FUR, s * 0.07, -0.12, 0.14],
    ]),
  ]);
  const head = bone(body, 0, 0.17, 0.2, [
    [ball(0.12, 0.9, 0.95, 1.1), FUR, 0, 0, 0.02],
    [ball(0.055), PALE, 0, -0.035, 0.12],
    ...[-1, 1].flatMap((s) => [[ball(0.021), DARK, s * 0.085, 0.03, 0.09], [cone(0.035, 0.12), FUR, s * 0.07, 0.14, -0.01]]),
  ]);
  const tail = bone(body, 0, 0.02, -0.2, [
    [ball(0.12, 0.7, 1.5, 0.85), FUR, 0, 0.16, -0.07],
    [ball(0.13, 0.75, 1.1, 0.9), FUR, 0, 0.36, -0.04],
    [ball(0.09, 0.7, 0.8, 0.9), PALE, 0, 0.46, 0.04],
  ]);
  return {
    root, size: 0.62, markerAt: 0.85, hop: 0.16,
    pose({ state, moving, stride, time }) {
      const eating = state === 'eat';
      // Sits up to eat, with the nut in its paws.
      body.rotation.x = eating ? -0.75 : moving ? Math.cos(Math.PI * stride) * -0.25 : 0;
      head.rotation.x = eating ? 0.75 + Math.sin(time * 16) * 0.06 : state === 'rest' ? 0.4 : 0;
      tail.rotation.x = moving ? -1.05 : state === 'rest' ? 0.45 : Math.sin(time * 2.4) * 0.12;
    },
  };
}

function duck() {
  const BODY = '#8f8272', HEAD = '#2f7a4d', BREAST = '#7a4a34', PALE = '#efe9dc', BILL = '#e3a72f', DARK = '#1e1a18';
  const root = new THREE.Object3D();
  const body = bone(root, 0, 0.13, 0, [
    [ball(0.2, 0.85, 0.72, 1.4), BODY, 0, 0, -0.02],
    [ball(0.14, 0.95, 0.85, 0.9), BREAST, 0, 0.01, 0.18],
    [cone(0.09, 0.2).rotateX(-1.25), PALE, 0, 0.07, -0.32],
  ]);
  const head = bone(body, 0, 0.1, 0.22, [
    [new THREE.CylinderGeometry(0.045, 0.065, 0.2, 6), HEAD, 0, 0.08, 0],
    [ball(0.09, 0.9, 0.95, 1.15), HEAD, 0, 0.2, 0.03],
    [new THREE.CylinderGeometry(0.052, 0.05, 0.03, 6), PALE, 0, 0.03, 0],
    [ball(0.045, 0.9, 0.4, 1.7), BILL, 0, 0.18, 0.16],
    ...[-1, 1].map((s) => [ball(0.016), DARK, s * 0.07, 0.225, 0.075]),
  ]);
  const wings = [-1, 1].map((s) => bone(body, s * 0.13, 0.06, 0, [[ball(0.19, 1.1, 0.2, 0.75), '#7b7061', s * 0.16, 0, -0.02], [ball(0.1, 1, 0.24, 0.5), '#3a63a8', s * 0.24, 0.005, -0.08]]));
  return {
    root, size: 0.75, markerAt: 0.8, hop: 0,
    pose({ state, flying, time }) {
      const dipping = state === 'eat';
      body.rotation.x = dipping ? 0.45 + Math.sin(time * 1.6) * 0.3 : flying ? -0.1 : 0;
      body.position.y = 0.13 + (flying ? 0 : Math.sin(time * 1.7) * 0.012);
      head.rotation.x = dipping ? 1 : flying ? 0.9 : state === 'rest' ? 0.35 : Math.sin(time * 1.1) * 0.07;
      wings.forEach((wing, i) => {
        const s = i ? 1 : -1;
        wing.rotation.z = flying ? s * Math.sin(time * 17) * 0.75 : -s * 1.35;
        wing.scale.x = flying ? 1.5 : 0.75;
      });
    },
  };
}

function goat() {
  const COAT = '#ebe6da', SHADE = '#cfc6b4', DARK = '#3a332d', HORN = '#6d6154';
  const root = new THREE.Object3D();
  const body = bone(root, 0, 0.62, 0, [
    [ball(0.27, 0.85, 0.95, 1.5), COAT, 0, 0, -0.04],
    [ball(0.24, 0.9, 1.1, 0.95), COAT, 0, 0.05, 0.24],
    [ball(0.2, 0.85, 0.6, 1.5), SHADE, 0, -0.16, 0],
    [cone(0.05, 0.14).rotateX(-0.7), SHADE, 0, 0.12, -0.44],
  ]);
  const neck = bone(body, 0, 0.14, 0.34, [
    [new THREE.CylinderGeometry(0.1, 0.16, 0.34, 6).rotateX(0.5), COAT, 0, 0.12, 0.05],
    [ball(0.125, 0.85, 0.9, 1.35), COAT, 0, 0.29, 0.17],
    [ball(0.07, 0.9, 0.8, 1), SHADE, 0, 0.25, 0.32],
    [ball(0.024), DARK, 0, 0.27, 0.39],
    [cone(0.05, 0.2).rotateX(Math.PI), SHADE, 0, 0.1, 0.27],
    ...[-1, 1].flatMap((s) => [
      [ball(0.022), DARK, s * 0.095, 0.33, 0.22],
      [ball(0.08, 1.2, 0.45, 0.35), COAT, s * 0.15, 0.34, 0.08],
      [new THREE.CylinderGeometry(0.02, 0.035, 0.2, 5).rotateX(-0.45), HORN, s * 0.055, 0.46, 0.08],
      [cone(0.02, 0.2, 5).rotateX(-1.1), HORN, s * 0.06, 0.6, -0.05],
    ]),
  ]);
  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, end]) => bone(body, s * 0.13, -0.14, end * 0.25, [
    [new THREE.CylinderGeometry(0.075, 0.042, 0.42, 5), COAT, 0, -0.21, 0],
    [new THREE.CylinderGeometry(0.044, 0.05, 0.07, 5), DARK, 0, -0.445, 0],
  ]));
  return {
    root, size: 0.9, markerAt: 1.55, hop: 0.12,
    pose({ state, moving, stride, time }) {
      const resting = state === 'rest';
      const down = state === 'eat' || state === 'drink';
      body.position.y = resting ? 0.27 : 0.62;
      body.rotation.x = down ? 0.12 : 0;
      neck.rotation.x = down ? 1.35 + Math.sin(time * 6) * 0.06 : moving ? 0.2 : Math.sin(time * 0.8) * 0.05;
      legs.forEach((leg, i) => {
        const swing = Math.sin(Math.PI * 2 * stride + (i === 0 || i === 3 ? 0 : Math.PI));
        leg.rotation.x = resting ? (i < 2 ? -1.5 : 1.5) : moving ? swing * 0.55 : 0;
      });
    },
  };
}

// Built like a fox, but larger, longer in the leg and grey.
const wolf = () => canine({ COAT: '#7f858c', PALE: '#d6d3cb', DARK: '#33353a', LEG: '#8d9196', size: 1.12, markerAt: 1.15, longer: 1.28, brush: 0.72 });

export const MODELS = { rabbit, deer, fox, owl, squirrel, duck, goat, wolf };
