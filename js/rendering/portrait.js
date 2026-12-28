import * as THREE from 'three';
import { OrbitControls } from '../../vendor/three/OrbitControls.js';
import { SPECIES } from '../data/species.js';
import { MODELS } from './home-models.js';
import { NATIVE_MODELS } from './native-models.js';

// One animal at a time, close up. The herd draws hundreds of simple bodies; here there is
// time to round them off and to give them fur, feathers and bright eyes.
const ROUNDS = 2;
const key = (x, y, z) => `${Math.round(x * 5000)},${Math.round(y * 5000)},${Math.round(z * 5000)}`;

// Splits the faces of a body and bends them outwards, so that it looks round. Sharp edges
// stay sharp, and small dark pieces become shining eyes and noses.
export function refine(source) {
  let at = Array.from(source.getAttribute('position').array);
  let paint = Array.from(source.getAttribute('color').array);
  let shine = shiny(at, paint);
  const { paints = [] } = source.userData;
  for (let round = 0; round < ROUNDS; round++) {
    const normals = bentNormals(at, 0.35);
    const next = [], colours = [], shines = [], middles = new Map();
    const project = (i, j) => {
      // The point halfway along an edge, raised onto the curve that the normals suggest.
      const p = [0, 1, 2].map((k) => (at[i + k] + at[j + k]) / 2);
      const lift = (v) => [0, 1, 2].reduce((sum, k) => sum + (at[v + k] - p[k]) * normals[v + k], 0);
      const a = lift(i), b = lift(j);
      return p.map((value, k) => value + 0.5 * (a * normals[i + k] + b * normals[j + k]) * 0.75);
    };
    // Both faces beside an edge must agree on its middle, or the skin would tear.
    for (let f = 0; f < at.length; f += 9) for (const [i, j] of [[f, f + 3], [f + 3, f + 6], [f + 6, f]]) {
      const id = key((at[i] + at[j]) / 2, (at[i + 1] + at[j + 1]) / 2, (at[i + 2] + at[j + 2]) / 2);
      const seen = middles.get(id) ?? [0, 0, 0, 0];
      project(i, j).forEach((value, k) => { seen[k] += value; });
      seen[3] += 1;
      middles.set(id, seen);
    }
    const middle = (i, j) => {
      const m = middles.get(key((at[i] + at[j]) / 2, (at[i + 1] + at[j + 1]) / 2, (at[i + 2] + at[j + 2]) / 2));
      return [m[0] / m[3], m[1] / m[3], m[2] / m[3]];
    };
    for (let f = 0; f < at.length; f += 9) {
      const corner = [f, f + 3, f + 6];
      const p = corner.map((i) => at.slice(i, i + 3)), c = corner.map((i) => paint.slice(i, i + 3));
      const m = corner.map((i, k) => middle(i, corner[(k + 1) % 3]));
      const d = c.map((colour, k) => colour.map((value, n) => (value + c[(k + 1) % 3][n]) / 2));
      for (const [points, tones] of [[[p[0], m[0], m[2]], [c[0], d[0], d[2]]], [[p[1], m[1], m[0]], [c[1], d[1], d[0]]], [[p[2], m[2], m[1]], [c[2], d[2], d[1]]], [m, d]]) {
        for (const point of points) next.push(...point);
        for (const tone of tones) colours.push(...tone);
        for (let k = 0; k < 3; k++) shines.push(shine[f / 3]);
      }
    }
    at = next; paint = colours; shine = shines;
  }
  const normals = bentNormals(at, 0.35);
  // Painted again, now that there are more corners to hold the markings.
  const colour = new THREE.Color(), spot = new THREE.Vector3(), facing = new THREE.Vector3();
  for (let i = 0; i < at.length; i += 3) {
    const brush = paints[Math.floor(i / 9 / 4 ** ROUNDS)];
    if (brush) colour.set(brush(spot.fromArray(at, i), facing.fromArray(normals, i))).toArray(paint, i);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3));
  geometry.setAttribute('shine', new THREE.Float32BufferAttribute(shine, 1));
  return geometry;
}

