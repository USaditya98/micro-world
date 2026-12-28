import * as THREE from 'three';
import { biomeOf } from '../data/biomes.js';
import { landOf } from '../data/land.js';
import { seasonOf } from '../simulation/weather.js';
import { cellAt, index, inside, isDamp } from '../world/grid.js';
import { contactUniforms } from './contact.js';
import { lightUnderwater } from './water-light.js';

// The underside of the land.
export const BASE = -1.6;
const color = (hex) => new THREE.Color(hex);
const FOREST_COLORS = {
  soil: color('#8d6847'),
  richSoil: color('#6a4730'),
  poorSoil: color('#b3946a'),
  litter: color('#6f5236'),
  ash: color('#262322'),
  sand: color('#e3cd96'),
  rock: color('#8f9490'),
  water: color('#d6c08c'),
  cliff: color('#7d7f80'),
  cliffDark: color('#686a6e'),
  scree: color('#9d968a'),
  riverBed: color('#8b8674'),
  grassLow: color('#a9b259'),
  grassHigh: color('#5f9a3f'),
  straw: color('#cdb364'),
  snow: color('#eef4f7'),
  topsoil: color('#70492f'),
  bedrock: color('#4e3629'),
};
// Each biome has ground of its own colours, and the rest as in the forest.
const coloursFor = (world) => ({ ...FOREST_COLORS, ...Object.fromEntries(Object.entries(biomeOf(world).look.ground).map(([part, hex]) => [part, color(hex)])) });

// Shared by every rebuild, so editing the land never recompiles a shader.
const SIDES = lightUnderwater(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
const GROUND = blended(lightUnderwater(new THREE.MeshStandardMaterial({ flatShading: true, roughness: 1 })));

// Colours the ground from a map with one dot per square. Neighbours melt into each
// other along a wavering line, so that the squares themselves never show.
function blended(material) {
  const wet = material.onBeforeCompile;
  material.userData.map = { value: null };
  material.userData.size = { value: 1 };
  material.onBeforeCompile = (shader) => {
    wet(shader);
    shader.uniforms.shadeMap = contactUniforms.shadeMap;
    shader.uniforms.groundMap = material.userData.map;
    shader.uniforms.groundSize = material.userData.size;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 soft;\nvarying vec3 vSoft;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSoft = normalMatrix * soft;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D groundMap;
        uniform sampler2D shadeMap;
        uniform float groundSize;
        varying vec3 vSoft;
        float groundHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
        float groundNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(groundHash(i), groundHash(i + vec2(1, 0)), f.x), mix(groundHash(i + vec2(0, 1)), groundHash(i + vec2(1, 1)), f.x), f.y);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec2 spot = vSpot.xz + groundSize * 0.5;
          vec2 sway = vec2(groundNoise(spot * 1.1), groundNoise(spot * 1.1 + 31.0)) - 0.5;
          sway += (vec2(groundNoise(spot * 3.3 + 7.0), groundNoise(spot * 3.3 + 53.0)) - 0.5) * 0.4;
          sway += (vec2(groundNoise(spot * 11.0), groundNoise(spot * 11.0 + 19.0)) - 0.5) * 0.16;
          vec2 at = spot + sway * 1.1 - 0.5;
          vec2 part = fract(at);
          at = floor(at) + smoothstep(0.24, 0.76, part) + 0.5;
          diffuseColor.rgb = texture2D(groundMap, at / groundSize).rgb;
          diffuseColor.rgb *= 0.94 + 0.08 * groundNoise(spot * 0.45 + 11.0) + 0.05 * groundNoise(spot * 5.0) + 0.04 * groundNoise(spot * 17.0);
          diffuseColor.rgb *= 1.0 - texture2D(shadeMap, spot / groundSize).r * vec3(1.0, 0.96, 0.88);
        }`)
      // Gentle ground is rounded, and only steep rock keeps its facets.
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        normal = normalize(mix(normal, normalize(vSoft), smoothstep(0.62, 0.8, abs(facing.y))));`);
  };
  material.customProgramCacheKey = () => 'blended-ground';
  return material;
}

