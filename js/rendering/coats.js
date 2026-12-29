import * as THREE from 'three';
import { inWeather } from './wet.js';

// What animals wear: fur, feathers, scales, a wrinkled hide, or a wet skin. Each is a small
// picture that repeats over the body, and is only drawn once.
const SIZE = 256;

// Numbers that look random but are the same every time.
function dice(seed) {
  let a = seed;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const wrap = (v) => ((v % SIZE) + SIZE) % SIZE;
// Soft spots that repeat without a seam.
function blobs(random, across, down) {
  const dots = Float32Array.from({ length: across * down }, random), ease = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const u = (wrap(x) / SIZE) * across, v = (wrap(y) / SIZE) * down, i = Math.floor(u), j = Math.floor(v), a = ease(u - i), b = ease(v - j);
    const at = (p, q) => dots[((j + q) % down) * across + ((i + p) % across)];
    return (at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b;
  };
}

// Each paints red: how high and light the skin is, green: where single hairs stand, and how long,
// blue: broad patches.
const PAINT = {
  fur(random, put) {
    const look = new Float32Array(SIZE * SIZE).fill(0.18), tufts = blobs(random, 14, 5), clumps = blobs(random, 34, 9);
    for (let i = 0; i < 5200; i++) {
      const x = random() * SIZE, y = random() * SIZE, long = 26 + random() * 44, lean = (random() - 0.5) * 0.22 + (tufts(x, y) - 0.5) * 0.5, wide = random() < 0.35 ? 2 : 1;
      const light = 0.2 + tufts(x, y) * 0.28 + clumps(x, y) * 0.24 + random() * 0.36;
      for (let k = 0; k < long; k++) {
        const t = k / long, tone = light * (0.62 + 0.5 * t) * (t > 0.86 ? (1 - t) / 0.14 : 1) + 0.12;
        for (let w = 0; w < wide; w++) {
          const at = Math.floor(wrap(y + k)) * SIZE + Math.floor(wrap(x + lean * k + w));
          // A hair lies over those before it.
          look[at] = Math.max(look[at] * 0.45, tone);
        }
      }
    }
    put(0, (i) => look[i]);
  },
  feather(random, put) {
    const across = 7, down = 9, w = SIZE / across, h = SIZE / down, shades = Float32Array.from({ length: across * down * 2 }, random), fluff = blobs(random, 60, 30);
    put(0, (i) => {
      const x = i % SIZE, y = Math.floor(i / SIZE);
      let tone = 0.3;
      // Rows that overlap like tiles on a roof. The one furthest forward lies on top.
      for (let row = Math.floor(y / h) + 1; row >= Math.floor(y / h) - 1; row--) {
        const shift = (((row % 2) + 2) % 2) * 0.5, column = Math.round(x / w - shift), dx = x / w - shift - column, dy = y / h - row;
        const tip = 1.42 - dx * dx * 2.6;
        if (dy < -0.4 || dy > tip || Math.abs(dx) > 0.62) continue;
        const own = shades[(((row % down) + down) % down) * across + (((column % across) + across) % across)];
        const barbs = 0.5 + 0.5 * Math.sin((dy * 1.5 + Math.abs(dx) * 2.2) * 46);
        tone = 0.36 + dy * 0.24 + own * 0.16 + barbs * 0.08 + (Math.abs(dx) < 0.025 ? 0.12 : 0) - Math.max(0, 1 - (tip - dy) / 0.13) * 0.3;
      }
      return tone + (fluff(x, y) - 0.5) * 0.1;
    });
  },
  scale(random, put) {
    const across = 18, down = 20, w = SIZE / across, h = SIZE / down, shades = Float32Array.from({ length: across * down }, random);
    put(0, (i) => {
      const x = (i % SIZE) / w, y = Math.floor(i / SIZE) / h;
      let best = 0, tone = 0.2;
      for (let row = Math.floor(y) - 1; row <= Math.floor(y) + 1; row++) for (let c = Math.floor(x) - 1; c <= Math.floor(x) + 1; c++) {
        const dx = x - c - 0.5 - (((row % 2) + 2) % 2) * 0.5, dy = y - row - 0.5, d = 1 - (Math.abs(dx) * 1.55 + Math.abs(dy) * 0.95);
        if (d <= best) continue;
        best = d;
        tone = 0.3 + Math.min(1, d * 2.6) * 0.34 + shades[(((row % down) + down) % down) * across + (((c % across) + across) % across)] * 0.16 + (Math.abs(dx) < 0.05 ? 0.06 : 0);
      }
      return tone;
    });
  },
  hide(random, put) {
    // Cracks between plates that are wider than they are high, with finer ones inside.
    const cracks = (n, m) => {
      const dots = Array.from({ length: n * m }, () => [random(), random()]);
      return (x, y) => {
        const u = (x / SIZE) * n, q = (y / SIZE) * m;
        let first = 9, second = 9;
        for (let j = Math.floor(q) - 1; j <= Math.floor(q) + 1; j++) for (let i = Math.floor(u) - 1; i <= Math.floor(u) + 1; i++) {
          const [a, b] = dots[((j + m) % m) * n + ((i + n) % n)], d = Math.hypot(i + a - u, (j + b - q) * 1.1);
          if (d < first) { second = first; first = d; } else if (d < second) second = d;
        }
        return Math.min(1, (second - first) * 4);
      };
    };
    const broad = cracks(5, 13), fine = cracks(17, 34), dust = blobs(random, 60, 60);
    put(0, (i) => { const x = i % SIZE, y = Math.floor(i / SIZE); return 0.1 + broad(x, y) * 0.36 + fine(x, y) * 0.24 + dust(x, y) * 0.16; });
  },
  wet(random, put) {
    const bumps = blobs(random, 40, 40), fine = blobs(random, 90, 90);
    put(0, (i) => { const x = i % SIZE, y = Math.floor(i / SIZE); return 0.28 + bumps(x, y) ** 2 * 0.36 + fine(x, y) * 0.18; });
  },
};

const pictures = {};
function pictureOf(kind) {
  if (pictures[kind]) return pictures[kind];
  const random = dice(41), data = new Uint8Array(SIZE * SIZE * 4).fill(255);
  const put = (channel, at) => { for (let i = 0; i < SIZE * SIZE; i++) data[i * 4 + channel] = 255 * Math.max(0, Math.min(1, at(i))); };
  PAINT[kind](random, put);
  // Hairs that stand up, each with a length of its own, thinner towards the tip.
  const tips = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < 4200; i++) {
    const x = random() * SIZE, y = random() * SIZE, long = 0.35 + 0.65 * random();
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const at = Math.floor(wrap(y + dy)) * SIZE + Math.floor(wrap(x + dx)), high = long * (1 - Math.hypot(dx, dy * 0.7) / 2.6);
      if (high > tips[at]) tips[at] = high;
    }
  }
  put(1, (i) => tips[i]);
  const broad = blobs(random, 6, 6), small = blobs(random, 15, 15);
  put(2, (i) => broad(i % SIZE, Math.floor(i / SIZE)) * 0.65 + small(i % SIZE, Math.floor(i / SIZE)) * 0.35);
  const picture = new THREE.DataTexture(data, SIZE, SIZE);
  Object.assign(picture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4 });
  picture.needsUpdate = true;
  return (pictures[kind] = picture);
}