// Normals shared between the faces that meet at a point, unless they turn a sharp corner.
function bentNormals(at, sharp) {
  const faces = [], around = new Map();
  for (let f = 0; f < at.length; f += 9) {
    const u = [at[f + 3] - at[f], at[f + 4] - at[f + 1], at[f + 5] - at[f + 2]], v = [at[f + 6] - at[f], at[f + 7] - at[f + 1], at[f + 8] - at[f + 2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const size = Math.hypot(...n) || 1;
    // Larger faces count for more.
    const face = { n: n.map((value) => value / size), size };
    faces.push(face);
    for (let k = 0; k < 9; k += 3) {
      const id = key(at[f + k], at[f + k + 1], at[f + k + 2]);
      if (!around.has(id)) around.set(id, []);
      around.get(id).push(face);
    }
  }
  const out = new Array(at.length);
  for (let i = 0; i < at.length; i += 3) {
    const own = faces[Math.floor(i / 9)], sum = [0, 0, 0];
    for (const { n, size } of around.get(key(at[i], at[i + 1], at[i + 2]))) {
      if (n[0] * own.n[0] + n[1] * own.n[1] + n[2] * own.n[2] < sharp) continue;
      for (let k = 0; k < 3; k++) sum[k] += n[k] * size;
    }
    const length = Math.hypot(...sum) || 1;
    for (let k = 0; k < 3; k++) out[i + k] = sum[k] / length;
  }
  return out;
}

// 1 for each corner of a small dark piece, such as an eye.
function shiny(at, paint) {
  const parent = new Map();
  const root = (id) => { let up = id; while (parent.get(up) !== up) up = parent.get(up); return up; };
  const ids = [];
  for (let i = 0; i < at.length; i += 3) { const id = key(at[i], at[i + 1], at[i + 2]); ids.push(id); if (!parent.has(id)) parent.set(id, id); }
  for (let i = 0; i < ids.length; i += 3) for (const other of [ids[i + 1], ids[i + 2]]) parent.set(root(other), root(ids[i]));
  const pieces = new Map();
  ids.forEach((id, i) => {
    const r = root(id), piece = pieces.get(r) ?? { low: [9, 9, 9], high: [-9, -9, -9], light: 0, count: 0 };
    for (let k = 0; k < 3; k++) { piece.low[k] = Math.min(piece.low[k], at[i * 3 + k]); piece.high[k] = Math.max(piece.high[k], at[i * 3 + k]); }
    piece.light += paint[i * 3] + paint[i * 3 + 1] + paint[i * 3 + 2];
    piece.count += 1;
    pieces.set(r, piece);
  });
  return ids.map((id) => {
    const { low, high, light, count } = pieces.get(root(id));
    return Math.max(...high.map((value, k) => value - low[k])) < 0.075 && light / count < 0.25 ? 1 : 0;
  });
}

// Hair: fine streaks that lie along the body, and a soft bright edge against the light.
function coat(feathered) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float shine;\nvarying float vShine;\nvarying vec3 vSpot;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShine = shine;\nvSpot = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vShine;
        varying vec3 vSpot;
        float grain(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float soft(vec3 p) {
          vec3 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(grain(i), grain(i + vec3(1, 0, 0)), f.x), mix(grain(i + vec3(0, 1, 0)), grain(i + vec3(1, 1, 0)), f.x), f.y),
            mix(mix(grain(i + vec3(0, 0, 1)), grain(i + vec3(1, 0, 1)), f.x), mix(grain(i + vec3(0, 1, 1)), grain(i + vec3(1, 1, 1)), f.x), f.y), f.z);
        }
        float hair(vec3 p) { return ${feathered
    ? 'soft(p * vec3(60.0, 60.0, 26.0)) * 0.5 + soft(p * vec3(150.0, 150.0, 60.0)) * 0.5'
    : 'soft(p * vec3(130.0, 90.0, 24.0)) * 0.55 + soft(p * vec3(260.0, 180.0, 46.0)) * 0.45'}; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float strand = hair(vSpot);
        float patchy = soft(vSpot * 9.0);
        diffuseColor.rgb *= mix(mix(0.72, 1.24, strand) * mix(0.9, 1.08, patchy), 1.0, vShine);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.12, vShine);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 slope = vec3(dFdx(strand), dFdy(strand), 0.0);
        normal = normalize(normal - slope * 0.55 * (1.0 - vShine));`)
      .replace('#include <opaque_fragment>', `float edge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
        outgoingLight += diffuseColor.rgb * edge * 0.45 * (1.0 - vShine);
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `portrait-${feathered}`;
  return material;
}

const still = { walk: 0, run: 0, fly: 0, rest: 0, down: 0, eat: 0, stalk: 0 };
// What an animal can be shown doing. The poses are those of the living world.
export const ACTIONS = {
  stand: { name: 'Stand', does: {} },
  walk: { name: 'Walk', does: { walk: 1 }, pace: 1.5 },
  run: { name: 'Run', does: { walk: 1, run: 1 }, pace: 3.4 },
  fly: { name: 'Fly', does: { fly: 1 }, pace: 0 },
  eat: { name: 'Eat', does: { down: 1, eat: 1 } },
  rest: { name: 'Rest', does: { rest: 1 } },
};
export const actionsOf = (id) => Object.keys(ACTIONS).filter((action) => (SPECIES[id].flies ? action !== 'run' && (action !== 'walk' || SPECIES[id].swims) : action !== 'fly'));

const SKY = new THREE.Color('#d7e6e4');
// A soft room of light, for reflections in the eyes.
function surroundings(renderer) {
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 at; void main() { at = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 at; void main() { vec3 c = mix(vec3(0.24, 0.22, 0.16), vec3(0.72, 0.82, 0.9), smoothstep(-0.25, 0.35, at.y)); c += vec3(5.0, 4.6, 4.0) * smoothstep(0.9, 0.98, dot(at, normalize(vec3(0.5, 0.65, 0.6)))); gl_FragColor = vec4(c, 1.0); }',
  })));
  const maker = new THREE.PMREMGenerator(renderer);
  const { texture } = maker.fromScene(scene, 0.02);
  maker.dispose();
  return texture;
}

