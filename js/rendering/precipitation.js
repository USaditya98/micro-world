import * as THREE from 'three';
import { landBounds } from '../world/grid.js';
import { waterUniforms } from './water-light.js';
import { wetUniforms } from './wet.js';
import { WIND_DIRECTION } from './wind.js';

// Drops for the hardest rain over the whole map. Each is one small rectangle in a
// single mesh, and the graphics card alone works out where it is.
const DROPS = 7000;
const SPLASHES = 1400;
const FLAKES = 2600;
const TOP = 15;
// Squares that all those drops cover.
const FULL_AREA = 48 * 48;

const COMMON = `
  attribute vec4 seed;
  uniform sampler2D landMap;
  uniform sampler2D heightMap;
  uniform float landSize;
  uniform float waterHeight;
  uniform vec4 area; // corner, then size
  uniform float fall;
  uniform float slant;
  uniform float strength;
  uniform float pixel;
  uniform vec2 windDirection;
  varying vec2 vAt;
  varying float vSolid;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  // A new place for every fall of the same drop.
  vec2 placeOf(float turn) { return area.xy + area.zw * vec2(hash(vec2(seed.x * 91.7, mod(turn, 977.0))), hash(vec2(mod(turn, 983.0), seed.y * 57.3))); }
  bool isLand(vec2 at) { return texelFetch(landMap, ivec2(at + landSize * 0.5), 0).b > 0.5; }
  float floorAt(vec2 at) { return max(waterHeight, texture2D(heightMap, (at + landSize * 0.5 + 0.5) / (landSize + 1.0)).r); }`;

const NOWHERE = 'gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return;';

const FALLING = {
  vertex: `${COMMON}
    void main() {
      vAt = position.xy;
      // Big drops fall faster and leave longer streaks.
      float big = 0.6 + seed.z * 0.8;
      float cycle = fall * (0.8 + seed.z * 0.4) / ${TOP.toFixed(1)} + seed.w;
      vec2 at = placeOf(floor(cycle));
      float ground = isLand(at) ? floorAt(at) : 99.0;
      float high = ${TOP.toFixed(1)} * (1.0 - fract(cycle));
      if (high < ground) { ${NOWHERE} }
      vec3 along = normalize(vec3(-windDirection.x * slant, 1.0, -windDirection.y * slant));
      vec3 spot = vec3(at.x, high, at.y) + along * vec3(1.0, 0.0, 1.0) / along.y * (high - ground);
      vec3 view = cameraPosition - spot;
      float away = length(view);
      float wide = (0.008 + 0.009 * seed.z) * (0.6 + 0.6 * strength);
      // Never thinner than a dot on the screen, but fainter instead.
      float least = pixel * away * 0.75;
      vSolid = (0.3 + 0.3 * strength) * clamp(wide / least, 0.35, 1.0);
      vec3 across = normalize(cross(along, view));
      spot += across * position.x * max(wide, least) + along * (position.y + 0.5) * big * (0.28 + 0.62 * strength);
      gl_Position = projectionMatrix * viewMatrix * vec4(spot, 1.0);
    }`,
  fragment: `
    uniform vec3 wetSky;
    uniform float lightNow;
    varying vec2 vAt;
    varying float vSolid;
    void main() {
      // Brightest at the head, fading along the tail.
      float solid = vSolid * smoothstep(0.5, -0.4, vAt.y);
      gl_FragColor = vec4(wetSky * 0.7 + 0.32 * lightNow, solid);
      #include <colorspace_fragment>
    }`,
};

const SPLASHING = {
  vertex: `${COMMON}
    varying float vAge;
    void main() {
      vAt = position.xy * 2.0;
      float cycle = fall * 0.11 + seed.w * 3.0 + seed.z;
      vec2 at = placeOf(floor(cycle));
      vAge = fract(cycle);
      if (!isLand(at)) { ${NOWHERE} }
      vec3 spot = vec3(at.x, floorAt(at) + 0.02, at.y);
      vec3 view = normalize(cameraPosition - spot);
      vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), view));
      float size = (0.12 + 0.12 * seed.z) * (0.6 + 0.6 * strength);
      spot += (across * position.x + vec3(0.0, position.y + 0.42, 0.0)) * size + view * 0.05;
      vSolid = (1.0 - vAge) * (0.35 + 0.45 * strength);
      gl_Position = projectionMatrix * viewMatrix * vec4(spot, 1.0);
    }`,
  fragment: `
    uniform vec3 wetSky;
    uniform float lightNow;
    varying vec2 vAt;
    varying float vSolid;
    varying float vAge;
    void main() {
      // Four droplets thrown up and out, over a ring on the ground.
      float solid = 0.0;
      for (int i = 0; i < 4; i++) {
        float side = (float(i) - 1.5) / 1.5;
        vec2 at = vec2(side * vAge * 0.85, -0.85 + vAge * (3.4 - abs(side)) - vAge * vAge * 3.3);
        solid += smoothstep(0.17, 0.07, length(vAt - at));
      }
      vec2 flat_ = vec2(vAt.x, (vAt.y + 0.85) * 3.5);
      solid += 0.7 * smoothstep(0.13, 0.0, abs(length(flat_) - vAge * 0.9));
      solid = min(solid, 1.0) * vSolid;
      if (solid < 0.02) discard;
      gl_FragColor = vec4(wetSky * 0.7 + 0.35 * lightNow, solid);
      #include <colorspace_fragment>
    }`,
};