// contrast: how much the picture shows. bump: how deep it is. rough: how dull. edge: how much light
// catches in the hairs at the outline. zoom: how small the picture is.
const LOOK = {
  fur: { contrast: 0.62, bump: 0.8, rough: 0.82, edge: 0.4, zoom: 1 },
  feather: { contrast: 0.6, bump: 0.7, rough: 0.74, edge: 0.25, zoom: 1.1 },
  scale: { contrast: 0.55, bump: 0.9, rough: 0.42, edge: 0.05, zoom: 1.5 },
  hide: { contrast: 0.75, bump: 1.4, rough: 0.9, edge: 0.06, zoom: 0.45 },
  wet: { contrast: 0.3, bump: 0.35, rough: 0.28, edge: 0.05, zoom: 1.2 },
};

// Bends a body into its pose. LAYERS copies of each animal are drawn, one hair's breadth apart.
const POSED = `
  attribute vec4 bones, shares, hair;
  uniform highp sampler2D poses;
  uniform float furLength;
  varying vec4 vHair;
  varying vec3 vTrait;
  vec4 posed0, posed1, posed2;
  int animal;
  void takePose() {
    animal = gl_InstanceID / LAYERS;
    posed0 = posed1 = posed2 = vec4(0.0);
    for (int i = 0; i < 4; i++) {
      float share = shares[i];
      if (share <= 0.0) continue;
      int at = int(bones[i] + 0.5) * 3;
      posed0 += share * texelFetch(poses, ivec2(at, animal), 0);
      posed1 += share * texelFetch(poses, ivec2(at + 1, animal), 0);
      posed2 += share * texelFetch(poses, ivec2(at + 2, animal), 0);
    }
  }`;
const START = 'void main() {\n  takePose();';
const PLACED = '#include <begin_vertex>\n  transformed = vec3(dot(posed0, vec4(position, 1.0)), dot(posed1, vec4(position, 1.0)), dot(posed2, vec4(position, 1.0)));';

