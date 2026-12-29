import * as THREE from 'three';
import { CANOE } from '../core/boat.js';
import { SOFT_NOISE } from './close-up.js';
import { clothes, createPerson, lanternShape } from './person.js';
import { inWeather, wetUniforms } from './wet.js';

// A canoe of canvas over cedar, with its paddle, and whoever sits in it. The water is at y = 0,
// and the bow lies towards +Z.
const HULL = '#33533f', CEDAR = '#a8703f', RIB = '#bd8450', RAIL = '#6d4526', SHAFT = '#b98a55', BLADE = '#a8733f', GRIP = '#4a3524';
const PADDLE = 1.14, HIPS = 0.2;

// Its shape: half the width, the height of its rim and of its bottom, from the stern, -1, to the bow, 1.
const wide = (t) => Math.max(0.006, CANOE.wide * (1 - Math.abs(t) ** 2.5) ** 0.66);
const rim = (t) => 0.2 + 0.15 * Math.abs(t) ** 3.2;
const keel = (t) => -CANOE.draught + 0.24 * Math.max(0, (Math.abs(t) - 0.62) / 0.38) ** 2.2;
// A place on its skin. u goes from one rim, -1, over the bottom to the other. thin: how far inside.
function skin(t, u, thin) {
  const a = Math.abs(u) * (Math.PI / 2), w = Math.max(0.002, wide(t) - thin), low = keel(t) + thin;
  return [Math.sign(u) * w * Math.sin(a) ** 0.72, low + (rim(t) - low) * (1 - Math.cos(a)) ** 1.25, t * (CANOE.long - thin)];
}

