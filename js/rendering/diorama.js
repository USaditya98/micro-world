import * as THREE from 'three';
import { createRng } from '../core/rng.js';
import { BIOMES } from '../data/biomes.js';
import { DIORAMAS } from '../data/dioramas.js';
import { SPECIES } from '../data/species.js';
import { MODELS } from './home-models.js';
import { NATIVE_MODELS } from './native-models.js';
import { sampleTree } from './trees.js';

const still = { walk: 0, run: 0, fly: 0, rest: 0, down: 0, eat: 0, stalk: 0 };
const solid = (more) => new THREE.MeshStandardMaterial({ flatShading: true, roughness: 1, vertexColors: true, ...more });
const smooth = (t) => { const v = Math.min(1, Math.max(0, t)); return v * v * (3 - 2 * v); };

// Bumps that are the same every time.
function noiseOf(rng) {
  const n = 64, dots = Float32Array.from({ length: n * n }, () => rng.next());
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j);
    const at = (a, b) => dots[((j + b) & 63) * n + ((i + a) & 63)];
    return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
  };
}

const WATER = {
  vertexShader: `attribute vec2 flow; attribute float fall; varying vec2 vFlow; varying float vFall;
    void main() { vFlow = flow; vFall = fall; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform float time; varying vec2 vFlow; varying float vFall;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      float down = smoothstep(0.0, 0.06, vFall);
      vec2 p = vec2(vFlow.x * mix(2.2, 1.1, down) - time * mix(1.0, 3.2, down), vFlow.y * mix(3.0, 6.0, down));
      float streak = noise(p) * 0.6 + noise(p * 2.2 + 9.0) * 0.4;
      vec3 color = mix(vec3(0.22, 0.62, 0.78), vec3(0.42, 0.8, 0.9), streak);
      float foam = mix(smoothstep(0.66, 0.8, streak) * 0.5 + smoothstep(0.8, 1.0, abs(vFlow.y)) * 0.55, 0.3 + 0.7 * smoothstep(0.3, 0.62, streak), down);
      color = mix(color, vec3(0.95, 0.99, 1.0), foam);
      float alpha = mix(0.94, 0.95, foam) * (1.0 - smoothstep(0.62, 1.0, vFall));
      gl_FragColor = vec4(color, alpha);
      #include <colorspace_fragment>
    }`,
};