// kind: one of LOOK. poses: see skin.js. weather: whether it stands in the living world, with its
// clouds and fog. layers: 0 for the skin itself, or how many layers of hair stand on it.
export function coatOf(kind, poses, { weather = false, layers = 0, length = 0.014 } = {}) {
  const look = LOOK[kind], material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: look.rough });
  if (weather) inWeather(material);
  const air = weather ? material.onBeforeCompile : null;
  const own = { poses, furLength: { value: length }, coatPicture: { value: pictureOf(kind) }, coatLook: { value: new THREE.Vector4(look.contrast, look.bump, look.edge, look.zoom) } };
  material.defines = { LAYERS: Math.max(1, layers), HAIRS: layers ? 1 : 0 };
  material.onBeforeCompile = (shader) => {
    air?.(shader);
    Object.assign(shader.uniforms, own);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${POSED}`)
      .replace('void main() {', START)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  objectNormal = vec3(dot(posed0.xyz, normal), dot(posed1.xyz, normal), dot(posed2.xyz, normal));')
      .replace('#include <begin_vertex>', `${PLACED}
        vHair = hair;
        vTrait = vec3(texelFetch(poses, ivec2(textureSize(poses, 0).x - 1, animal), 0).xy, 0.0);
        #if HAIRS == 1
          vTrait.z = float(gl_InstanceID % LAYERS + 1) / float(LAYERS);
          // The hairs stand out from the skin, and hang down a little at their tips.
          transformed += (normalize(objectNormal) - vec3(0.0, 0.45, 0.35) * vTrait.z * vTrait.z) * furLength * hair.w * vTrait.z;
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vHair;
        varying vec3 vTrait;
        uniform sampler2D coatPicture;
        uniform vec4 coatLook;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float gloss = vHair.z;
        vec2 strandAt = vHair.xy * coatLook.w;
        #if HAIRS == 1
          if (vHair.w < 0.05) discard;
          float tip = texture2D(coatPicture, strandAt * 1.35 - vec2(0.0, vTrait.z * vTrait.z * 0.055)).g;
          if (tip < vTrait.z * 0.92) discard;
        #endif
        vec4 near = texture2D(coatPicture, strandAt), wide = texture2D(coatPicture, strandAt * 0.31 + 0.37);
        float strand = near.r * 0.62 + wide.r * 0.38;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)) * 1.2 + 0.03), vTrait.y * 0.45) * vTrait.x;
        diffuseColor.rgb *= mix(1.0 + (strand - 0.46) * 1.9 * coatLook.x + (wide.b - 0.5) * 0.34, 1.0, gloss);
        #if HAIRS == 1
          diffuseColor.rgb *= 0.78 + 0.42 * vTrait.z;
        #endif`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.1, gloss);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal - vec3(dFdx(strand), dFdy(strand), 0.0) * coatLook.y * (1.0 - gloss));`)
      .replace('#include <opaque_fragment>', `vec3 toEye = normalize(vViewPosition);
        float rim = pow(1.0 - clamp(dot(normal, toEye), 0.0, 1.0), 3.0);
        outgoingLight += diffuseColor.rgb * rim * coatLook.z * (1.0 - gloss) * skyNow();
        // The sky in the eyes.
        vec3 mirrored = reflect(-toEye, normal), above = normalize((viewMatrix * vec4(0.25, 0.9, 0.0, 0.0)).xyz + vec3(0.0, 0.0, 0.55));
        outgoingLight += vec3(0.85, 0.92, 1.0) * smoothstep(0.93, 0.985, dot(mirrored, above)) * 0.8 * smoothstep(0.7, 1.0, gloss) * min(1.0, dot(irradianceNow(), vec3(0.5)));
        #include <opaque_fragment>`)
      .replace('void main() {', `vec3 irradianceNow() { return ambientLightColor; }
        // How bright the sky is, so that fur does not shine at night.
        float skyNow() {
          #if NUM_HEMI_LIGHTS > 0
            return min(1.0, dot(hemisphereLights[0].skyColor, vec3(0.3)));
          #else
            return 1.0;
          #endif
        }
        void main() {`);
  };
  material.customProgramCacheKey = () => `coat-${weather}-${layers}`;
  return material;
}

// For the shadows of posed bodies.
export function shadeOf(poses) {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  material.defines = { LAYERS: 1 };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { poses, furLength: { value: 0 } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${POSED}`)
      .replace('void main() {', START)
      .replace('#include <begin_vertex>', PLACED);
  };
  material.customProgramCacheKey = () => 'coat-shade';
  return material;
}
