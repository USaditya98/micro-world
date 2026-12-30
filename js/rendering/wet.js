import * as THREE from 'three';
import { RAIN } from '../data/rain.js';
import { inside } from '../world/grid.js';
import { drawnHeight } from './bed.js';
import { springsOf } from '../simulation/ground.js';

// Smooth noise that repeats without a seam, so that shaders only have to look it up.
function noise() {
  const size = 256, step = 4, n = size / step;
  const dots = Float32Array.from({ length: n * n }, Math.random), data = new Uint8Array(size * size);
  const ease = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = Math.floor(x / step), j = Math.floor(y / step), u = ease((x % step) / step), v = ease((y % step) / step);
      const at = (a, b) => dots[((j + b) % n) * n + ((i + a) % n)];
      data[y * size + x] = 255 * ((at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v);
    }
  }
  const made = new THREE.DataTexture(data, size, size, THREE.RedFormat);
  made.wrapS = made.wrapT = THREE.RepeatWrapping;
  made.minFilter = made.magFilter = THREE.LinearFilter;
  made.needsUpdate = true;
  return made;
}

// What rain leaves on every surface. Shared by all materials, so changing the
// weather only changes a few numbers.
export const wetUniforms = {
  // How wet leaves, stones and soil are, and how hard it rains, from 0 to 1.
  wetness: { value: 0 },
  raining: { value: 0 },
  rainTime: { value: 0 },
  // The colour that puddles reflect.
  wetSky: { value: new THREE.Color() },
  // How bright it is for things that no lamp of the scene shines on, such as rain. 1 by day.
  lightNow: { value: 1 },
  // Where someone has just stepped into a puddle, and how long ago.
  steps: { value: Array.from({ length: 4 }, () => new THREE.Vector3(0, 0, 9)) },
  // One dot per square: lying water, water in the ground, whether it is land, and how
  // near it is to open water.
  landMap: { value: null },
  // One dot per corner: the height of the ground.
  heightMap: { value: null },
  landSize: { value: 1 },
  // Shadows of drifting clouds: how far they have moved, and how dark they are.
  cloudDrift: { value: new THREE.Vector2() },
  cloudShade: { value: 0 },
  // How much of the sky they fill.
  cloudCover: { value: 0 },
  // Fog over the land and mist over water, how far they have drifted, and their colour.
  airFog: { value: 0 },
  airMist: { value: 0 },
  airDrift: { value: new THREE.Vector2() },
  airColor: { value: new THREE.Color() },
  airNoise: { value: noise() },
  // Dew on the plants, or frost when it is cold.
  dewy: { value: 0 },
  frosty: { value: 0 },
  // The headlights of the jeep: where they are, where they point, and how bright they are. They are
  // not a lamp of the scene, because every material would need another shader for one.
  lampAt: { value: new THREE.Vector3() },
  lampTo: { value: new THREE.Vector3(0, 0, 1) },
  lampOn: { value: 0 },
  // 1 for a lantern, which shines to all sides.
  lampRound: { value: 0 },
};

const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
wetUniforms.landMap.value = blank;
wetUniforms.heightMap.value = blank;

