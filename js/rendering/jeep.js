import * as THREE from 'three';
import { SAFARI } from '../core/safari.js';
import { refine, SOFT_NOISE } from './close-up.js';
import { merge } from './models.js';
import { createPerson } from './person.js';
import { inWeather, wetUniforms } from './wet.js';

const PAINT = '#6f7350', DARK = '#4d5138', STEEL = '#8b8f90', IRON = '#2f3133', RUBBER = '#1f1f1f', RIM = '#c9c2a8', SEAT = '#7b5638', WELT = '#5d3f29', CANVAS = '#a39468', FLOOR = '#3d3a33', WOOD = '#8a6a45', RED = '#8c2b22', AMBER = '#c98a2e', LAMP = '#e9e6d4', CAN = '#5c6b46', DIAL = '#e6dfc8';
// Where the wheels stand, and where people sit.
const TRACK = 0.53, AXLE = SAFARI.axles / 2, WHEEL = 0.3;
// How far the windscreen is turned down.
const FOLDED = 1.5;
const SEATS = { driver: [-0.27, 0.44, -0.12], guest: [0.27, 0.44, -0.12] };
export const EYES_IN_JEEP = { x: 0.27, y: 1.4, z: -0.02 };
// A little further back, so that the wheel and the bonnet are in view.
export const EYES_AT_WHEEL = { x: -0.27, y: 1.5, z: -0.22 };

const both = (make) => [-1, 1].flatMap(make);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const rod = (r, long, sides = 12) => new THREE.CylinderGeometry(r, r, long, sides);
const across = (r, long, sides) => rod(r, long, sides).rotateZ(Math.PI / 2);
const along = (r, long, sides) => rod(r, long, sides).rotateX(Math.PI / 2);
// A box with soft edges.
function rounded(w, h, d, edge = 0.03, cuts = 4) {
  const made = new THREE.BoxGeometry(w, h, d, cuts, cuts, cuts), at = made.getAttribute('position'), v = new THREE.Vector3(), core = new THREE.Vector3();
  const half = [w / 2 - edge, h / 2 - edge, d / 2 - edge].map((value) => Math.max(0, value));
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i);
    // Dots near an edge gather around it.
    const pull = (value, side) => Math.sign(value) * Math.min(Math.abs(value) > side * 0.45 ? side + edge : Math.abs(value), side + edge);
    v.set(pull(v.x, half[0]), pull(v.y, half[1]), pull(v.z, half[2]));
    core.set(THREE.MathUtils.clamp(v.x, -half[0], half[0]), THREE.MathUtils.clamp(v.y, -half[1], half[1]), THREE.MathUtils.clamp(v.z, -half[2], half[2]));
    v.sub(core);
    if (v.lengthSq() > 0) v.setLength(edge);
    v.add(core);
    at.setXYZ(i, v.x, v.y, v.z);
  }
  return made;
}
function tube(points, r, sides = 8) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.15);
  return new THREE.TubeGeometry(curve, points.length * 7, r, sides);
}
// A flat plate with an outline of its own, as thick as deep along X.
function plate(outline, deep) {
  const shape = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y)));
  return new THREE.ExtrudeGeometry(shape, { depth: deep, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1, curveSegments: 8 }).rotateY(-Math.PI / 2).translate(deep / 2, 0, 0);
}
// Half a hoop over a wheel.
function arch(r, wide, thick = 0.018, from = 0.12, to = Math.PI - 0.12) {
  const steps = 14, outline = [];
  for (let i = 0; i <= steps; i++) { const a = from + ((to - from) * i) / steps; outline.push([Math.cos(a) * (r + thick), Math.sin(a) * (r + thick)]); }
  for (let i = steps; i >= 0; i--) { const a = from + ((to - from) * i) / steps; outline.push([Math.cos(a) * r, Math.sin(a) * r]); }
  return plate(outline, wide);
}

