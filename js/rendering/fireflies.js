import * as THREE from 'three';
import { graphics } from '../core/graphics.js';
import { felt } from '../data/biomes.js';
import { SEASONS } from '../data/climate.js';
import { FIREFLIES } from '../data/insects.js';
import { seasonAt } from '../simulation/calendar.js';
import { insectsAt } from '../simulation/insects.js';
import { cellAt } from '../world/grid.js';
import { surfaceHeight } from './terrain.js';

const MOST = 110, REACH = 15, SHARE = [0.35, 0.7, 1];

// How many fly tonight, from 0 to 1: they need a warm, dry night in their season, and beetles
// to be about in this part of the land.
export function firefliesAt(world, x, y) {
  const here = FIREFLIES[world.biome ?? 'home'], { weather } = world;
  if (!here) return 0;
  const season = here[SEASONS[seasonAt(world.clock).index].id] ?? 0;
  return season * Math.min(1, Math.max(0, (felt(world) - 9) / 6)) * Math.max(0, 1 - weather.rain * 4) * (weather.snow > 0.02 ? 0 : 1) * Math.min(1, insectsAt(world, x, y) * 1.6);
}

// Fireflies over the grass and between the trees on warm nights. Each lights up in its own time,
// but those of the Western Ghats flash together.
export function createFireflies() {
  const at = new Float32Array(MOST * 3), glow = new Float32Array(MOST), geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(at, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('glow', new THREE.BufferAttribute(glow, 1).setUsage(THREE.DynamicDrawUsage));
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { scale: { value: 800 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float glow; uniform float scale; varying float vGlow;
      void main() { vec4 eye = modelViewMatrix * vec4(position, 1.0); vGlow = glow; gl_Position = projectionMatrix * eye; gl_PointSize = glow < 0.01 ? 0.0 : clamp(0.34 * scale / -eye.z, 5.0, 90.0); }`,
    fragmentShader: `varying float vGlow;
      void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float core = exp(-d * d * 90.0), halo = exp(-d * d * 7.0) * (1.0 - smoothstep(0.7, 1.0, d));
        gl_FragColor = vec4(mix(vec3(0.55, 0.95, 0.16), vec3(1.0, 1.0, 0.7), core), vGlow * (core + halo * 0.3)); }`,
  }));
  points.frustumCulled = false;
  points.renderOrder = 6;
  points.visible = false;
  const flies = [];
  let since = 9, wanted = 0;

  function join(world, near) {
    const half = world.size / 2, angle = Math.random() * 6.28, far = 1.5 + Math.sqrt(Math.random()) * REACH, x = near.x + Math.cos(angle) * far, z = near.z + Math.sin(angle) * far, cell = cellAt(world, Math.floor(x + half), Math.floor(z + half));
    if (!cell || cell.type === 'rock' || (cell.type === 'soil' && !(cell.grass > 0.15) && !cell.tree)) return;
    const { together = 0 } = FIREFLIES[world.biome ?? 'home'];
    flies.push({ x, z, y: 0.25 + Math.random() ** 2 * 1.5, up: 0, turn: Math.random() * 6.28, phase: Math.random() * 40, beat: 2.1 + Math.random() * 1.5, late: Math.random() * (1 - together), together: Math.random() < together, grown: 0, leaving: false });
  }

  // near: what the camera looks at, or whoever walks. night: from 0 to 1.
  function update(world, dt, time, { near, night, wind, scale, still, off }) {
    since += dt;
    const half = world.size / 2;
    if (since > 0.6) {
      since = 0;
      const x = Math.max(0, Math.min(world.size - 1, Math.floor(near.x + half))), y = Math.max(0, Math.min(world.size - 1, Math.floor(near.z + half)));
      wanted = off || night < 0.35 ? 0 : Math.round(MOST * SHARE[graphics.values.effects] * firefliesAt(world, x, y) * Math.min(1, night * 1.3) * Math.max(0.2, 1 - wind));
      for (let k = 0; k < 24 && flies.length < wanted; k++) join(world, near);
      let spare = flies.length - wanted;
      for (const fly of flies) { if (Math.hypot(fly.x - near.x, fly.z - near.z) > REACH * 1.5 || spare > 0) { fly.leaving = true; spare -= 1; } }
    }
    points.visible = flies.length > 0;
    if (!flies.length) return;
    for (let i = flies.length - 1; i >= 0; i--) {
      const fly = flies[i];
      fly.grown = Math.max(0, Math.min(1, fly.grown + (fly.leaving ? -dt : dt) * 0.8));
      if (fly.leaving && !fly.grown) { flies.splice(i, 1); continue; }
      if (!still) {
        fly.turn += Math.sin(time * 0.9 + fly.phase) * dt * 1.6;
        fly.x += Math.sin(fly.turn) * dt * 0.38;
        fly.z += Math.cos(fly.turn) * dt * 0.38;
        fly.y = Math.max(0.12, Math.min(2.4, fly.y + Math.sin(time * 0.6 + fly.phase * 2) * dt * 0.16));
      }
    }
    flies.forEach((fly, i) => {
      const edge = world.size - 0.02, ground = surfaceHeight(world, Math.max(0, Math.min(edge, fly.x + half)), Math.max(0, Math.min(edge, fly.z + half)));
      at[i * 3] = fly.x; at[i * 3 + 1] = ground + fly.y; at[i * 3 + 2] = fly.z;
      // Up at once, and slowly out again.
      const beat = fly.together ? 2.4 : fly.beat, t = ((time + (fly.together ? fly.late * 0.3 : fly.phase)) / beat) % 1;
      glow[i] = fly.grown * Math.min(1, night * 1.3) * (still ? 0.6 : THREE.MathUtils.smoothstep(t, 0, 0.06) * (1 - THREE.MathUtils.smoothstep(t, 0.1, 0.42)));
    });
    geometry.setDrawRange(0, flies.length);
    points.material.uniforms.scale.value = scale;
    geometry.attributes.position.needsUpdate = geometry.attributes.glow.needsUpdate = true;
  }
  return { points, update, count: () => flies.length, clear() { flies.length = 0; points.visible = false; } };
}
