import * as THREE from 'three';
import { WATER_LEVEL } from '../config.js';
import { inside } from '../world/grid.js';
import { surfaceHeight } from './terrain.js';
import { waterUniforms } from './water-light.js';
import { AIR, wetUniforms } from './wet.js';

// How far the water reaches to each side, and how many strips that is drawn in.
const HALF = 1.5;
const STRIPS = 6;
const MIST_PER_FALL = 26;

const VERTEX = `
  attribute vec3 run; // squares travelled, place across from -1 to 1, how steep
  attribute float bed;
  uniform float waterTime;
  varying vec3 vRun;
  varying vec3 vSpot;
  varying float vDeep;
  #include <fog_pars_vertex>
  void main() {
    vRun = run;
    vec3 at = position;
    float still = 1.0 - run.z;
    at.y += (0.016 * sin(run.x * 5.0 - waterTime * 5.0) + 0.01 * sin(run.x * 8.0 + run.y * 6.0 - waterTime * 7.0)) * still;
    // Falling water bulges and shivers.
    at.y += run.z * 0.05 * sin(run.y * 9.0 + waterTime * 3.0);
    vSpot = at;
    vDeep = at.y - bed;
    vec4 mvPosition = modelViewMatrix * vec4(at, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const FRAGMENT = `
  ${AIR}
  uniform float waterTime;
  uniform vec3 daylight;
  uniform vec3 sky;
  varying vec3 vRun;
  varying vec3 vSpot;
  varying float vDeep;
  #include <fog_pars_fragment>
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  void main() {
    if (vDeep < 0.0) discard;
    float steep = smoothstep(0.12, 0.6, vRun.z);
    // Quick water is drawn out into long streaks.
    float quick = 1.6 + steep * 2.6;
    vec2 p = vec2(vRun.x * mix(1.3, 0.7, steep) - waterTime * quick, vRun.y * 7.0);
    float streak = noise(p) * 0.6 + noise(p * vec2(2.1, 2.3) + 7.0) * 0.4;
    vec3 color = mix(vec3(0.16, 0.56, 0.6), vec3(0.04, 0.29, 0.38), smoothstep(0.02, 0.2, vDeep)) * daylight;
    vec3 normal = normalize(cross(dFdx(vSpot), dFdy(vSpot)));
    vec3 view = normalize(cameraPosition - vSpot);
    color = mix(color, sky, 0.12 + 0.4 * pow(1.0 - abs(dot(normal, view)), 3.0));
    float foam = smoothstep(0.6, 0.8, streak) * 0.55;
    // White along the banks, over stones and down the falls.
    foam += (1.0 - smoothstep(0.0, 0.05, vDeep)) * (0.4 + 0.4 * streak);
    foam = mix(foam, 0.42 + 0.58 * smoothstep(0.3, 0.6, streak), steep);
    foam = clamp(foam, 0.0, 1.0);
    color = mix(color, vec3(0.94, 0.98, 1.0) * daylight, foam);
    float alpha = mix(0.62, 0.95, max(foam, steep)) * smoothstep(0.0, 0.03, vDeep + steep * 0.05);
    gl_FragColor = vec4(mix(color * mix(1.0, underCloud(vSpot.xz), 0.7), airColor, veil(vSpot)), alpha);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

// The river from the mountains, its waterfalls, and the spray beneath them.
export function createRiverView(water) {
  const uniforms = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...waterUniforms, ...wetUniforms, daylight: water.daylight, sky: water.sky };
  const surface = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
  }));
  surface.frustumCulled = false;
  // Above the colours of Blueprint Mode.
  surface.renderOrder = 3;
  const spray = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    uniforms: { ...waterUniforms, daylight: water.daylight, dots: { value: 1 } },
    vertexShader: `
      attribute vec3 seed;
      uniform float waterTime; uniform float dots;
      varying float vShown;
      void main() {
        float age = fract(waterTime * (0.3 + seed.z * 0.25) + seed.x);
        vec3 at = position + vec3((seed.y - 0.5) * (1.4 + age), age * (0.5 + seed.z * 0.7), (seed.z - 0.5) * (1.4 + age));
        vShown = sin(age * 3.14) * 0.34;
        vec4 mvPosition = modelViewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = (0.5 + age * 0.8) * dots / -mvPosition.z;
      }`,
    fragmentShader: `
      uniform vec3 daylight; varying float vShown;
      void main() {
        gl_FragColor = vec4(vec3(0.95, 0.98, 1.0) * daylight, vShown * smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)));
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  }));
  spray.frustumCulled = false;
  spray.renderOrder = 4;
  const group = new THREE.Group();
  group.add(surface, spray);
  let falls = [];

  function build(world) {
    const { river, size } = world;
    const half = size / 2;
    const positions = [], runs = [], beds = [], index = [];
    falls = [];
    // The middle of the river never dips into the ground, so falls stay in view.
    const heights = river.map(([x, y, level]) => Math.max(level, surfaceHeight(world, x, y) + 0.05));
    let travelled = 0;
    river.forEach(([x, y, level], k) => {
      const [ax, ay] = river[Math.max(0, k - 1)], [bx, by] = river[Math.min(river.length - 1, k + 1)];
      const length = Math.hypot(bx - ax, by - ay) || 1;
      const sideX = -(by - ay) / length, sideY = (bx - ax) / length;
      if (k) travelled += Math.hypot(x - ax, y - ay);
      const steep = Math.min(1, Math.max(0, heights[Math.max(0, k - 1)] - heights[Math.min(river.length - 1, k + 1)]) / length / 1.4);
      // Narrower at its spring.
      const width = HALF * Math.min(1, 0.45 + k * 0.05);
      for (let s = 0; s <= STRIPS; s++) {
        const across = (s / STRIPS) * 2 - 1;
        const px = x + sideX * across * width, py = y + sideY * across * width;
        const bed = surfaceHeight(world, px, py);
        positions.push(px - half, level <= WATER_LEVEL + 0.04 ? -2 : heights[k], py - half);
        runs.push(travelled, across, steep);
        beds.push(bed);
      }
      const last = river[k - 1];
      if (last && last[2] - level > 0.7 && inside(world, Math.floor(x), Math.floor(y))) falls.push({ x, y, height: level, drop: last[2] - level });
      if (k && inside(world, Math.floor(x), Math.floor(y)) && inside(world, Math.floor(last[0]), Math.floor(last[1])) && level > WATER_LEVEL + 0.04) {
        for (let s = 0; s < STRIPS; s++) {
          const a = (k - 1) * (STRIPS + 1) + s, b = k * (STRIPS + 1) + s;
          index.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    });
    surface.geometry.dispose();
    surface.geometry = new THREE.BufferGeometry();
    for (const [name, list, n] of [['position', positions, 3], ['run', runs, 3], ['bed', beds, 1]]) surface.geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
    surface.geometry.setIndex(index);
    const spots = [], seeds = [];
    for (const { x, y, height } of falls) {
      for (let k = 0; k < MIST_PER_FALL; k++) {
        spots.push(x - half, height + 0.05, y - half);
        seeds.push(Math.random(), Math.random(), Math.random());
      }
    }
    spray.geometry.dispose();
    spray.geometry = new THREE.BufferGeometry();
    spray.geometry.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
    spray.geometry.setAttribute('seed', new THREE.Float32BufferAttribute(seeds, 3));
    group.visible = index.length > 0;
  }

  // height: the drawing height in dots, so that spray keeps its size.
  return { group, build, falls: () => falls, update: (height) => { spray.material.uniforms.dots.value = height * 1.7; } };
}