// The body of an old open field car. It faces +Z and drives on the right-hand side, so its
// driver sits at -X. The ground is at y = 0.
function bodyParts() {
  const W = 0.56;
  const paint = [
    // The tub: sides with low cuts to climb in, the back, and the wall behind the engine.
    ...both((s) => [
      [plate([[-1.2, 0.4], [0.46, 0.4], [0.46, 0.86], [0.36, 0.86], [0.3, 0.66], [0.22, 0.6], [-0.2, 0.6], [-0.3, 0.68], [-0.36, 0.84], [-1.2, 0.84]], 0.03), PAINT, s * W, 0, 0],
      [box(0.045, 0.022, 0.86), PAINT, s * W, 0.85, -0.78],
      [arch(0.36, 0.17), DARK, s * (W + 0.05), 0.27, -AXLE],
      // Boxes over the back wheels.
      [rounded(0.2, 0.3, 0.72, 0.03), DARK, s * 0.44, 0.6, -0.84],
      // Mudguards in front, bent down at both ends.
      [rounded(0.24, 0.024, 0.62, 0.01), PAINT, s * 0.53, 0.695, 0.86],
      [rounded(0.24, 0.024, 0.2, 0.01).rotateX(0.75), PAINT, s * 0.53, 0.63, 1.225],
      [rounded(0.24, 0.024, 0.28, 0.01).rotateX(-1.05), PAINT, s * 0.53, 0.58, 0.49],
      [box(0.022, 0.12, 0.6), PAINT, s * 0.41, 0.66, 0.86],
    ]),
    [box(W * 2, 0.44, 0.03), PAINT, 0, 0.63, -1.2],
    [box(W * 2 - 0.08, 0.035, 0.02), DARK, 0, 0.7, -1.222],
    [box(W * 2, 0.4, 0.03), PAINT, 0, 0.66, 0.47],
    // The bonnet, a little narrower in front, with a ridge, louvres and catches.
    [(() => { const g = rounded(0.82, 0.24, 0.74, 0.05, 6), at = g.getAttribute('position'); for (let i = 0; i < at.count; i++) { const t = at.getZ(i) / 0.74 + 0.5; at.setX(i, at.getX(i) * (1 - 0.13 * t)); at.setY(i, at.getY(i) - 0.035 * t * t + 0.012 * (1 - (at.getX(i) / 0.41) ** 2)); } return g; })(), PAINT, 0, 0.765, 0.82],
    [rounded(0.05, 0.02, 0.66, 0.008), PAINT, 0, 0.893, 0.8],
    ...both((s) => [0, 1, 2, 3, 4].map((i) => [box(0.012, 0.075, 0.018), DARK, s * (0.402 - i * 0.004), 0.77, 0.62 + i * 0.05])),
    // The face: a plate with seven slits.
    [rounded(0.72, 0.34, 0.05, 0.02), PAINT, 0, 0.7, 1.185],
    // Dashboard and its rim.
    [rounded(W * 2 - 0.04, 0.15, 0.07, 0.02), DARK, 0, 0.83, 0.41],
    [rounded(W * 2 + 0.02, 0.035, 0.1, 0.015), PAINT, 0, 0.88, 0.44],
    // A frame around the windscreen, folded down onto the bonnet as on every safari, to see more.
    ...[[[0, 0.012, 0], [W * 2 - 0.04, 0.04, 0.03]], [[0, 0.52, 0], [W * 2 - 0.04, 0.035, 0.03]], [[0, 0.26, 0], [0.028, 0.5, 0.028]], [[-W + 0.035, 0.26, 0], [0.035, 0.54, 0.03]], [[W - 0.035, 0.26, 0], [0.035, 0.54, 0.03]]].map(([[x, y, z], size]) => [rounded(...size, 0.008, 2).translate(x, y, z).rotateX(FOLDED), PAINT, 0, 0.93, 0.45]),
    [rounded(0.13, 0.3, 0.09, 0.02), CAN, 0.42, 0.7, -1.28],
    ...[-0.04, 0, 0.04].map((x) => [box(0.02, 0.018, 0.075), CAN, 0.42 + x, 0.872, -1.28]),
  ];
  const rough = [
    [box(W * 2 - 0.03, 0.025, 1.62), FLOOR, 0, 0.415, -0.36],
    ...both((s) => [[box(0.07, 0.07, 2.4), IRON, s * 0.3, 0.355, 0.0]]),
    [box(0.76, 0.05, 0.05), IRON, 0, 0.36, 1.12], [box(0.76, 0.05, 0.05), IRON, 0, 0.36, -1.1],
    // Seats with welts, the back one for whatever comes along.
    ...both((s) => [
      [rounded(0.4, 0.115, 0.4, 0.045), SEAT, s * 0.27, 0.64, -0.12],
      [rounded(0.4, 0.44, 0.105, 0.045).rotateX(-0.16), SEAT, s * 0.27, 0.86, -0.36],
      ...[-0.12, 0, 0.12].map((x) => [box(0.006, 0.006, 0.36), WELT, s * 0.27 + x, 0.699, -0.12]),
      ...[-0.12, 0, 0.12].map((x) => [box(0.006, 0.4, 0.006).rotateX(-0.16), WELT, s * 0.27 + x, 0.865, -0.305]),
      [rounded(0.34, 0.16, 0.32, 0.02), FLOOR, s * 0.27, 0.51, -0.12],
      [rounded(0.05, 0.09, 0.012, 0.005), IRON, s * 0.3, 0.42, -1.32],
      [box(0.2, 0.2, 0.014), RUBBER, s * 0.56, 0.32, -1.24],
    ]),
    [rounded(0.62, 0.1, 0.3, 0.04), SEAT, 0, 0.66, -0.82],
    [rounded(0.62, 0.32, 0.08, 0.035).rotateX(-0.12), SEAT, 0, 0.84, -1.02],
    // The rolled-up roof, tied with straps.
    [across(0.075, 1.06, 14), CANVAS, 0, 0.93, -1.12],
    ...[-0.38, 0, 0.38].map((x) => [across(0.079, 0.03, 14), WELT, x, 0.93, -1.12]),
    // A crate, and the backpack of the guest.
    [rounded(0.3, 0.2, 0.24, 0.01), WOOD, -0.16, 0.81, -0.82], ...[-0.06, 0.0, 0.06].map((y) => [box(0.306, 0.006, 0.246), WELT, -0.16, 0.81 + y, -0.82]),
    [rounded(0.26, 0.3, 0.19, 0.07), '#6d6844', 0.18, 0.86, -0.82], [rounded(0.27, 0.09, 0.2, 0.04), '#5b5738', 0.18, 1.0, -0.82],
    [across(0.045, 0.3, 12), '#8a5a3a', 0.18, 1.075, -0.83],
    // Shift stick and lever.
    [rod(0.009, 0.24, 8).rotateX(0.25), IRON, 0.0, 0.56, 0.1], [new THREE.SphereGeometry(0.022, 12, 8), RUBBER, 0.0, 0.68, 0.13],
    [rod(0.008, 0.16, 8).rotateX(0.5), IRON, 0.05, 0.52, 0.02], [new THREE.SphereGeometry(0.017, 10, 8), RED, 0.05, 0.59, 0.06],
    ...[0, 1, 2, 3, 4, 5, 6].map((i) => [rounded(0.028, 0.22, 0.02, 0.008), '#17181a', -0.186 + i * 0.062, 0.7, 1.205]),
    ...[-0.07, 0, 0.07].map((x) => [box(0.014, 0.004, 0.1), IRON, -0.27 + x, 0.475, 0.34]),
  ];
  const metal = [
    // Bumpers, tow hooks and a winch.
    [rounded(1.16, 0.09, 0.05, 0.015), IRON, 0, 0.44, 1.33], ...both((s) => [
      [box(0.05, 0.05, 0.2), IRON, s * 0.3, 0.44, 1.23], [new THREE.TorusGeometry(0.032, 0.01, 8, 14), RED, s * 0.38, 0.5, 1.345],
      [rounded(0.3, 0.075, 0.045, 0.012), IRON, s * 0.42, 0.44, -1.29],
      // Lamps in rings.
      [along(0.082, 0.03, 20), STEEL, s * 0.275, 0.745, 1.212], [along(0.035, 0.02, 14), STEEL, s * 0.275, 0.605, 1.212],
      [rounded(0.05, 0.08, 0.02, 0.006), STEEL, s * 0.49, 0.62, -1.222],
      // A step below each side, hinges, a grip and a mirror.
      [box(0.09, 0.016, 0.5), IRON, s * 0.6, 0.36, 0.03], [box(0.014, 0.05, 0.02), STEEL, s * 0.41, 0.8, 0.6],
      [tube([[s * 0.53, 0.95, 0.43], [s * 0.62, 1.0, 0.46], [s * 0.66, 1.08, 0.46]], 0.007), IRON, 0, 0, 0], [rounded(0.1, 0.075, 0.016, 0.007), IRON, s * 0.67, 1.11, 0.46], [rounded(0.088, 0.063, 0.004, 0.002, 2), '#b9c8cc', s * 0.67, 1.11, 0.45],
      // The bar over the seats, braced to the back.
      [tube([[s * 0.5, 0.84, -0.52], [s * 0.5, 1.2, -0.52], [s * 0.48, 1.52, -0.52], [s * 0.38, 1.6, -0.52], [0, 1.61, -0.52]], 0.026, 10), IRON, 0, 0, 0],
      [tube([[s * 0.46, 1.52, -0.54], [s * 0.48, 1.2, -0.84], [s * 0.5, 0.85, -1.1]], 0.021, 10), IRON, 0, 0, 0],
    ]),
    [across(0.045, 0.24, 14), STEEL, 0, 0.51, 1.27], ...both((s) => [[across(0.06, 0.02, 14), IRON, s * 0.13, 0.51, 1.27]]),
    // Below: axles, springs, the engine's sump and the exhaust.
    ...both((s) => [[across(0.032, 1.0, 10), IRON, 0, WHEEL, s * AXLE], [new THREE.SphereGeometry(0.085, 14, 10), IRON, s * 0.1, WHEEL, s * AXLE], ...both((t) => [[box(0.05, 0.02, 0.6), IRON, t * 0.3, 0.29, s * AXLE]])]),
    [along(0.024, 1.3, 10), STEEL, 0.36, 0.3, -0.55], [along(0.055, 0.36, 12), STEEL, 0.36, 0.3, -0.35], [rounded(0.3, 0.16, 0.5, 0.04), IRON, 0, 0.32, 0.55],
    // Dials, wipers and an aerial.
    ...[[-0.27, 0.045], [-0.15, 0.028], [-0.39, 0.028], [-0.06, 0.022]].flatMap(([x, r]) => [[along(r + 0.006, 0.01, 18), STEEL, x, 0.84, 0.371], [along(r, 0.012, 18), DIAL, x, 0.84, 0.3695], [box(0.003, r * 0.8, 0.002).rotateZ(0.7), RED, x, 0.84, 0.3625]]),
    ...both((s) => [[box(0.006, 0.26, 0.006).rotateZ(s * 0.9).rotateX(FOLDED), IRON, s * 0.2, 0.952, 0.56]]),
    [rod(0.0045, 0.9, 6), IRON, 0.52, 1.28, 0.5], [rounded(0.16, 0.06, 0.01, 0.004), DIAL, -0.2, 0.52, -1.225],
    [across(0.018, 0.5, 10), STEEL, 0.27, 0.85, 0.36],
  ];
  const lamps = both((s) => [[new THREE.SphereGeometry(0.074, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1).rotateX(Math.PI / 2), LAMP, s * 0.275, 0.745, 1.225], [new THREE.SphereGeometry(0.03, 12, 8).scale(1, 1, 0.5), AMBER, s * 0.275, 0.605, 1.222], [rounded(0.036, 0.034, 0.016, 0.006), RED, s * 0.49, 0.64, -1.234], [rounded(0.036, 0.024, 0.016, 0.006), AMBER, s * 0.49, 0.6, -1.234]]);
  return { paint, rough, metal, lamps };
}