export function createPortrait(canvas) {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  scene.background = SKY.clone();
  scene.fog = new THREE.Fog(SKY.clone(), 7, 17);
  scene.environment = surroundings(renderer);
  scene.environmentIntensity = 0.55;
  const sun = new THREE.DirectionalLight('#fff0d8', 2.6);
  sun.position.set(3, 5, 3.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -2.2, right: 2.2, top: 2.6, bottom: -1.6, near: 1, far: 14 });
  sun.shadow.radius = 5;
  sun.shadow.normalBias = 0.02;
  const rim = new THREE.DirectionalLight('#cfe4ff', 1.3);
  rim.position.set(-3, 3, -4);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 1 }));
  floor.receiveShadow = true;
  scene.add(sun, rim, floor);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, enablePan: false, minDistance: 2.4, maxDistance: 9, minPolarAngle: 0.35, maxPolarAngle: 1.62, autoRotate: !calm, autoRotateSpeed: 0.9 });
  controls.addEventListener('start', () => { controls.autoRotate = false; });

  let shown = null, action = 'stand', gait = 0, last = 0, frame = 0;
  const does = { ...still };

  function show(id, colour) {
    if (shown) {
      scene.remove(shown.stand);
      shown.stand.traverse((node) => { if (node.isMesh) { node.geometry.dispose(); node.material.dispose(); } });
    }
    const model = (MODELS[id] ?? NATIVE_MODELS[id])();
    const material = coat(Boolean(SPECIES[id].flies));
    const nodes = [];
    model.root.traverse((node) => { if (node.userData.geometry) nodes.push(node); });
    for (const node of nodes) {
      const mesh = new THREE.Mesh(refine(node.userData.geometry), material);
      mesh.castShadow = mesh.receiveShadow = true;
      node.add(mesh);
    }
    Object.assign(does, still);
    action = 'stand';
    gait = 0;
    model.pose({ ...does, gait, antlered: 1, time: 0 });
    // Every animal fills the picture, however small it is.
    const stand = new THREE.Group();
    stand.add(model.root);
    stand.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(stand), size = box.getSize(new THREE.Vector3());
    const scale = 2.05 / Math.max(size.y, size.z * 0.85, size.x);
    stand.scale.setScalar(scale);
    const centre = box.getCenter(new THREE.Vector3());
    // Perched birds are made to sit above their feet.
    model.root.position.set(0, -box.min.y, -centre.z);
    scene.add(stand);
    shown = { model, stand, scale, high: size.y * scale };
    floor.material.color.set(colour);
    controls.target.set(0, shown.high * 0.5, 0);
    camera.position.set(3.4, shown.high * 0.5 + 1.1, 3.9);
    controls.autoRotate = !calm;
    resize();
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // A narrow picture needs a wider view to hold the whole animal.
    camera.fov = camera.aspect < 1.05 ? Math.min(56, 30 / camera.aspect * 1.05) : 30;
    // On a small picture the buttons cover the bottom, so the animal stands above them.
    const covered = height < 480 ? 52 : 0;
    camera.fov *= 1 + (covered / height) * 0.9;
    camera.setViewOffset(width, height, 0, covered / 2, width, height);
    camera.updateProjectionMatrix();
  }
  const watcher = new ResizeObserver(resize);
  watcher.observe(canvas);

  function draw(now) {
    frame = requestAnimationFrame(draw);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!shown) return;
    const { does: goal, pace = 0 } = ACTIONS[action];
    for (const part of Object.keys(does)) does[part] += ((goal[part] ?? 0) - does[part]) * (1 - Math.exp(-dt * 6));
    const { model } = shown;
    gait += dt * pace * model.cadence * (1 - does.run * 0.25) * 0.75;
    model.pose({ ...does, gait, antlered: 1, time: now / 1000 });
    model.root.position.y = shown.lift ?? (shown.lift = model.root.position.y);
    model.root.position.y += (Math.sin(Math.PI * (gait % 1)) * model.hop * (1 + does.run * 0.8) * does.walk + does.fly * (0.6 + Math.sin(now / 420) * 0.04)) * model.size;
    // Open wings need more room.
    shown.stand.scale.setScalar(shown.scale * (1 - 0.42 * does.fly));
    controls.update(dt);
    renderer.render(scene, camera);
  }
  frame = requestAnimationFrame((now) => { last = now; draw(now); });

  return {
    show,
    set action(name) { action = name; },
    get turning() { return controls.autoRotate; },
    dispose() {
      cancelAnimationFrame(frame);
      watcher.disconnect();
      controls.dispose();
      scene.environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