const SNOWING = {
  vertex: `${COMMON}
    uniform float drift;
    void main() {
      vAt = position.xy * 2.0;
      float cycle = fall * (0.75 + seed.z * 0.5) / ${TOP.toFixed(1)} + seed.w;
      vec2 at = placeOf(floor(cycle));
      float ground = isLand(at) ? floorAt(at) : 99.0;
      float high = ${TOP.toFixed(1)} * (1.0 - fract(cycle));
      if (high < ground) { ${NOWHERE} }
      vec3 spot = vec3(at.x, high, at.y) - vec3(windDirection.x, 0.0, windDirection.y) * slant * 2.0 * (high - ground);
      spot.xz += 0.45 * vec2(sin(drift * 1.3 + seed.x * 40.0), cos(drift + seed.y * 40.0));
      vec4 seen = viewMatrix * vec4(spot, 1.0);
      seen.xy += position.xy * max(0.09 + 0.09 * seed.z, pixel * -seen.z * 2.0);
      vSolid = 0.95;
      gl_Position = projectionMatrix * seen;
    }`,
  fragment: `
    uniform vec3 wetSky;
    uniform float lightNow;
    varying vec2 vAt;
    varying float vSolid;
    void main() {
      float solid = vSolid * smoothstep(1.0, 0.7, length(vAt));
      if (solid < 0.02) discard;
      gl_FragColor = vec4(mix(wetSky, vec3(lightNow), 0.75), solid);
      #include <colorspace_fragment>
    }`,
};

// Hailstones: small white balls that fall fast and bounce once.
const HAILING = {
  vertex: `${COMMON}
    void main() {
      vAt = position.xy * 2.0;
      float cycle = fall * (0.85 + seed.z * 0.3) / ${TOP.toFixed(1)} + seed.w;
      vec2 at = placeOf(floor(cycle));
      if (!isLand(at)) { ${NOWHERE} }
      float ground = floorAt(at), high = ${TOP.toFixed(1)} * (1.12 - 1.12 * fract(cycle)) - 1.6 + ground * 0.0;
      if (high < ground) {
        float t = (ground - high) / 1.6;
        if (t > 1.0) { ${NOWHERE} }
        high = ground + (t - t * t) * 1.5;
        at += (vec2(hash(seed.xy), hash(seed.zw)) - 0.5) * t * 0.7;
      }
      vec4 seen = viewMatrix * vec4(at.x, high + 0.03, at.y, 1.0);
      seen.xy += position.xy * max(0.05 + 0.05 * seed.z, pixel * -seen.z * 1.7);
      vSolid = 0.95;
      gl_Position = projectionMatrix * seen;
    }`,
  fragment: SNOWING.fragment,
};

// Rain, its splashes, hail and snow, all falling onto the land beneath them.
export function createPrecipitation() {
  const group = new THREE.Group();
  const uniforms = {
    ...wetUniforms,
    waterHeight: waterUniforms.waterHeight,
    area: { value: new THREE.Vector4(0, 0, 1, 1) },
    fall: { value: 0 },
    drift: { value: 0 },
    slant: { value: 0 },
    strength: { value: 0 },
    pixel: { value: 0.001 },
    windDirection: { value: WIND_DIRECTION },
  };
  const square = new THREE.PlaneGeometry(1, 1);

  function particles(count, { vertex, fragment }) {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setIndex(square.index);
    geometry.setAttribute('position', square.getAttribute('position'));
    geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, Math.random), 4));
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      uniforms, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    group.add(mesh);
    return { mesh, show(share) {
      geometry.instanceCount = Math.min(count, Math.round(count * share));
      mesh.visible = geometry.instanceCount > 0;
    } };
  }
  const rain = particles(DROPS, FALLING);
  const splashes = particles(SPLASHES, SPLASHING);
  const snow = particles(FLAKES, SNOWING);
  const stones = particles(FLAKES, HAILING);
  let amount = 0;
  let share = 1;

  // The land may have grown, so drops spread over what there is now.
  function setLand(world) {
    const { x, y, radius } = landBounds(world);
    const owned = world.cells.length === FULL_AREA && !world.levels;
    const reach = owned ? world.size / 2 : radius;
    uniforms.area.value.set(x - world.size / 2 - reach, y - world.size / 2 - reach, reach * 2, reach * 2);
    share = Math.min(1, (reach * 2) ** 2 / FULL_AREA);
  }

  // target is how hard it is falling, 0..1. dt is seconds of running simulation.
  // wind slants the fall, from 0 (straight down) to 1. detail thins out the drops
  // on slower devices. pixel is the size of a dot on the screen, one step away.
  function update(target, snowing, dt, { wind, detail, pixel, hail = false }) {
    amount += (target - amount) * Math.min(1, dt * 1.5);
    if (amount < 0.02) amount = target > 0 ? Math.max(amount, 0) : 0;
    const count = amount * share * detail;
    rain.show(snowing ? 0 : hail ? count * 0.35 : count);
    stones.show(hail ? count : 0);
    splashes.show(snowing ? 0 : count * amount);
    snow.show(snowing ? count : 0);
    if (!count) return;
    uniforms.fall.value += dt * (snowing ? 2.4 : 12 + amount * 11);
    uniforms.drift.value += dt;
    uniforms.slant.value = wind * 0.55;
    uniforms.strength.value = amount;
    uniforms.pixel.value = pixel;
  }

  return { group, update, setLand, clear: () => { amount = 0; }, get amount() { return amount; } };
}