// A piece of a place, floating in the air. Everything on it is a model of the game itself.
// cast: [kind, size] of animals to put there in place of its usual ones.
export function createIsland(id, cast = null) {
  const theme = { ...DIORAMAS[id] }, rng = createRng(theme.seed * 97 + 11), noise = noiseOf(rng);
  const { radius, rings, depth, peaks = [], river, lake, width = 0.4 } = theme;
  const look = Object.fromEntries(Object.entries({ ...DIORAMAS.home.ground, ...BIOMES[id]?.look.ground }).map(([part, hex]) => [part, new THREE.Color(hex)]));
  const group = new THREE.Group(), moving = [], uniforms = { time: { value: 0 } };
  const turns = [rng.next() * 6, rng.next() * 6, rng.next() * 6];
  const rim = (a) => radius * (1 + 0.045 * Math.sin(3 * a + turns[0]) + 0.04 * Math.sin(5 * a + turns[1]) + 0.02 * Math.sin(9 * a + turns[2]));

  // The course of the river, as many short steps, and how high its water stands.
  const curve = river && new THREE.CatmullRomCurve3(river.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const course = [];
  if (curve) {
    for (let i = 0; i <= 90; i++) {
      const at = curve.getPointAt(i / 90);
      if (Math.hypot(at.x, at.z) > rim(Math.atan2(at.z, at.x)) + 0.02) { if (course.length > 4) break; continue; }
      course.push(at);
    }
    const spring = theme.seed === DIORAMAS.home.seed ? 0.5 : 0.18;
    course.forEach((at, i) => { at.y = -0.03 + spring * (1 - i / course.length) ** 1.6; });
  }
  const wetAt = (x, z) => {
    let best = null;
    if (lake) best = { off: Math.hypot(x - lake[0], (z - lake[1]) * 1.15) - lake[2] * (0.86 + 0.28 * noise(x * 1.3 + 20, z * 1.3 + 20)), level: -0.04 };
    for (const at of course) { const off = Math.hypot(x - at.x, z - at.z) - width; if (!best || off < best.off) best = { off, level: at.y }; }
    return best;
  };
  const height = (x, z) => {
    let h = (noise(x * 0.55 + 7, z * 0.55 + 7) - 0.35) * (theme.dunes ? 0.75 : 0.42);
    for (const [px, pz, tall, wide] of peaks) {
      const d = Math.hypot(x - px, z - pz) / wide;
      if (d < 1) h = Math.max(h, h * 0.4 + tall * (1 - d) ** (theme.dunes ? 1.6 : 1.15) * (0.72 + 0.56 * noise(x * 1.5 + 40, z * 1.5 + 40)));
    }
    const wet = wetAt(x, z);
    if (wet && wet.off < 0.75) h = wet.off < 0 ? wet.level - 0.12 - 0.16 * smooth(-wet.off / 0.3) : THREE.MathUtils.lerp(wet.level + 0.03, h, smooth(wet.off / 0.75));
    return h;
  };

  if (cast) theme.animals = settle(cast);

  // Finds a place for each animal near the front: on level ground, on the water or in the air.
  function settle(kinds) {
    const pick = createRng(theme.seed * 31 + 5), placed = [];
    for (const [kind, size] of kinds) {
      const { swims, flies } = SPECIES[kind];
      let best = null;
      for (let tries = 0; tries < 400; tries++) {
        const x = (pick.next() * 1.5 - 0.75) * radius, z = (pick.next() * 0.95 - 0.25) * radius;
        if (Math.hypot(x, z) > radius * 0.78) continue;
        const wet = wetAt(x, z), floats = wet && wet.off < -0.16;
        const flat = Math.max(...[[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].map(([dx, dz]) => Math.abs(height(x + dx, z + dz) - height(x, z))));
        if (wet && !floats && wet.off < 0.3 + size * 0.2) continue;
        const near = Math.min(9, ...placed.map(([, px, pz, , other]) => Math.hypot(px - x, pz - z) - (other + size) * 0.62));
        const score = Math.min(0, near) * 9 - (floats && !flies ? 9 : 0) - (floats && !swims ? 3 : 0) + (floats && swims ? 3 : 0) - (floats ? 0 : flat * 5) - Math.abs(x) * 0.18 - Math.abs(z - radius * 0.32) * 0.35;
        if (!best || score > best.score) best = { score, x, z, floats };
      }
      placed.push([kind, best.x, best.z, -0.2 + pick.next() * 1.8 * (best.x > 0 ? -1 : 1), size, best.floats && swims ? wetAt(best.x, best.z).level - 0.02 : null, flies && !swims]);
    }
    return placed;
  }

  // Rings of points around the middle, joined into nearly even triangles.
  const ring = (k) => Array.from({ length: Math.max(1, 6 * k) }, (_, i) => {
    const inner = k > 0 && k < rings, step = (Math.PI * 2) / Math.max(1, 6 * k);
    const a = (i + (inner ? (rng.next() - 0.5) * 0.5 : 0)) * step, far = (rim(a) * (k + (inner ? (rng.next() - 0.5) * 0.45 : 0))) / rings;
    const x = Math.cos(a) * far, z = Math.sin(a) * far;
    return new THREE.Vector3(x, height(x, z), z);
  });
  const circles = Array.from({ length: rings + 1 }, (_, k) => ring(k));
  const spots = [], paints = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Color();
  const face = (p, q, r, paint) => {
    a.subVectors(q, p).cross(b.subVectors(r, p)).normalize();
    paint((p.x + q.x + r.x) / 3, (p.y + q.y + r.y) / 3, (p.z + q.z + r.z) / 3, Math.abs(a.y));
    for (const v of [p, q, r]) { spots.push(v.x, v.y, v.z); paints.push(c.r, c.g, c.b); }
  };
  const top = (x, y, z, flat) => {
    const wet = wetAt(x, z), tone = noise(x * 1.9 + 60, z * 1.9 + 60);
    c.copy(look.grassLow).lerp(look.grassHigh, smooth(tone * 1.4 - 0.2));
    if (theme.dunes) c.lerp(look.sand, 0.55 + 0.45 * smooth(tone * 2 - 0.3));
    if (y > 0.55 && !theme.dunes) c.lerp(tone > 0.5 ? look.cliff : look.cliffDark, smooth((y - 0.5 - (1 - flat) * -0.4) * 1.1) * (peaks.some(([, , tall]) => tall > 1.6) ? 1 : 0.45));
    if (flat < 0.62 && !theme.dunes) c.lerp(look.cliffDark, 0.7);
    if (wet && wet.off < 0.3) c.copy(look.sand).lerp(look.soil, wet.off < 0 ? 0.35 : 0);
    c.lerp(look.snow, Math.max((theme.white ?? 0) * (0.55 + 0.6 * tone), smooth((y - theme.snowLine + (tone - 0.5) * 0.9) * 2.2)) * (flat < 0.45 ? 0.6 : 1));
    c.multiplyScalar(0.94 + 0.12 * rng.next());
  };
  for (let k = 1; k <= rings; k++) for (let side = 0; side < 6; side++) for (let i = 0; i < k; i++) {
    const out = circles[k], back = circles[k - 1], at = (list, n) => list[n % list.length];
    face(at(out, side * k + i + 1), at(out, side * k + i), at(back, side * (k - 1) + i), top);
    if (i < k - 1) face(at(back, side * (k - 1) + i), at(back, side * (k - 1) + i + 1), at(out, side * k + i + 1), top);
  }

  // Below it: soil, then rock that narrows to a point.
  const edge = circles[rings], layers = [[-0.12, 1.012], [-0.3, 0.985], [-0.52, 0.99], [-0.74, 0.8], [-0.9, 0.5], [-1, 0.16]];
  const under = [edge, ...layers.map(([down, wide], n) => edge.map((v, i) => {
    const rough = n < 1 ? 0 : 0.16 * (n / 3), bump = 1 + (rng.next() - 0.5) * rough;
    const next = edge[(i + 1) % edge.length], calm = n < 2 ? 0 : 0.5;
    return new THREE.Vector3((v.x + (next.x - v.x) * calm) * wide * bump, (n < 2 ? v.y * (1 - n * 0.5) : 0) + down * depth * (n < 1 ? 1 : 1 + (rng.next() - 0.5) * 0.16), (v.z + (next.z - v.z) * calm) * wide * bump);
  }))];
  const tip = new THREE.Vector3(0, -depth * 1.06, 0);
  const wall = (n) => () => { c.copy(n === 0 ? look.topsoil ?? look.soil : n < 2 ? look.soil : look.bedrock).multiplyScalar((n === 0 ? 1.05 : 0.86) + 0.3 * rng.next()); };
  for (let n = 0; n < under.length - 1; n++) under[n].forEach((v, i) => {
    const j = (i + 1) % edge.length, u = under[n][j], p = under[n + 1][i], q = under[n + 1][j];
    face(v, u, q, wall(n));
    face(v, q, p, wall(n));
  });
  under.at(-1).forEach((v, i, all) => face(v, all[(i + 1) % all.length], tip, wall(5)));
  const land = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(spots, 3)).setAttribute('color', new THREE.Float32BufferAttribute(paints, 3));
  land.computeVertexNormals();
  const ground = new THREE.Mesh(land, solid({ side: THREE.DoubleSide }));
  ground.castShadow = ground.receiveShadow = true;
  group.add(ground);

  addWater();
  addTrees();
  const animals = theme.animals.map(([kind, x, z, turn, size, level = null, soars = false]) => {
    const model = (MODELS[kind] ?? NATIVE_MODELS[kind])(), coat = solid();
    const nodes = [];
    model.root.traverse((node) => { if (node.userData.geometry) nodes.push(node); });
    for (const node of nodes) {
      const mesh = new THREE.Mesh(node.userData.geometry, coat);
      mesh.castShadow = mesh.receiveShadow = true;
      node.add(mesh);
    }
    if (cast) {
      // Sizes of a cast are its longest side.
      model.pose({ ...still, gait: 0, antlered: 1, time: 0 });
      model.root.updateMatrixWorld(true);
      const side = new THREE.Box3().setFromObject(model.root).getSize(new THREE.Vector3());
      model.root.scale.multiplyScalar(size / Math.max(side.x, side.y, side.z));
    } else model.root.scale.setScalar(model.size * size);
    model.root.position.set(x, level ?? height(x, z), z);
    model.root.rotation.y = turn;
    model.pose({ ...still, gait: 0, antlered: 1, time: x * 9 });
    group.add(model.root);
    return { model, soars, home: model.root.position.clone(), phase: rng.next() * 20 };
  });

  function addWater() {
    const at = [], flow = [], fall = [], index = [];
    const material = new THREE.ShaderMaterial({ ...WATER, uniforms, transparent: true, side: THREE.DoubleSide });
    if (lake) {
      const pool = new THREE.CircleGeometry(lake[2] * 1.12, 30).rotateX(-Math.PI / 2).translate(lake[0], -0.045, lake[1]), { count } = pool.attributes.position;
      const still_ = new Float32Array(count * 2);
      for (let i = 0; i < count; i++) { still_[i * 2] = pool.attributes.position.getX(i) * 0.9; still_[i * 2 + 1] = pool.attributes.position.getZ(i) * 0.25; }
      pool.setAttribute('flow', new THREE.BufferAttribute(still_, 2)).setAttribute('fall', new THREE.BufferAttribute(new Float32Array(count), 1));
      group.add(new THREE.Mesh(pool, material));
    }
    if (course.length < 4) return;
    const end = course.at(-1), before = course.at(-4), out = new THREE.Vector3(end.x - before.x, 0, end.z - before.z).normalize();
    const drop = depth * (id === 'home' ? 0.76 : 0.95), steps = course.map((v) => [v, 0]);
    // Over the edge in a curve, and down until it turns to mist.
    for (let i = 1; i <= 16; i++) { const t = i / 16; steps.push([new THREE.Vector3(end.x + out.x * (0.12 + 0.34 * Math.sqrt(t)), end.y - drop * t ** 1.5, end.z + out.z * (0.12 + 0.34 * Math.sqrt(t))), Math.max(0.02, t)]); }
    let run = 0;
    steps.forEach(([v, down], i) => {
      const from = steps[Math.max(0, i - 1)][0], to = steps[Math.min(steps.length - 1, i + 1)][0];
      const way = down ? out : a.set(to.x - from.x, 0, to.z - from.z).normalize().clone();
      run += v.distanceTo(from);
      const wide = width * (down ? 0.92 + down * 0.25 : Math.min(1.12, 0.5 + i * 0.12));
      for (const s of [-1, -0.33, 0.33, 1]) { at.push(v.x - way.z * wide * s, v.y - 0.02, v.z + way.x * wide * s); flow.push(run, s); fall.push(down); }
      if (i) for (let k = 0; k < 3; k++) { const q = i * 4 + k; index.push(q - 4, q, q - 3, q - 3, q, q + 1); }
    });
    const ribbon = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)).setAttribute('flow', new THREE.Float32BufferAttribute(flow, 2)).setAttribute('fall', new THREE.Float32BufferAttribute(fall, 1));
    ribbon.setIndex(index);
    group.add(new THREE.Mesh(ribbon, material));
    if (id !== 'home') return;
    const mist = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#e2f2f4', emissiveIntensity: 0.75, roughness: 1, flatShading: true, transparent: true, opacity: 0.72 });
    for (let i = 0; i < 11; i++) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2 + rng.next() * 0.26, 1), mist);
      const x = end.x + out.x * 0.5 + (rng.next() - 0.5) * 1.7, y = end.y - drop * 0.93 + rng.next() * 0.35, z = end.z + out.z * 0.5 + (rng.next() - 0.5) * 0.8, phase = rng.next() * 6;
      puff.position.set(x, y, z);
      moving.push((time) => puff.position.set(x + Math.sin(time * 0.5 + phase) * 0.1, y + Math.sin(time * 0.8 + phase) * 0.08, z));
      group.add(puff);
    }
  }

  // The islands are small, so their trees stand lower than in the game.
  function addTrees() {
    const taken = theme.animals.map(([, x, z, , size]) => [x, z, 0.75 * size]);
    for (const [kind, count, size] of theme.trees) for (let n = 0; n < count; n++) {
      const { wood, leaves, bark, leaf } = sampleTree(kind, n);
      for (let tries = 0; tries < 60; tries++) {
        const turn = rng.next() * Math.PI * 2, far = Math.sqrt(rng.next()) * 0.86 * radius, x = Math.cos(turn) * far, z = Math.sin(turn) * far;
        // Tall things stand behind, so that they hide nothing.
        const y = height(x, z), wet = wetAt(x, z);
        if ((wet && wet.off < 0.35) || y > (theme.dunes ? 0.6 : 0.85) || z > radius * (tries < 40 ? 0.42 : 0.62) || taken.some(([tx, tz, r]) => Math.hypot(x - tx, z - tz) < r) || theme.animals.some(([, ax, az]) => z > az - 0.2 && Math.abs(x - ax) < 1.1)) continue;
        taken.push([x, z, size * 1.75]);
        const tree = new THREE.Group(), grown = size * 0.68 * (0.82 + rng.next() * 0.36);
        for (const [geometry, color] of [[wood, bark], [leaves, leaf(rng.next())]]) {
          const mesh = new THREE.Mesh(geometry, solid({ color: color.clone().lerp(look.snow, (theme.white ?? 0) * 0.4), side: THREE.DoubleSide }));
          mesh.castShadow = mesh.receiveShadow = true;
          tree.add(mesh);
        }
        tree.position.set(x, y - 0.04, z);
        tree.rotation.y = rng.next() * 6;
        tree.scale.setScalar(grown);
        moving.push((time) => { tree.rotation.z = Math.sin(time * 0.9 + x) * 0.012; });
        group.add(tree);
        break;
      }
    }
  }

  return {
    group,
    update(time) {
      uniforms.time.value = time;
      for (const act of moving) act(time);
      for (const { model, phase, soars, home } of animals) {
        if (soars) {
          // Birds of prey circle above the land.
          const turn = time * 0.32 + phase;
          model.root.position.set(Math.cos(turn) * radius * 0.5, 1.9 + Math.sin(time * 0.5 + phase) * 0.12, Math.sin(turn) * radius * 0.42 + home.z * 0.3);
          model.root.rotation.y = -turn;
          model.pose({ ...still, fly: 1, gait: time * 0.4, antlered: 1, time: time + phase });
          continue;
        }
        // Now and then they graze.
        const down = smooth(Math.sin(time * 0.35 + phase) * 2.2 - 0.9);
        model.pose({ ...still, down, eat: down, gait: 0, antlered: 1, time: time + phase });
      }
    },
  };
}

