import * as THREE from 'three';
import { RAIN } from '../data/rain.js';
import { inside } from '../world/grid.js';

// What rain leaves on every surface. Shared by all materials, so changing the
// weather only changes a few numbers.
export const wetUniforms = {
  // How wet leaves, stones and soil are, and how hard it rains, from 0 to 1.
  wetness: { value: 0 },
  raining: { value: 0 },
  rainTime: { value: 0 },
  // The colour that puddles reflect.
  wetSky: { value: new THREE.Color() },
  // One dot per square: lying water, water in the ground, and whether it is land.
  landMap: { value: null },
  // One dot per corner: the height of the ground.
  heightMap: { value: null },
  landSize: { value: 1 },
  // Shadows of drifting clouds: how far they have moved, and how dark they are.
  cloudDrift: { value: new THREE.Vector2() },
  cloudShade: { value: 0 },
  // How much of the sky they fill.
  cloudCover: { value: 0 },
};

const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
wetUniforms.landMap.value = blank;
wetUniforms.heightMap.value = blank;

// Draws the squares and heights into the two pictures that the shaders read.
export function mapLand(world) {
  const { size, cells, heights } = world;
  const n = size + 1;
  const high = new THREE.DataTexture(Uint16Array.from(heights, THREE.DataUtils.toHalfFloat), n, n, THREE.RedFormat, THREE.HalfFloatType);
  high.minFilter = high.magFilter = THREE.LinearFilter;
  high.needsUpdate = true;
  const land = new THREE.DataTexture(new Uint8Array(size * size * 4), size, size);
  land.minFilter = land.magFilter = THREE.LinearFilter;
  for (const key of ['heightMap', 'landMap']) if (wetUniforms[key].value !== blank) wetUniforms[key].value.dispose();
  wetUniforms.heightMap.value = high;
  wetUniforms.landMap.value = land;
  wetUniforms.landSize.value = size;
  cells.forEach((_, i) => { land.image.data[i * 4 + 2] = inside(world, i % size, Math.floor(i / size)) ? 255 : 0; });
  updateLand(world);
}

export function updateLand({ cells }) {
  const land = wetUniforms.landMap.value;
  const { data } = land.image;
  let changed = false;
  cells.forEach((cell, i) => {
    const lying = Math.round(cell.puddle * 255), soaked = Math.round(cell.soak * 255);
    if (data[i * 4] === lying && data[i * 4 + 1] === soaked) return;
    data[i * 4] = lying;
    data[i * 4 + 1] = soaked;
    changed = true;
  });
  if (changed || !land.version) land.needsUpdate = true;
}

const SHARED = `
  uniform float wetness;
  uniform float raining;
  uniform float rainTime;
  uniform vec3 wetSky;
  uniform sampler2D landMap;
  uniform float landSize;
  uniform vec2 cloudDrift;
  uniform float cloudShade;
  uniform float cloudCover;
  float wetHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float wetNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(wetHash(i), wetHash(i + vec2(1, 0)), f.x), mix(wetHash(i + vec2(0, 1)), wetHash(i + vec2(1, 1)), f.x), f.y);
  }
  float shine = 0.0;
  float underCloud(vec2 at) {
    if (cloudShade < 0.01) return 1.0;
    vec2 p = at * 0.085 + cloudDrift;
    return 1.0 - 0.36 * cloudShade * smoothstep(0.7 - cloudCover * 0.5, 0.84 - cloudCover * 0.42, wetNoise(p) * 0.75 + wetNoise(p * 2.7) * 0.25);
  }`;

const SMOOTHER = 'roughnessFactor = mix(roughnessFactor, 0.32, shine);';

// Leaves, bark, grass and stones: darker and glossier when wet, with drops that
// catch the light. spot is where the pixel is, in the world.
export function wetPlants(shader, spot) {
  Object.assign(shader.uniforms, wetUniforms);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 ${spot};${SHARED}`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= underCloud(${spot}.xz);
      if (wetness > 0.01) {
        shine = wetness * 0.75;
        diffuseColor.rgb *= 1.0 - 0.24 * wetness;
        // Too small to see from far away, where they would only flicker.
        float near = 1.0 - smoothstep(0.02, 0.06, fwidth(${spot}.x) + fwidth(${spot}.y) + fwidth(${spot}.z));
        if (near > 0.0) {
          vec3 grid = ${spot} * 9.0;
          vec3 box = floor(grid);
          float pick = wetHash(box.xy + box.z * 7.3);
          vec3 away = fract(grid) - 0.5 - 0.25 * (vec3(pick, fract(pick * 7.0), fract(pick * 13.0)) - 0.5);
          float bead = step(1.0 - wetness * 0.4, pick) * smoothstep(0.24, 0.12, length(away));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.7 + wetSky * 0.3 + 0.05, bead * near * 0.7);
        }
      }`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${SMOOTHER}`);
}

// Stones do not sway, so they only need this.
export function wetStone(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWet;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vWet = transformed;
        #ifdef USE_INSTANCING
          vWet = (instanceMatrix * vec4(transformed, 1.0)).xyz;
        #endif`);
    wetPlants(shader, 'vWet');
  };
  material.customProgramCacheKey = () => 'stone';
  return material;
}

// The ground: dark where water has soaked in, trickles on slopes, and puddles.
export const WET_GROUND = {
  head: SHARED,
  color: `
    diffuseColor.rgb *= underCloud(vSpot.xz);
    if (wetness > 0.01 && facing.y > 0.3 && vSpot.y > waterHeight) {
      vec4 lie = texture2D(landMap, vSpot.xz / landSize + 0.5);
      float damp = max(wetness * 0.75, lie.g);
      diffuseColor.rgb *= 1.0 - 0.34 * damp;
      shine = damp * 0.55;
      // Water running down the slopes while it rains.
      float steep = smoothstep(0.03, 0.16, length(facing.xz));
      if (raining > 0.35 && steep > 0.0) {
        vec2 down = normalize(facing.xz + 0.0001);
        float rill = wetNoise(vec2(dot(vSpot.xz, vec2(-down.y, down.x)) * 7.0, dot(vSpot.xz, down) * 1.6 - rainTime * 2.2));
        puddleSky += steep * smoothstep(0.62, 0.85, rill) * (raining - 0.35) * 0.2;
      }
      // Uneven edges, on ground that is close to level.
      float lying = lie.r + (wetNoise(vSpot.xz * 2.6) - 0.5) * 0.2;
      float pool = smoothstep(${(RAIN.puddle - 0.02).toFixed(2)}, ${(RAIN.puddle + 0.05).toFixed(2)}, lying) * smoothstep(0.9, 0.975, facing.y) * step(0.02, lie.r);
      if (pool > 0.0) {
        shine = max(shine, pool);
        diffuseColor.rgb *= 1.0 - 0.5 * pool;
        vec2 box = floor(vSpot.xz * 3.0);
        float seed = wetHash(box), beat = rainTime * 1.7 + seed * 7.0, age = fract(beat);
        vec2 middle = (box + 0.3 + 0.4 * vec2(wetHash(box + floor(beat)), wetHash(box - floor(beat)))) / 3.0;
        float from = distance(vSpot.xz, middle) - age * 0.14;
        float ring = step(seed, raining + 0.1) * raining * exp(-from * from * 6000.0) * (1.0 - age);
        vec3 look = normalize(cameraPosition - vSpot);
        puddleSky += pool * (0.26 + 0.5 * pow(1.0 - max(look.y, 0.0), 2.0)) + pool * ring * 0.8;
      }
    }`,
  rough: SMOOTHER,
  glow: 'totalEmissiveRadiance += wetSky * puddleSky;',
};