// Draws the squares and heights into the two pictures that the shaders read.
export function mapLand(world) {
  const { size, cells, heights } = world;
  const n = size + 1;
  const high = new THREE.DataTexture(Uint16Array.from(heights, (h) => THREE.DataUtils.toHalfFloat(drawnHeight(h))), n, n, THREE.RedFormat, THREE.HalfFloatType);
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

export function updateLand(world) {
  const { cells } = world;
  // Springs well up and trickle downhill, less with every step.
  const springs = new Map();
  for (const { way, runs } of world.water ? springsOf(world) : []) if (runs > 0.02) way.forEach((i, k) => springs.set(i, Math.max(springs.get(i) ?? 0, (0.3 + 0.4 * runs) * (1 - 0.35 * (k / way.length)))));
  const land = wetUniforms.landMap.value;
  const { data } = land.image;
  let changed = false;
  cells.forEach((cell, i) => {
    const lying = Math.round(Math.max(cell.puddle, springs.get(i) ?? 0) * 255), soaked = Math.round(cell.soak * 255);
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
  uniform vec3 steps[4];
  uniform vec3 airColor;
  uniform sampler2D airNoise;
  uniform float dewy;
  uniform float frosty;
  float wetHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float wetNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(wetHash(i), wetHash(i + vec2(1, 0)), f.x), mix(wetHash(i + vec2(0, 1)), wetHash(i + vec2(1, 1)), f.x), f.y);
  }
  uniform vec3 lampAt;
  uniform vec3 lampTo;
  uniform float lampOn;
  uniform float lampRound;
  // facing: as the camera sees it.
  vec3 headlight(vec3 at, vec3 facing) {
    if (lampOn < 0.01) return vec3(0.0);
    vec3 way = at - lampAt;
    if (lampRound > 0.5) {
      float far = length(way), left = 1.0 - far / 12.0;
      if (left <= 0.0) return vec3(0.0);
      float open = 0.38 + 0.62 * max(0.0, -dot(facing, normalize((viewMatrix * vec4(way, 0.0)).xyz)));
      return vec3(1.0, 0.7, 0.36) * lampOn * open * left * left / (0.9 + far * far * 0.09);
    }
    float along = dot(way, lampTo);
    if (along < 0.05 || along > 18.0) return vec3(0.0);
    float aside = length(way - lampTo * along) / (along + 0.5);
    float lit = 0.3 + 0.7 * max(0.0, -dot(facing, normalize((viewMatrix * vec4(way, 0.0)).xyz)));
    return vec3(1.0, 0.88, 0.62) * lampOn * lit * smoothstep(0.6, 0.12, aside) * smoothstep(18.0, 7.0, along) / (1.0 + along * along * 0.035);
  }
  float shine = 0.0;
  float underCloud(vec2 at) {
    if (cloudShade < 0.01) return 1.0;
    vec2 p = at * 0.085 + cloudDrift;
    return 1.0 - 0.44 * cloudShade * smoothstep(0.0, 0.12, cloudCover) * smoothstep(0.6 - cloudCover * 0.45, 0.72 - cloudCover * 0.4, texture2D(airNoise, p * 0.0156).r * 0.75 + texture2D(airNoise, p * 0.0422).r * 0.25);
  }
`;

// Worked out for each corner of plants and animals, which are small, and for each dot of
// the ground and the water.
export const VEIL = `
  uniform sampler2D heightMap;
  uniform float airFog;
  uniform float airMist;
  uniform vec2 airDrift;
  // How much of a place the fog hides. It lies on the ground, gathers in low places and
  // over water, and drifts in patches.
  float veil(vec3 at) {
    if (airFog + airMist < 0.01) return 0.0;
    vec2 on = at.xz / landSize + 0.5;
    float ground = texture2D(heightMap, (at.xz + landSize * 0.5 + 0.5) / (landSize + 1.0)).r;
    float near = texture2D(landMap, on).a;
    float high = max(0.0, at.y - ground);
    float low = 1.0 - smoothstep(1.6, 4.2, ground);
    vec2 p = (at.xz - airDrift) * 0.16;
    float patchy = smoothstep(0.2, 0.75, texture2D(airNoise, p * 0.0156).r * 0.7 + texture2D(airNoise, p * 0.0453 + 0.3).r * 0.3);
    float thick = airFog * (0.3 + 0.5 * near + 0.5 * patchy) * low * exp(-high * 0.75)
      + airMist * near * near * (0.25 + 0.55 * patchy) * exp(-high * 1.5);
    vec3 way = cameraPosition - at;
    float far = length(way);
    // Seen across, there is more of it to look through than from above.
    float deep = min(far * 0.16, 1.15 / max(0.28, way.y / far));
    return min(0.82, 1.0 - exp(-thick * deep));
  }
`;
const VEIL_ALONE = `
  uniform sampler2D landMap;
  uniform sampler2D airNoise;
  uniform float landSize;${VEIL}
  varying float vVeil;`;
// spot: where the corner is, in the world.
export function veilPlants(shader, spot) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>${VEIL_ALONE}`)
    .replace('#include <project_vertex>', `#include <project_vertex>\nvVeil = veil(${spot});`);
}