// A tyre with a deep tread on a steel rim. It turns around X.
function wheelParts() {
  const tyre = new THREE.LatheGeometry([[0.165, -0.075], [0.2, -0.088], [0.25, -0.092], [0.28, -0.08], [0.291, -0.06], [0.291, 0.06], [0.28, 0.08], [0.25, 0.092], [0.2, 0.088], [0.165, 0.075]].map(([r, x]) => new THREE.Vector2(r, x)), 32).rotateZ(Math.PI / 2);
  const rim = new THREE.LatheGeometry([[0.0, 0.03], [0.05, 0.034], [0.06, 0.018], [0.11, 0.006], [0.135, 0.022], [0.15, 0.07], [0.172, 0.078], [0.168, -0.075], [0.15, -0.07], [0.0, -0.02]].map(([r, x]) => new THREE.Vector2(Math.max(0.0001, r), x)), 24).rotateZ(-Math.PI / 2);
  return [
    [tyre, RUBBER, 0, 0, 0], [rim, RIM, 0, 0, 0],
    // Lugs that take turns on each side.
    ...Array.from({ length: 44 }, (_, i) => { const a = (i / 44) * Math.PI * 2, s = i % 2 ? 1 : -1; return [box(0.075, 0.022, 0.024).rotateY(s * 0.35).translate(s * 0.047, 0.293, 0).rotateX(a), RUBBER, 0, 0, 0]; }),
    ...Array.from({ length: 5 }, (_, i) => { const a = (i / 5) * Math.PI * 2; return [across(0.009, 0.02, 6), STEEL, 0.026, Math.cos(a) * 0.082, Math.sin(a) * 0.082]; }),
    ...Array.from({ length: 5 }, (_, i) => { const a = ((i + 0.5) / 5) * Math.PI * 2; return [across(0.016, 0.004, 10), IRON, 0.022, Math.cos(a) * 0.115, Math.sin(a) * 0.115]; }),
  ];
}
const steering = () => [
  [new THREE.TorusGeometry(0.155, 0.012, 10, 32), IRON, 0, 0, 0], [along(0.032, 0.03, 14), IRON, 0, 0, 0],
  ...[0, 1, 2].map((i) => [box(0.012, 0.15, 0.008).translate(0, 0.075, 0).rotateZ((i / 3) * Math.PI * 2 + Math.PI), STEEL, 0, 0, 0]),
];

