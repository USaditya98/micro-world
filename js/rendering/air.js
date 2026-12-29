import * as THREE from 'three';
import { airOf } from '../simulation/atmosphere.js';
import { inside, landBounds } from '../world/grid.js';
import { waterUniforms } from './water-light.js';
import { wetUniforms } from './wet.js';
import { WIND_DIRECTION } from './wind.js';

// Fog and mist. Everything on the land is veiled by its own shader (see AIR_LIGHT in
// wet.js), which costs no extra drawing. A few dozen soft puffs give the fog its body.

const PUFFS = 90;
const SHAFTS = 40;
// How far fog moves in an hour, in squares: by itself, and in the hardest wind.
const CREEP = 0.12, BLOWN = 1.5;

export function createAir({ detail }) {
  const group = new THREE.Group();
  const puffs = Math.round(PUFFS * detail);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: puffs * 4 }, Math.random), 4));
  geometry.instanceCount = puffs;
  const { airDrift, airFog, airMist, airColor, landMap, heightMap, landSize } = wetUniforms;
  const uniforms = { airDrift, airFog, airMist, airColor, landMap, heightMap, landSize, waterHeight: waterUniforms.waterHeight, time: { value: 0 }, area: { value: new THREE.Vector4() } };
  const banks = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      attribute vec4 seed;
      uniform vec2 airDrift; uniform float airFog; uniform float airMist; uniform float time;
      uniform sampler2D landMap; uniform sampler2D heightMap; uniform float landSize; uniform float waterHeight;
      uniform vec4 area; // middle, half width
      varying vec2 vAt; varying float vSolid; varying float vSeed;
      void main() {
        // They drift with the wind and come back on the other side.
        vec2 at = area.xy + (fract(seed.xy + airDrift / (area.z * 2.0) * (0.75 + seed.z * 0.5)) * 2.0 - 1.0) * area.z;
        vec2 on = at / landSize + 0.5;
        vec4 land = texture2D(landMap, on);
        float ground = texture2D(heightMap, (at + landSize * 0.5 + 0.5) / (landSize + 1.0)).r;
        // Thin at the edge of the land, and up on the hills.
        float edge = min(min(on.x, on.y), min(1.0 - on.x, 1.0 - on.y));
        float here = land.b * smoothstep(0.0, 0.06, edge) * (1.0 - smoothstep(1.6, 3.6, ground));
        float solid = here * max(airFog * (0.45 + 0.55 * land.a), airMist * smoothstep(0.35, 0.9, land.a));
        vSolid = solid * (0.7 + 0.3 * sin(time * 0.2 + seed.w * 40.0));
        if (vSolid < 0.01) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
        vAt = position.xy;
        vSeed = seed.w * 50.0;
        vec2 size = vec2(2.6 + seed.z * 2.4, 0.55 + seed.w * 0.5) * (0.75 + 0.25 * solid);
        vec3 spot = vec3(at.x, max(ground, waterHeight) + size.y * 0.55 + 0.1 * sin(time * 0.17 + vSeed), at.y);
        vec4 view = viewMatrix * vec4(spot, 1.0);
        view.xy += position.xy * size;
        // Those right in front of the camera would hide everything.
        vSolid *= smoothstep(3.0, 9.0, -view.z);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform vec3 airColor; uniform float time;
      varying vec2 vAt; varying float vSolid; varying float vSeed;
      void main() {
        // A lumpy edge, softer below where it lies on the ground.
        vec2 p = vAt;
        p.y += 0.16 * sin(p.x * 4.0 + vSeed + time * 0.12) + 0.08 * sin(p.x * 9.0 - vSeed);
        float a = smoothstep(1.0, 0.0, length(p)) * vSolid * 0.34;
        if (a < 0.004) discard;
        gl_FragColor = vec4(airColor * 1.04, a);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  }));
  banks.frustumCulled = false;
  banks.renderOrder = 5;

  // Shafts of sunlight between the trees, which only show when there is something in
  // the air for them to light up.
  const shaft = new THREE.InstancedBufferGeometry();
  shaft.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  const from = new THREE.InstancedBufferAttribute(new Float32Array(SHAFTS * 4), 4), own = new THREE.InstancedBufferAttribute(Float32Array.from({ length: SHAFTS * 2 }, Math.random), 2);
  shaft.setAttribute('from', from);
  shaft.setAttribute('own', own);
  shaft.instanceCount = 0;
  const sunlit = { sunWay: { value: new THREE.Vector3(0, 1, 0) }, sunTint: { value: new THREE.Color() }, strength: { value: 0 }, time: uniforms.time };
  const shafts = new THREE.Mesh(shaft, new THREE.ShaderMaterial({
    uniforms: sunlit,
    vertexShader: `
      attribute vec4 from; attribute vec2 own;
      uniform vec3 sunWay; uniform float time;
      varying vec2 vAt; varying float vOwn;
      void main() {
        vAt = position.xy;
        vOwn = 0.6 + 0.4 * sin(time * 0.35 + own.y * 40.0);
        // From the crown down to the ground, along the light.
        vec3 spot = from.xyz - sunWay * (1.0 - position.y) * from.w / max(sunWay.y, 0.3);
        vec3 side = normalize(cross(sunWay, cameraPosition - spot));
        spot += side * position.x * (0.35 + own.x * 0.6) * (1.3 - position.y * 0.5);
        gl_Position = projectionMatrix * viewMatrix * vec4(spot, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 sunTint; uniform float strength; varying vec2 vAt; varying float vOwn;
      void main() {
        float a = pow(1.0 - vAt.x * vAt.x, 2.0) * smoothstep(0.0, 0.4, vAt.y) * smoothstep(1.0, 0.55, vAt.y);
        gl_FragColor = vec4(mix(vec3(1.0, 0.95, 0.82), sunTint, 0.5), a * vOwn * strength);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }));
  shafts.frustumCulled = false;
  shafts.renderOrder = 6;
  group.add(banks, shafts);

  // The values an hour ago and now. In between they are blended, so that everything
  // keeps to the speed of the game and stands still with it.
  let before = null, now = null, tick = -1, last = 0, chosen = -1;
  const shown = { humidity: 0, fog: 0, mist: 0, dew: 0, frost: 0 };

  // Fills in how near water each square is, for the mist and the thicker fog there.
  function build(world) {
    const { size } = world, { data } = landMap.value.image;
    const wet = new Float32Array(size * size);
    world.cells.forEach((cell, i) => { wet[i] = inside(world, i % size, Math.floor(i / size)) && (cell.type === 'water' || cell.river !== undefined) ? 1 : 0; });
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let sum = 0, share = 0;
        for (let j = -2; j <= 2; j++) {
          for (let i = -2; i <= 2; i++) {
            if (x + i < 0 || y + j < 0 || x + i >= size || y + j >= size) continue;
            const weight = 1 / (1 + i * i + j * j);
            sum += weight;
            share += weight * wet[(y + j) * size + x + i];
          }
        }
        data[(y * size + x) * 4 + 3] = Math.min(1, (share / sum) * 1.25) * 255;
      }
    }
    landMap.value.needsUpdate = true;
    chosen = -1;
  }

  // Shafts fall beside tall leafy trees. New ones are only chosen while none shows.
  function choose(world, trees) {
    let count = 0;
    for (let tries = 0; tries < SHAFTS * 6 && count < SHAFTS * detail; tries++) {
      const tree = trees.leafyTree();
      if (!tree || tree.height < 1.6) continue;
      const angle = Math.random() * 6.283, out = tree.reach * (0.5 + Math.random() * 0.6);
      from.setXYZW(count++, tree.x + Math.cos(angle) * out, tree.y + tree.height * 0.95, tree.z + Math.sin(angle) * out, tree.height * 0.95);
    }
    shaft.instanceCount = count;
    from.needsUpdate = true;
    chosen = world.clock.day;
  }

  // progress runs from 0 to 1 through the hour. Returns what the air is like.
  function update(world, trees, progress, { wind, sunWay, sun, night, gloom, sky, off, still, inside: within = false }) {
    const { tick: hour } = world.clock;
    if (hour !== tick) {
      const next = airOf(world);
      before = now && hour === tick + 1 ? now : next;
      now = next;
      // Drift needs a start after a jump, too.
      if (tick < 0 || Math.abs(hour - tick) > 24) last = hour + progress;
      tick = hour;
    }
    for (const key of Object.keys(shown)) shown[key] = off ? 0 : before[key] + (now[key] - before[key]) * progress;
    const time = hour + progress, passed = Math.max(0, time - last);
    last = time;
    if (!still) {
      airDrift.value.addScaledVector(WIND_DIRECTION, passed * (CREEP + wind * BLOWN));
      uniforms.time.value = time;
    }
    airFog.value = shown.fog;
    airMist.value = shown.mist;
    wetUniforms.dewy.value = shown.dew * (1 - shown.frost);
    wetUniforms.frosty.value = shown.dew * shown.frost;
    // The colour of the sky, warmed by a low sun. Under the moon it is faint and blue.
    const light = Math.min(1, sun.intensity / 3) * (1 - night);
    airColor.value.set('#e9eef0').lerp(sun.color, 0.22).multiplyScalar(0.24 - 0.215 * night + 0.76 * light).lerp(sky, 0.42);
    const { x, y, radius } = landBounds(world);
    uniforms.area.value.set(x - world.size / 2, y - world.size / 2, radius, 0);
    banks.visible = !off && Math.max(shown.fog, shown.mist) > 0.02;

    // Low sun shows best, and damp air more than dry.
    const low = 1 - THREE.MathUtils.smoothstep(sunWay.y, 0.6, 0.92);
    const hazy = Math.min(1, 0.07 + shown.fog * 0.8 + Math.max(0, shown.humidity - 0.72) * 0.9);
    // Someone who stands among the trees sees them against the dark.
    sunlit.strength.value = off ? 0 : (within ? 0.24 * Math.max(0.26, hazy) * 1.5 : 0.24 * hazy) * (0.25 + 0.75 * low) * Math.max(0, 1 - night * 2) * Math.min(1, sun.intensity / 1.6) * Math.max(0, 1 - gloom * 1.5);
    sunlit.sunWay.value.copy(sunWay);
    sunlit.sunTint.value.copy(sun.color);
    if (chosen < 0 || (chosen !== world.clock.day && sunlit.strength.value < 0.005)) choose(world, trees);
    shafts.visible = sunlit.strength.value > 0.005;
    return shown;
  }

  return { group, build, update, reset: () => { tick = -1; before = now = null; chosen = -1; } };
}