// How parched open grass looks, from 0 to 1.
export const dryness = ({ water }) => Math.min(1, Math.max(0, (0.5 - water) / 0.4));

// How far down the permanent snow of the peaks reaches in each season.
const SNOW_DROPS = { spring: 1, summer: 0, autumn: 0.7, winter: 2.6 };

// How much the corners of a square differ in height.
export function steepness(world, x, y) {
  const at = y * (world.size + 1) + x;
  const c = [at, at + 1, at + world.size + 1, at + world.size + 2].map((k) => world.heights[k]);
  return Math.max(...c) - Math.min(...c);
}

// Height of the visible surface at any point, matching the triangles below.
export function surfaceHeight(world, px, py) {
  const n = world.size;
  const x = Math.min(n - 1, Math.max(0, Math.floor(px)));
  const y = Math.min(n - 1, Math.max(0, Math.floor(py)));
  const fx = px - x, fy = py - y;
  const h = (i, j) => world.heights[(y + j) * (n + 1) + x + i];
  return fy > fx
    ? h(0, 0) + fy * (h(0, 1) - h(0, 0)) + fx * (h(1, 1) - h(0, 1))
    : h(0, 0) + fx * (h(1, 0) - h(0, 0)) + fy * (h(1, 1) - h(1, 0));
}