// A sheet of so many squares. at(u, v) gives a place for each corner, both from 0 to 1.
export function sheet(across, along, at, turned = false) {
  const spots = [], uv = [], index = [];
  for (let j = 0; j <= along; j++) for (let i = 0; i <= across; i++) { spots.push(...at(i / across, j / along)); uv.push(i / across, j / along); }
  for (let j = 0; j < along; j++) for (let i = 0; i < across; i++) {
    const a = j * (across + 1) + i, b = a + 1, c = a + across + 1, d = c + 1;
    index.push(...(turned ? [a, b, c, b, d, c] : [a, c, b, b, c, d]));
  }
  const made = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(spots, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  made.setIndex(index);
  made.computeVertexNormals();
  return made;
}
// Joins shapes that each have one colour. kind: what they are made of, for the material.
export function gather(parts, name = 'kind') {
  const lists = { position: [], normal: [], color: [], [name]: [] }, tint = new THREE.Color();
  for (const [shape, hex, kind = 0] of parts) {
    const flat = shape.index ? shape.toNonIndexed() : shape, count = flat.getAttribute('position').count;
    if (!flat.getAttribute('normal')) flat.computeVertexNormals();
    lists.position.push(...flat.getAttribute('position').array);
    lists.normal.push(...flat.getAttribute('normal').array);
    tint.set(hex);
    for (let i = 0; i < count; i++) { lists.color.push(tint.r, tint.g, tint.b); lists[name].push(kind); }
  }
  const made = new THREE.BufferGeometry();
  for (const [key, list] of Object.entries(lists)) made.setAttribute(key, new THREE.Float32BufferAttribute(list, key === name ? 1 : 3));
  return made;
}

// Wood with a grain that runs along one axis, in planks where kind is 1, and painted canvas where it is 2.
export function timbered(along) {
  const material = inWeather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide })), air = material.onBeforeCompile;
  material.onBeforeCompile = (shader) => {
    air(shader);
    shader.uniforms.fibres = { value: new THREE.Vector3(...along) };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind;\nvarying float vKind;\nvarying vec3 vPlace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = kind;\nvPlace = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 fibres;
        varying float vKind;
        varying vec3 vPlace;
        float relief = 0.0;
        ${SOFT_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float planked = 1.0 - min(1.0, abs(vKind - 1.0)), painted = step(1.5, vKind);
        float fibre = soft(vPlace * fibres) * 0.6 + soft(vPlace * fibres * 2.7 + 5.0) * 0.4, blotch = soft(vPlace * 5.0 + 2.0);
        float seam = abs(fract((vPlace.x + 0.4 * vPlace.y * sign(vPlace.x)) * 17.0) - 0.5), sharp = 1.0 - smoothstep(0.004, 0.016, fwidth(vPlace.x) + fwidth(vPlace.y));
        float gap = planked * (1.0 - smoothstep(0.02, 0.07, seam)) * sharp;
        float scuffs = smoothstep(0.62, 0.8, soft(vPlace * vec3(26.0, 60.0, 5.0)) * 0.7 + blotch * 0.3) * painted;
        diffuseColor.rgb *= mix((0.62 + 0.62 * fibre) * (0.86 + 0.28 * blotch), 0.82 + 0.3 * blotch, painted);
        diffuseColor.rgb *= 1.0 - 0.65 * gap;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.4, 0.33), scuffs * 0.4);
        relief = (1.0 - painted) * (fibre * 0.5 - gap * 1.4);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 across = dFdx(-vViewPosition), down = dFdy(-vViewPosition), r1 = cross(down, normal), r2 = cross(normal, across);
        float size = dot(across, r1);
        normal = normalize(abs(size) * normal - sign(size) * (dFdx(relief) * r1 + dFdy(relief) * r2) * 0.004);`);
  };
  material.customProgramCacheKey = () => 'timbered';
  return material;
}

const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const line = (points, r, sides = 6, steps = 40) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((at) => new THREE.Vector3(...at))), steps, r, sides);
let shapes = null;
function parts() {
  if (shapes) return shapes;
  const span = (v) => v * 2 - 1, ends = (t) => t * 0.997;
  const hull = gather([
    [sheet(20, 46, (u, v) => skin(ends(span(v)), span(u), 0), true), HULL, 2],
    [sheet(18, 40, (u, v) => skin(span(v) * 0.985, span(u), 0.014)), CEDAR, 1],
    // Ribs, bent from one rim to the other.
    ...Array.from({ length: 17 }, (_, i) => (i / 16) * 1.7 - 0.85).map((t) => [sheet(16, 1, (u, v) => skin(t + (v - 0.5) * 0.034, span(u), 0.021)), RIB]),
    // The rim on both sides, thicker outside.
    ...[-1, 1].flatMap((s) => [
      [line(Array.from({ length: 23 }, (_, i) => (i / 11 - 1) * 0.998).map((t) => [s * (wide(t) + 0.003), rim(t), t * CANOE.long]), 0.0165, 7, 60), RAIL],
      [line(Array.from({ length: 21 }, (_, i) => (i / 10 - 1) * 0.94).map((t) => [s * (wide(t) - 0.022), rim(t) - 0.006, t * CANOE.long]), 0.011, 6, 50), RIB],
    ]),
    // The stems, where both sides meet.
    ...[-1, 1].map((s) => [line([0, 0.25, 0.5, 0.75, 1].map((v) => [0, keel(s) + (rim(s) + 0.012 - keel(s)) * v, s * (CANOE.long - 0.002)]), 0.017, 7, 12), RAIL]),
    // Little decks at both ends, two seats and a yoke between them.
    ...[-1, 1].map((s) => [sheet(6, 6, (u, v) => { const t = s * (0.86 + 0.137 * v); return [span(u) * wide(t), rim(t) + 0.012 * (1 - span(u) ** 2), t * CANOE.long]; }, s > 0), RAIL]),
    ...[[CANOE.seat, 0.2], [0.72, 0.17]].flatMap(([z, deep]) => { const w = wide(z / CANOE.long) * 1.86; return [[box(w, 0.018, deep, 0, HIPS - 0.095, z), CEDAR], [box(w, 0.026, 0.018, 0, HIPS - 0.1, z - deep / 2), RAIL], [box(w, 0.026, 0.018, 0, HIPS - 0.1, z + deep / 2), RAIL]]; }),
    [box(wide(0.03) * 1.94, 0.02, 0.055, 0, rim(0) - 0.022, 0.05), RAIL],
  ]);
  // Keeps the lake out of it: hides the water behind this lid without being seen itself.
  const lid = sheet(1, 40, (u, v) => { const t = span(v) * 0.985; return [span(u) * (wide(t) - 0.004), rim(t) - 0.004, t * CANOE.long]; });
  // The paddle hangs down from its grip.
  const blade = (s) => sheet(8, 16, (u, v) => {
    const half = 0.066 * Math.sin(Math.PI * Math.min(1, 0.14 + v * 0.8)) ** 0.55 * (v > 0.93 ? 1 - (v - 0.93) * 4 : 1);
    return [span(u) * half, -PADDLE + 0.36 * (1 - v), s * (0.0035 + 0.008 * (1 - v) * (1 - span(u) ** 2))];
  }, s < 0);
  const paddle = gather([
    [new THREE.CylinderGeometry(0.0125, 0.0125, PADDLE - 0.3, 9).translate(0, -(PADDLE - 0.3) / 2, 0), SHAFT],
    [new THREE.CylinderGeometry(0.015, 0.015, 0.085, 9).rotateZ(Math.PI / 2).translate(0, 0.004, 0), GRIP],
    [blade(1), BLADE], [blade(-1), BLADE],
  ]);
  const wood = timbered([42, 42, 5]), stick = timbered([60, 6, 60]);
  shapes = { hull, lid, paddle, wood, stick, lantern: lanternShape(), brass: clothes(), unseen: new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, side: THREE.DoubleSide }) };
  return shapes;
}

const ease = (from, to, dt, speed) => from + (to - from) * (1 - Math.exp(-dt * speed));
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

export function createCanoes() {
  const group = new THREE.Group(), lids = new THREE.Group(), paddler = createPerson({ driver: true, own: true });
  group.add(lids, paddler.group);
  let all = [], side = 1, much = 0, lean = 0, dressed = false;

  // canoes: { x, y, yaw } of each.
  function begin(canoes) {
    for (const { body, lid } of all) { group.remove(body); lids.remove(lid); }
    all = canoes.map((at, i) => {
      const { hull, lid, paddle, wood, stick, unseen, lantern, brass } = parts(), body = new THREE.Group(), seat = new THREE.Object3D();
      const add = (shape, material) => { const mesh = new THREE.Mesh(shape, material); mesh.castShadow = mesh.receiveShadow = true; body.add(mesh); return mesh; };
      add(hull, wood);
      const cover = new THREE.Mesh(lid, unseen);
      cover.renderOrder = -1;
      cover.matrixAutoUpdate = false;
      lids.add(cover);
      seat.position.set(0, HIPS - 0.3, CANOE.seat);
      body.add(seat);
      group.add(body);
      body.rotation.order = 'YXZ';
      // A lantern on the bow, for the night.
      const light = add(lantern, brass);
      light.position.set(0, rim(0.88) + 0.19, CANOE.long * 0.88);
      return { at, body, lid: cover, seat, light, paddle: add(paddle, stick), sway: i * 2.3, pitch: 0 };
    });
    // The paddler is sewn beforehand, as that takes a moment.
    if (all.length && !dressed) { dressed = true; paddler.update({ x: 0, h: 0, z: 0, facing: 0, speed: 0, far: 0, yaw: 0, tilt: 0 }, 0); }
    side = 1;
    much = 0;
  }

  const H = new THREE.Vector3(), B = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), turn = new THREE.Matrix4();
  // Where the paddle is at each moment of a stroke, and how far forward the paddler reaches for it.
  function stroke(paddle, { phase, side: on, much: works }, dt) {
    side = ease(side, -on, dt, 7);
    much = ease(much, works, dt, 5);
    const pull = smooth(0.08, 0.58, phase), back = smooth(0.58, 0.97, phase), z = mix(mix(0.78, -0.1, pull), 0.78, back), out = Math.sin(back * Math.PI);
    const dip = smooth(0.03, 0.13, phase) * (1 - smooth(0.54, 0.64, phase));
    H.set(side * 0.1, HIPS + 0.45, CANOE.seat + mix(mix(0.42, 0.25, pull), 0.42, back));
    B.set(side * (0.45 + 0.16 * out), mix(0.03 + 0.1 * out, -0.3, dip), CANOE.seat + z);
    // Across the knees while it rests.
    H.lerp(X.set(-side * 0.2, HIPS + 0.2, CANOE.seat + 0.27), 1 - much);
    B.lerp(X.set(side * 0.85, HIPS + 0.13, CANOE.seat + 0.5), 1 - much);
    Y.copy(H).sub(B).normalize();
    Z.set(0, 0, 1).addScaledVector(Y, -Y.z).normalize();
    X.crossVectors(Y, Z);
    paddle.position.copy(H);
    paddle.quaternion.setFromRotationMatrix(turn.makeBasis(X, Y, Z));
    return { side, much, reach: 1 - pull + back };
  }

  // rows: { boat, phase, side, much, speed } of the one that is paddled, with inside: seen through the
  // paddler's own eyes. level: of the water. Returns nothing.
  function update(dt, time, { half, level, depth, rows = null, lit = false, night = 0, wind = 0, look = 0, tilt = 0, seen = true }) {
    paddler.group.visible = Boolean(rows);
    for (const one of all) {
      const { at, body } = one, mine = rows?.boat === at, sin = Math.sin(at.yaw), cos = -Math.cos(at.yaw);
      // Its ends rest on the ground where that is higher than the water carries it.
      const lies = (along) => Math.max(0, CANOE.draught - 0.02 - (depth(at.x + sin * along, at.y + cos * along) ?? 0) - (Math.abs(along) > 1 ? 0.13 : 0));
      const bow = lies(1.35), stern = lies(-1.35), floats = bow + stern < 0.02 ? 1 : 0.15;
      const waves = (0.5 + wind) * floats;
      one.sway += dt;
      one.pitch = ease(one.pitch, Math.atan2(stern - bow, 2.7), dt, 9);
      lean = mine ? ease(lean, (rows.much > 0.2 ? rows.side * 0.03 : 0) + Math.max(-0.05, Math.min(0.05, rows.turning * 0.05)), dt, 2) : lean;
      body.position.set(at.x - half, level + Math.max((bow + stern) / 2, lies(0)) + Math.sin(one.sway * 1.3) * 0.009 * waves, at.y - half);
      body.rotation.set(one.pitch + Math.sin(one.sway * 0.9) * 0.008 * waves, Math.PI - at.yaw, Math.sin(one.sway * 1.17 + 1) * 0.026 * waves + (mine ? lean : 0));
      if (!mine) {
        one.paddle.position.set(0.1, HIPS - 0.075, 0.45);
        one.paddle.rotation.set(Math.PI / 2 - 0.02, 0, 0.06);
      }
      const holds = mine ? stroke(one.paddle, rows, dt) : null;
      body.updateMatrixWorld(true);
      one.light.visible = Boolean(mine && lit);
      if (one.light.visible) {
        one.light.localToWorld(wetUniforms.lampAt.value.set(0, -0.08, 0));
        wetUniforms.lampRound.value = 1;
        wetUniforms.lampOn.value = (0.12 + 0.88 * night) * 2.1 * (1 + 0.05 * Math.sin(time * 9.3));
      }
      one.lid.matrix.copy(body.matrixWorld);
      one.lid.matrixWorldNeedsUpdate = true;
      if (mine) paddler.update({ headless: !seen, x: 0, h: 0, z: 0, facing: at.yaw, speed: 0, far: 0, running: false, grounded: true, wet: false, seated: true, yaw: look, tilt, seat: one.seat, paddle: { object: one.paddle, ...holds } }, dt);
    }
  }
  return { group, lids, begin, update };
}