const SMOOTHER = 'roughnessFactor = mix(roughnessFactor, 0.32, shine);';

// Leaves, bark, grass and stones: darker and glossier when wet, with drops that
// catch the light. spot is where the pixel is, in the world.
// leafy: how much dew settles there.
export function wetPlants(shader, spot, leafy = 0.3) {
  Object.assign(shader.uniforms, wetUniforms);
  veilPlants(shader, spot);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying float vVeil;\nvarying vec3 ${spot};${SHARED}`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= underCloud(${spot}.xz);
      float dew = dewy * ${leafy.toFixed(2)} * (1.0 - wetness), rime = frosty * ${leafy.toFixed(2)};
      // Frost, and the silver look of fine drops.
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.92, 0.97), rime * 0.6);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.74, 0.72), dew * 0.24);
      if (wetness + dew > 0.01) {
        float drops = max(wetness, dew);
        shine = max(wetness * 0.75, dew * 0.85);
        diffuseColor.rgb *= 1.0 - 0.24 * wetness;
        // Too small to see from far away, where they would only flicker.
        float near = 1.0 - smoothstep(0.02, 0.06, fwidth(${spot}.x) + fwidth(${spot}.y) + fwidth(${spot}.z));
        if (near > 0.0) {
          vec3 grid = ${spot} * 9.0;
          vec3 box = floor(grid);
          float pick = wetHash(box.xy + box.z * 7.3);
          vec3 away = fract(grid) - 0.5 - 0.25 * (vec3(pick, fract(pick * 7.0), fract(pick * 13.0)) - 0.5);
          float bead = step(1.0 - drops * 0.4, pick) * smoothstep(0.24, 0.12, length(away));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.7 + wetSky * 0.3 + 0.05, bead * near * (0.7 + dew * 0.3));
        }
      }`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${SMOOTHER}`)
    .replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * headlight(${spot}, normal);\noutgoingLight = mix(outgoingLight, airColor, vVeil);\n#include <opaque_fragment>`);
}

// The shade of clouds, and fog, for things that do not get wet, such as animals.
export function inWeather(material) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, wetUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAir;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vAir = transformed;
        #ifdef USE_INSTANCING
          vAir = (instanceMatrix * vec4(transformed, 1.0)).xyz;
        #endif`);
    veilPlants(shader, 'vAir');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vVeil;\nvarying vec3 vAir;${SHARED}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= underCloud(vAir.xz);')
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * headlight(vAir, normal);\noutgoingLight = mix(outgoingLight, airColor, vVeil);\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => 'air';
  return material;
}

// For shaders of their own, such as water.
export const AIR = SHARED + VEIL;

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
  head: SHARED + VEIL,
  color: `
    diffuseColor.rgb *= underCloud(vSpot.xz);
    // Only where it is green.
    float green = smoothstep(0.0, 0.08, diffuseColor.g - diffuseColor.r);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.74, 0.72), dewy * green * 0.16 * (1.0 - wetness));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.9, 0.95), frosty * (0.12 + 0.3 * green));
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
        for (int i = 0; i < 4; i++) {
          float old = steps[i].z;
          if (old > 1.3) continue;
          float out1 = distance(vSpot.xz, steps[i].xy) - old * 0.55, out2 = out1 + 0.11;
          puddleSky += pool * (exp(-out1 * out1 * 1500.0) + 0.6 * exp(-out2 * out2 * 1500.0)) * (1.0 - old / 1.3) * 0.75;
        }
        puddleSky += pool * (0.26 + 0.5 * pow(1.0 - max(look.y, 0.0), 2.0)) + pool * ring * 0.8;
      }
    }`,
  rough: SMOOTHER,
  glow: 'totalEmissiveRadiance += wetSky * puddleSky;',
  // Not under water, which has its own surface, nor on the cut sides of the land.
  air: 'outgoingLight += diffuseColor.rgb * headlight(vSpot, normal);\nif (vSpot.y > waterHeight && facing.y > 0.12) outgoingLight = mix(outgoingLight, airColor, veil(vSpot));',
};