function meshFrom(positions, colors, material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (colors) geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

export function createTerrain(world) {
  const LAND = landOf(world), COLORS = coloursFor(world);
  const n = world.size;
  const half = n / 2;
  const h = (x, y) => world.heights[y * (n + 1) + x];
  const group = new THREE.Group();

  const land = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (inside(world, x, y)) land.push({ x, y });

  const top = [];
  for (const { x, y } of land) {
    const square = (out, height) => {
      const p = (i, j) => [x + i - half, height(x + i, y + j), y + j - half];
      out.push(...p(0, 0), ...p(0, 1), ...p(1, 1), ...p(0, 0), ...p(1, 1), ...p(1, 0));
    };
    square(top, h);
  }
  const surface = meshFrom(top, null, GROUND);
  const soft = new Float32Array(top.length);
  const slope = new THREE.Vector3();
  for (let k = 0; k < top.length; k += 3) {
    const x = Math.round(top[k] + half), y = Math.round(top[k + 2] + half);
    const x0 = Math.max(0, x - 1), x1 = Math.min(n, x + 1), y0 = Math.max(0, y - 1), y1 = Math.min(n, y + 1);
    slope.set((h(x0, y) - h(x1, y)) / (x1 - x0), 1, (h(x, y0) - h(x, y1)) / (y1 - y0)).normalize().toArray(soft, k);
  }
  surface.geometry.setAttribute('soft', new THREE.BufferAttribute(soft, 3));
  surface.receiveShadow = true;
  surface.castShadow = true;
  group.add(surface);

  // The cut sides that make the world look like a slab lifted out of the ground.
  const sides = [], sideColors = [];
  const wall = (out, a, b, a0, a1, b0, b1) => {
    out.push(a[0], a0, a[1], b[0], b0, b[1], b[0], b1, b[1], a[0], a0, a[1], b[0], b1, b[1], a[0], a1, a[1]);
  };
  const paint = (c) => { for (let i = 0; i < 6; i++) sideColors.push(c.r, c.g, c.b); };
  const edge = (x0, y0, x1, y1) => {
    const a = [x0 - half, y0 - half], b = [x1 - half, y1 - half];
    const ha = h(x0, y0), hb = h(x1, y1);
    wall(sides, a, b, ha - 0.45, ha, hb - 0.45, hb);
    paint(COLORS.topsoil);
    wall(sides, a, b, BASE, ha - 0.45, BASE, hb - 0.45);
    paint(COLORS.bedrock);
  };
  for (const { x, y } of land) {
    if (!cellAt(world, x, y + 1)) edge(x, y + 1, x + 1, y + 1);
    if (!cellAt(world, x, y - 1)) edge(x + 1, y, x, y);
    if (!cellAt(world, x + 1, y)) edge(x + 1, y + 1, x + 1, y);
    if (!cellAt(world, x - 1, y)) edge(x, y, x, y + 1);
  }
  group.add(meshFrom(sides, sideColors, SIDES));

  const slopes = land.map(({ x, y }) => steepness(world, x, y));
  const pixels = new Uint8Array(n * n * 4);
  const map = new THREE.DataTexture(pixels, n, n);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = map.minFilter = THREE.LinearFilter;
  GROUND.userData.map.value?.dispose();
  GROUND.userData.map.value = map;
  GROUND.userData.size.value = n;
  // Squares just off the land copy a neighbour, or its edge would turn dark.
  const rim = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (inside(world, x, y)) continue;
      const near = land.length < n * n && [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].find(([i, j]) => inside(world, x + i, y + j));
      if (near) rim.push([(y * n + x) * 4, ((y + near[1]) * n + x + near[0]) * 4]);
    }
  }
  const c = new THREE.Color();
  // The average colour of the open ground.
  const mean = new THREE.Color();
  const update = () => {
    let count = 0;
    mean.setRGB(0, 0, 0);
    const dry = dryness(world.weather);
    const snow = world.weather.snow * 0.85;
    const line = LAND.snowLine - SNOW_DROPS[seasonOf(world.clock.day, world).id];
    land.forEach(({ x, y }, k) => {
      const i = index(world, x, y);
      const cell = world.cells[i];
      c.copy(cell.river === undefined ? COLORS[cell.type] : COLORS.riverBed);
      // Steep rock shows its layers.
      if (cell.type === 'rock' && slopes[k] > LAND.cliff * 0.6) c.copy(Math.floor(cell.elevation * 1.7) % 2 ? COLORS.cliff : COLORS.cliffDark);
      if (cell.type === 'soil') {
        // Dark where the soil is rich, pale where it is worn out.
        const richness = Math.min(1, Math.max(-1, (cell.nutrients - 0.6) / 0.4));
        c.lerp(richness > 0 ? COLORS.richSoil : COLORS.poorSoil, Math.abs(richness) * 0.8);
      }
      if (cell.type === 'soil') c.lerp(COLORS.scree, Math.min(1, Math.max(0, (cell.elevation - LAND.treesThin + 0.8) / 2)));
      if (cell.grassMax > 0) {
        c.lerp(COLORS.grassLow, Math.min(1, cell.grass * 3));
        c.lerp(COLORS.grassHigh, cell.grass);
        if (dry > 0 && !isDamp(world, i)) c.lerp(COLORS.straw, dry * 0.75);
      }
      if (cell.type === 'soil') c.lerp(COLORS.litter, Math.min(0.4, cell.litter * 2.5));
      if (cell.ash) c.lerp(COLORS.ash, Math.min(0.88, cell.ash * 1.1));
      const peak = Math.min(1, Math.max(0, (cell.elevation - line) / 1.3)) * (slopes[k] > LAND.cliff ? 0.55 : 0.95);
      if (cell.type !== 'water') c.lerp(COLORS.snow, Math.max(snow, peak));
      if (cell.type === 'soil') { mean.add(c); count += 1; }
      c.convertLinearToSRGB();
      const at = (y * n + x) * 4;
      pixels[at] = c.r * 255;
      pixels[at + 1] = c.g * 255;
      pixels[at + 2] = c.b * 255;
      pixels[at + 3] = 255;
    });
    for (const [to, from] of rim) pixels.copyWithin(to, from, from + 4);
    map.needsUpdate = true;
    if (count) mean.multiplyScalar(1 / count);
    else mean.copy(COLORS.soil);
  };
  update();
  // The colour of one square as it is painted now.
  const tint = (x, y, out) => {
    const at = (y * n + x) * 4;
    return out.setRGB(pixels[at] / 255, pixels[at + 1] / 255, pixels[at + 2] / 255, THREE.SRGBColorSpace);
  };
  return { group, update, surface, mean, tint };
}