// Paint, rubber, leather and steel that have seen a lot of dirt roads: dust above, and mud
// further down. metal and rough as usual.
export const mudUniforms = { mudWet: { value: 0 } };
function worn(options, dirt) {
  const material = inWeather(new THREE.MeshStandardMaterial({ vertexColors: true, ...options })), air = material.onBeforeCompile;
  material.onBeforeCompile = (shader) => {
    air(shader);
    Object.assign(shader.uniforms, mudUniforms, { dirt: { value: dirt } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSpot;\nvarying vec3 vLies;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position;\nvLies = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vSpot;
        varying vec3 vLies;
        uniform float dirt;
        uniform float mudWet;
        float muddy = 0.0;
        ${SOFT_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float specks = soft(vSpot * 38.0), cloudy = soft(vSpot * 7.0);
        diffuseColor.rgb *= 0.88 + 0.16 * cloudy + 0.08 * (soft(vSpot * 120.0) - 0.5);
        // Thrown up by the wheels, and settled on whatever faces the sky.
        muddy = dirt * smoothstep(0.62, 0.2, vSpot.y + (cloudy - 0.5) * 0.36 + (specks - 0.5) * 0.3);
        float dust = dirt * (0.12 + 0.3 * smoothstep(0.35, 0.8, cloudy) * smoothstep(0.2, 0.9, vLies.y)) * (1.0 - mudWet);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.33, 0.22), dust);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.33, 0.23, 0.14), vec3(0.14, 0.09, 0.055), mudWet) * (0.75 + 0.5 * specks), muddy * 0.9);
        muddy = max(muddy, dust);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, mix(1.0, 0.45, mudWet), muddy);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - muddy;');
  };
  material.customProgramCacheKey = () => 'worn';
  return material;
}