function lights(scene, reach, size) {
  const sun = new THREE.DirectionalLight('#ffeccb', 3);
  sun.position.set(reach * 1.1, reach * 1.7, reach * 1.1);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(size);
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.1, far: reach * 5 });
  sun.shadow.normalBias = 0.03;
  scene.add(sun, new THREE.HemisphereLight('#dcecf5', '#6d5a48', 1.45));
}
export const clean = (scene) => scene.traverse((node) => { if (node.isMesh || node.isPoints) { if (!node.userData.shared) node.geometry.dispose(); node.material.dispose(); } });

// The island behind the title, with its clouds and drifting lights. Draws until it is disposed.
export function createSplash(canvas, calm) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const touch = globalThis.matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, touch ? 1.75 : 2));
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 0.5, 120);
  lights(scene, 9, touch ? 1024 : 2048);
  const island = createIsland('home');
  scene.add(island.group);
  const rng = createRng(31), clouds = [], white = new THREE.MeshStandardMaterial({ color: '#fffaf0', emissive: '#9fb3b8', emissiveIntensity: 0.35, flatShading: true, roughness: 1 });
  for (const [x, y, z, size] of [[-8.6, 2.6, -1, 1.15], [-7.2, -3.4, 2.6, 1], [6.6, -3.1, 3.4, 1.35], [8.8, 2.1, -2, 1.1], [4.9, 4.1, -4, 0.75], [-5.2, 3.9, -4, 0.7], [-10.6, -0.6, -4, 0.8], [11, -1, -3, 0.8]]) {
    const cloud = new THREE.Group();
    [[0, 0, 0.8], [-0.85, -0.14, 0.55], [0.85, -0.12, 0.6], [0.36, 0.34, 0.6], [-0.42, 0.26, 0.55], [1.4, -0.24, 0.34], [-1.35, -0.24, 0.34]].forEach(([dx, dy, r]) => {
      const part = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), white);
      part.position.set(dx, dy, (rng.next() - 0.5) * 0.5);
      part.rotation.y = rng.next() * 6;
      cloud.add(part);
    });
    cloud.scale.set(size, size * 0.82, size);
    scene.add(cloud);
    clouds.push({ cloud, x, y, z, phase: rng.next() * 6 });
  }
  const count = 46, spots = new Float32Array(count * 3), motes = Array.from({ length: count }, () => [(rng.next() - 0.5) * 19, (rng.next() - 0.45) * 11, (rng.next() - 0.3) * 8, rng.next() * 6]);
  const dots = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(spots, 3)), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { size: { value: 1 } },
    vertexShader: 'uniform float size; void main() { vec4 at = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * at; gl_PointSize = size / -at.z; }',
    fragmentShader: 'void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float glow = smoothstep(1.0, 0.0, r); gl_FragColor = vec4(1.0, 0.78, 0.32, 1.0) * (glow * glow * 0.8 + smoothstep(0.3, 0.1, r)) * 0.8; }',
  }));
  dots.frustumCulled = false;
  scene.add(dots);

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // The whole island fits, however narrow the screen, with room for the title above it.
    const far = Math.max(40, 36 / Math.max(0.35, camera.aspect));
    camera.position.set(0, far * 0.3, far * 0.954);
    camera.lookAt(0, camera.aspect > 1 ? 0.15 : -0.2, 0);
    camera.updateProjectionMatrix();
    dots.material.uniforms.size.value = h * renderer.getPixelRatio() * 0.62;
  }
  const watcher = new ResizeObserver(resize);
  watcher.observe(canvas);
  resize();
  let frame = 0, first = 0;
  function draw(now) {
    frame = requestAnimationFrame(draw);
    first ||= now;
    const time = calm.matches ? 0 : (now - first) / 1000;
    island.update(time);
    island.group.rotation.y = Math.sin(time * 0.16) * 0.2;
    island.group.position.y = Math.sin(time * 0.6) * 0.14;
    for (const { cloud, x, y, z, phase } of clouds) cloud.position.set(x + Math.sin(time * 0.12 + phase) * 0.6, y + Math.sin(time * 0.35 + phase) * 0.16, z);
    motes.forEach(([x, y, z, phase], i) => { spots[i * 3] = x + Math.sin(time * 0.2 + phase) * 0.8; spots[i * 3 + 1] = y + Math.sin(time * 0.33 + phase * 2) * 0.6; spots[i * 3 + 2] = z; });
    dots.geometry.attributes.position.needsUpdate = true;
    renderer.render(scene, camera);
  }
  draw(performance.now());
  return {
    dispose() {
      cancelAnimationFrame(frame);
      watcher.disconnect();
      clean(scene);
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

// Pictures of islands, taken once and kept. Each is drawn into a tile for the map and a wider one for the card.
export function createIslandPictures(tileSize, cardSize) {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true;
  const copy = ({ width, height }) => {
    const made = Object.assign(document.createElement('canvas'), { width, height });
    made.getContext('2d').drawImage(canvas, 0, 0);
    return made;
  };
  return {
    take(id) {
      const scene = new THREE.Scene(), island = createIsland(id);
      lights(scene, 6, 1024);
      scene.add(island.group);
      island.update(3);
      const shot = (size, fov, from, to) => {
        const camera = new THREE.PerspectiveCamera(fov, size.width / size.height, 0.5, 80);
        camera.position.set(...from);
        camera.lookAt(...to);
        renderer.setSize(size.width, size.height, false);
        renderer.render(scene, camera);
        return copy(size);
      };
      const tile = shot(tileSize, 17.2, [0, 11.5, 20.5], [0, 0.55, 0]), card = shot(cardSize, 30, [2.2, 2.3, 9.4], [0, 0.95, 0]);
      clean(scene);
      return { tile, card };
    },
    dispose() {
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