// How bright the headlights are.
const LAMPS = 2.6;

const smooth = (parts) => refine(merge(parts), 0);

export function createJeep() {
  const group = new THREE.Group(), body = new THREE.Group();
  group.visible = false;
  // Its driver, or the player in the same seat.
  const driver = createPerson({ driver: true }), player = createPerson({ driver: true, own: true }), hands = new THREE.Group();
  hands.add(driver.group, player.group);
  let wheels = null, turning = null, lights = null, seats = null;
  // How the springs give way: up and down, forward and to the side, each with its speed.
  const give = { up: 0, upBy: 0, pitch: 0, pitchBy: 0, roll: 0, rollBy: 0 };
  let last = null, rolled = 0, fresh = true, ran = 0;

  // Built for the first ride.
  function prepare() {
    const { paint, rough, metal, lamps } = bodyParts();
    const add = (geometry, material, to = body) => { const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = mesh.receiveShadow = true; to.add(mesh); return mesh; };
    const steel = worn({ roughness: 0.42, metalness: 0.45, side: THREE.DoubleSide }, 0.8);
    add(smooth(paint), worn({ roughness: 0.5, metalness: 0.08, side: THREE.DoubleSide }, 1));
    add(smooth(rough), worn({ roughness: 0.92, side: THREE.DoubleSide }, 0.35));
    add(smooth(metal), steel);
    const shining = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, emissive: '#fff2cc', emissiveIntensity: 0 });
    // White lamps shine white, and the ones at the back red and amber.
    shining.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;'); };
    lights = add(smooth(lamps), shining);
    // Two panes of glass that hardly show, but for a gleam.
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 0.5).translate(0, 0.27, 0).rotateX(FOLDED), new THREE.MeshStandardMaterial({ color: '#dfeef0', transparent: true, opacity: 0.09, roughness: 0.05, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false }));
    glass.position.set(0, 0.93, 0.45);
    glass.renderOrder = 7;
    body.add(glass);
    turning = add(smooth(steering()), steel, new THREE.Group());
    turning.parent.position.set(SEATS.driver[0], 0.985, 0.235);
    turning.parent.rotation.x = 0.5;
    body.add(turning.parent);
    const wheel = smooth(wheelParts()), rubber = worn({ roughness: 0.9 }, 0.9);
    // The spare one hangs at the back.
    const spare = add(wheel, rubber);
    spare.position.set(-0.12, 0.72, -1.32);
    spare.rotation.y = Math.PI / 2;
    wheels = [[TRACK, AXLE], [-TRACK, AXLE], [TRACK, -AXLE], [-TRACK, -AXLE]].map(([x, z]) => {
      const hub = new THREE.Group();
      hub.position.set(x, WHEEL, z);
      hub.rotation.order = 'YXZ';
      const mesh = add(wheel, rubber, hub);
      // The dish faces outwards.
      mesh.rotation.y = x > 0 ? 0 : Math.PI;
      group.add(hub);
      return { hub, x, z, front: z > 0, h: 0 };
    });
    seats = Object.fromEntries(Object.entries(SEATS).map(([who, at]) => { const seat = new THREE.Object3D(); seat.position.set(...at); body.add(seat); return [who, seat]; }));
    // Beams, for the dark.
    const beam = new THREE.Mesh(new THREE.ConeGeometry(1.5, 6.5, 24, 1, true).translate(0, -3.25, 0).rotateX(-Math.PI / 2 - 0.05), new THREE.ShaderMaterial({
      uniforms: { much: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying float vFar; varying vec3 vN; varying vec3 vV; void main() { vFar = position.z / 6.5; vec4 at = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-at.xyz); gl_Position = projectionMatrix * at; }',
      fragmentShader: 'uniform float much; varying float vFar; varying vec3 vN; varying vec3 vV; void main() { float a = pow(1.0 - clamp(vFar, 0.0, 1.0), 1.6) * pow(abs(dot(normalize(vN), normalize(vV))), 1.5) * 0.3 * much; gl_FragColor = vec4(1.0, 0.92, 0.72, a); }',
    }));
    for (const s of [-1, 1]) { const one = beam.clone(); one.position.set(s * 0.275, 0.745, 1.25); one.renderOrder = 6; body.add(one); }
    lights.userData.beam = beam.material;
    group.add(body);
  }

  const spring = (value, dt, k, c) => { give[`${value}By`] += (-k * give[value] - c * give[`${value}By`]) * dt; give[value] += give[`${value}By`] * dt; };

  // drive: { x, y, yaw, steer, speed, far } in squares. footing(x, y) gives the ground there. Returns what is
  // thrown up: where the back wheels are.
  function update({ x, y, yaw, steer, speed, far }, dt, { half, footing, night, wet, look, own = false, inside = false }) {
    if (!wheels) prepare();
    mudUniforms.mudWet.value += ((wet ? 1 : 0) - mudUniforms.mudWet.value) * Math.min(1, dt * 0.5);
    const turn = Math.PI - yaw, cos = Math.cos(turn), sin = Math.sin(turn);
    // From the jeep to the world: +Z is ahead.
    const place = (px, pz) => [x + px * cos + pz * sin, y - px * sin + pz * cos];
    rolled += far;
    ran += (Math.min(1, speed) - ran) * Math.min(1, dt * 4);
    const slow = Math.min(1, speed / 1.2);
    for (const wheel of wheels) {
      const [wx, wy] = place(wheel.x, wheel.z), ground = footing(wx, wy) ?? footing(x, y);
      // Small stones and ruts, that no map knows of.
      const bump = (Math.sin(rolled * 5.1 + wheel.x * 9) * Math.sin(rolled * 2.3 + wheel.z * 5) + 0.5 * Math.sin(rolled * 11.7 + wheel.z * 7 + wheel.x * 3)) * 0.016 * slow;
      const h = (ground?.h ?? 0) + bump;
      wheel.h = fresh ? h : wheel.h + (h - wheel.h) * (1 - Math.exp(-dt * 26));
    }
    const [fl, fr, bl, br] = wheels.map((wheel) => wheel.h);
    const mean = (fl + fr + bl + br) / 4, pitch = Math.atan2((bl + br - fl - fr) / 2, SAFARI.axles), roll = Math.atan2((fl + bl - fr - br) / 2, TRACK * 2);
    if (last && dt > 0 && !fresh) {
      // The body lags behind its wheels, dips when it brakes, and leans out of bends.
      const push = (speed - last.speed) / dt, swing = Math.atan2(Math.sin(yaw - last.yaw), Math.cos(yaw - last.yaw)) / dt;
      give.up -= mean - last.mean;
      give.pitch -= (pitch - last.pitch) + push * 0.0009;
      give.roll -= (roll - last.roll) + swing * speed * 0.0016;
      for (let left = Math.min(dt, 0.1); left > 0; left -= 0.008) { const part = Math.min(left, 0.008); spring('up', part, 190, 11); spring('pitch', part, 130, 9); spring('roll', part, 130, 9); }
      give.up = Math.max(-0.07, Math.min(0.07, give.up));
    } else Object.assign(give, { up: 0, upBy: 0, pitch: 0, pitchBy: 0, roll: 0, rollBy: 0 });
    last = { mean, pitch, roll, speed, yaw };
    fresh = false;
    const now = performance.now() / 1000;
    group.position.set(x - half, mean, y - half);
    group.rotation.set(0, turn, 0);
    body.rotation.order = 'YXZ';
    // The engine shakes it a little, standing or not.
    body.position.y = give.up + Math.sin(now * 61) * 0.0011;
    body.rotation.set(pitch + give.pitch, 0, roll + give.roll + Math.sin(now * 47) * 0.0007);
    for (const wheel of wheels) {
      wheel.hub.position.y = WHEEL + wheel.h - mean;
      wheel.hub.rotation.set(0, wheel.front ? -steer : 0, 0);
      wheel.hub.children[0].rotation.order = 'YXZ';
      wheel.hub.children[0].rotation.x = ((wheel.x > 0 ? 1 : -1) * rolled) / WHEEL;
    }
    turning.rotation.z = -steer * 3.2;
    lights.material.emissiveIntensity = night * 2.6;
    lights.userData.beam.uniforms.much.value = night;
    group.updateMatrixWorld(true);
    // What they light up.
    body.localToWorld(wetUniforms.lampAt.value.set(0, 0.8, 1.2));
    wetUniforms.lampTo.value.set(0, -0.13, 1).transformDirection(body.matrixWorld);
    wetUniforms.lampRound.value = 0;
    wetUniforms.lampOn.value = night * LAMPS;
    driver.group.visible = !own;
    player.group.visible = own;
    (own ? player : driver).update({ headless: own && inside, x: 0, h: 0, z: 0, facing: yaw, speed: 0, far: 0, running: false, grounded: true, wet: false, seated: true, yaw: look, tilt: -0.05, seat: seats.driver, wheel: { rim: turning.parent, turned: -steer * 3.2 } }, dt);
    return [bl, br].map((h, i) => { const [wx, wy] = place(i ? -TRACK : TRACK, -AXLE); return { x: wx, y: wy, h }; });
  }

  const spot = new THREE.Vector3();
  return {
    group, driver: hands, update,
    get seat() { return seats?.guest ?? null; },
    // A place in the jeep, as it is in the world just now.
    at: ({ x, y, z }) => (wheels ? body.localToWorld(spot.set(x, y, z)) : spot.set(0, 0, 0)),
    get tilt() { return { pitch: body.rotation.x, roll: body.rotation.z }; },
    show(on) { if (!on) wetUniforms.lampOn.value = 0; group.visible = hands.visible = on; fresh = true; last = null; },
  };
}
