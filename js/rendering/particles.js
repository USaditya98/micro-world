import * as THREE from 'three';
import { seasonOf } from '../simulation/weather.js';
import { cellAt, landBounds } from '../world/grid.js';
import { surfaceHeight } from './terrain.js';
import { waterUniforms } from './water-light.js';
import { WIND_DIRECTION } from './wind.js';

const MOST = 420;
// Closer than this, pollen is large enough to see.
const POLLEN_FROM = 62;
const POLLEN = 90;

const COLOURS = {
  pollen: ['#fff2b0', '#fff9dc', '#f7e6a0'],
  dust: ['#cdb18a', '#bfa27c'],
  sand: ['#ead9ae', '#dcc797'],
  snow: ['#f6fafc', '#e6eef4'],
  smoke: ['#5a5a5e', '#76767a', '#929296'],
  splash: ['#e8f7fb', '#cfeaf2'],
  mud: ['#4a3422', '#5d432c'],
};
for (const [id, list] of Object.entries(COLOURS)) COLOURS[id] = list.map((hex) => new THREE.Color(hex));

// Small things in the air: pollen, dust from running feet, smoke, and drops thrown up
// by fish. All are soft dots in one mesh.
export function createParticles({ detail }) {
  const place = new THREE.BufferAttribute(new Float32Array(MOST * 3), 3);
  const look = new THREE.BufferAttribute(new Float32Array(MOST * 2), 2); // size, how solid
  const tint = new THREE.BufferAttribute(new Float32Array(MOST * 3), 3);
  for (const attribute of [place, look, tint]) attribute.setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.BufferGeometry().setAttribute('position', place).setAttribute('look', look).setAttribute('tint', tint);
  const uniforms = { scale: { value: 1 }, light: { value: new THREE.Color() } };
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      attribute vec2 look; attribute vec3 tint; uniform float scale; varying vec3 vTint; varying float vSolid;
      void main() {
        vec4 at = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * at;
        float dots = look.x * scale / -at.z;
        // Never smaller than a dot on the screen, but fainter instead.
        gl_PointSize = max(dots, 1.5);
        vTint = tint;
        // Whatever floats right in front of an eye is not seen.
        vSolid = look.y * min(1.0, dots / 1.5) * smoothstep(0.3, 2.4, -at.z);
      }`,
    fragmentShader: `
      uniform vec3 light; varying vec3 vTint; varying float vSolid;
      void main() {
        float a = vSolid * smoothstep(0.5, 0.12, length(gl_PointCoord - 0.5));
        if (a < 0.01) discard;
        gl_FragColor = vec4(vTint * light, a);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  }));
  points.frustumCulled = false;
  points.renderOrder = 6;
  const pool = Array.from({ length: MOST }, () => ({ left: 0 }));
  let floating = 0, owed = 0, gusts = 0, fire = 0, wisps = 0, puffs = 0;

  function add(kind, x, y, z, more) {
    const p = pool.find((one) => one.left <= 0);
    if (!p) return;
    const colours = COLOURS[kind];
    Object.assign(p, { kind, x, y, z, vx: 0, vy: 0, vz: 0, size: 0.1, grow: 0, solid: 0.5, weight: 0, drift: 0, life: 1, phase: Math.random() * 6.28, floor: -9, colour: colours[Math.floor(Math.random() * colours.length)] }, more);
    p.left = p.life;
  }
  const spread = (r) => (Math.random() - 0.5) * 2 * r;

  function splash(x, y, z, strength = 1) {
    for (let i = 0; i < 9 * strength; i++) {
      const angle = Math.random() * 6.28, out = 0.3 + Math.random() * 0.7;
      add('splash', x, y + 0.03, z, { vx: Math.cos(angle) * out, vz: Math.sin(angle) * out, vy: 1.3 + Math.random() * 1.5, weight: 6.5, size: 0.05 + Math.random() * 0.05, solid: 0.9, life: 0.75, floor: y });
    }
  }

  // Thrown up by wheels: water from a ford, and clods of mud.
  function spray(x, y, z, speed) {
    for (let i = 0; i < 4 + speed * 2; i++) { const a = Math.random() * 6.28, out = 0.3 + Math.random() * 0.5 * speed; add('splash', x, y + 0.04, z, { vx: Math.cos(a) * out, vz: Math.sin(a) * out, vy: 0.8 + Math.random() * 0.7 * speed, weight: 6.5, size: 0.05 + Math.random() * 0.07, solid: 0.85, life: 0.8, floor: y }); }
  }
  function mud(x, y, z, speed) {
    for (let i = 0; i < 1 + speed; i++) { const a = Math.random() * 6.28, out = 0.2 + Math.random() * 0.4; add('mud', x, y + 0.08, z, { vx: Math.cos(a) * out, vz: Math.sin(a) * out, vy: 0.7 + Math.random() * 0.45 * speed, weight: 7, size: 0.035 + Math.random() * 0.045, solid: 1, life: 0.8, floor: y }); }
  }

  // Dust, or powdery snow, from the feet of a running animal.
  // speed: of the wheel that throws it up from a bare road, rather than a foot.
  function kick(world, x, y, position, speed = 0) {
    const cell = cellAt(world, Math.floor(x), Math.floor(y));
    const { weather } = world;
    if (!cell || cell.type === 'water') return;
    const snowy = weather.snow > 0.3;
    if (!snowy && (weather.wet > 0.25 || weather.water > 1.05 || (!speed && cell.type === 'soil' && cell.grass > 0.45 && weather.water > 0.4))) return;
    const kind = snowy ? 'snow' : cell.type === 'sand' ? 'sand' : 'dust';
    if (speed) for (let i = 0; i < 2; i++) add(kind, position.x + spread(0.16), position.y + 0.1, position.z + spread(0.16), { vx: spread(0.5), vz: spread(0.5), vy: 0.3 + Math.random() * 0.3, size: 0.34 + speed * 0.1, grow: 1.1, solid: 0.2 + speed * 0.075, drift: 0.8, life: 1.7 + Math.random() * 1.3 });
    else for (let i = 0; i < 2; i++) add(kind, position.x + spread(0.12), position.y + 0.06, position.z + spread(0.12), { vx: spread(0.25), vz: spread(0.25), vy: 0.25 + Math.random() * 0.3, size: 0.2, grow: 0.5, solid: 0.34, drift: 0.7, life: 0.9 + Math.random() * 0.5 });
  }

  // fires: places where a tree still smoulders. brightness colours everything.
  function update(world, dt, { camera, target, wind, night, gloom, brightness, scale, fires, pollen, camp = null, chimneys = [] }) {
    uniforms.scale.value = scale;
    uniforms.light.value.copy(brightness);
    const half = world.size / 2, { weather } = world;
    if (dt > 0) {
      const season = seasonOf(world.clock.day, world).id;
      const near = camera.position.distanceTo(target);
      const flowering = pollen && (season === 'spring' || season === 'summer') && weather.rain < 0.05 && weather.wet < 0.4 && near < POLLEN_FROM;
      const wanted = flowering ? POLLEN * detail * (1 - night) * (1 - gloom * 0.7) : 0;
      const reach = Math.min(landBounds(world).radius, 3 + near * 0.32);
      for (let tries = 0; floating < wanted && tries < 3; tries++) {
        const x = target.x + spread(reach), z = target.z + spread(reach), cell = cellAt(world, Math.floor(x + half), Math.floor(z + half));
        if (!cell || cell.type === 'water' || cell.grass < 0.2) continue;
        add('pollen', x, surfaceHeight(world, x + half, z + half) + 0.2 + Math.random() * 1.8, z, { vy: 0.05, size: (0.045 + Math.random() * 0.035) * (near < 9 ? 0.32 : 1), solid: 0.85, drift: 1.1, life: 5 + Math.random() * 5 });
        floating += 1;
      }
      // Wind lifts dust from parched open ground.
      if (weather.water < 0.35 && weather.snow < 0.05) {
        gusts = Math.min(3, gusts + dt * (4 + wind * 22) * detail);
        for (; gusts >= 1; gusts -= 1) {
          const x = target.x + spread(reach), z = target.z + spread(reach), cell = cellAt(world, Math.floor(x + half), Math.floor(z + half));
          if (!cell || cell.type === 'water' || cell.type === 'rock' || cell.grass > 0.3) continue;
          add(cell.type === 'sand' ? 'sand' : 'dust', x, surfaceHeight(world, x + half, z + half) + 0.08, z, { vy: 0.18, size: 0.35, grow: 0.5, solid: 0.2, drift: 3, life: 1.6 + Math.random() });
        }
      }
      // The thin smoke of a campfire.
      wisps = camp ? Math.min(2, wisps + dt * 4.2) : 0;
      for (; wisps >= 1; wisps -= 1) add('smoke', camp.x + spread(0.05), camp.y + 0.12 + 0.3 * camp.much, camp.z + spread(0.05), { vx: spread(0.05), vz: spread(0.05), vy: 0.5 + Math.random() * 0.2, size: 0.11, grow: 0.34, solid: 0.17, drift: 0.9, life: 2.6 + Math.random() * 1.6 });
      // And of the chimneys of a village.
      puffs = chimneys.length ? Math.min(4, puffs + dt * Math.min(26, chimneys.length * 1.7) * detail) : 0;
      for (; puffs >= 1; puffs -= 1) { const from = chimneys[Math.floor(Math.random() * chimneys.length)]; add('smoke', from.x + spread(0.05), from.y, from.z + spread(0.05), { vx: spread(0.05), vz: spread(0.05), vy: 0.42 + Math.random() * 0.2, size: 0.17, grow: 0.3, solid: 0.34, drift: 0.7, life: 3 + Math.random() * 2 }); }
      fire = fires.length ? Math.min(3, fire + dt * Math.min(34, 8 + fires.length)) : 0;
      for (; fire >= 1; fire -= 1) {
        const from = fires[Math.floor(Math.random() * fires.length)];
        add('smoke', from.x + spread(0.12), from.y + from.height * (0.35 + Math.random() * 0.6), from.z + spread(0.12), { vy: 0.85 + Math.random() * 0.4, size: 0.45, grow: 0.42, solid: 0.42, drift: 1.6, life: 3.5 + Math.random() * 2 });
      }
    }
    let count = 0;
    floating = 0;
    for (const p of pool) {
      if (p.left <= 0) continue;
      p.left -= dt;
      if (p.left <= 0) continue;
      const age = 1 - p.left / p.life;
      p.vy -= p.weight * dt;
      p.x += (p.vx + WIND_DIRECTION.x * wind * p.drift) * dt;
      p.z += (p.vz + WIND_DIRECTION.y * wind * p.drift) * dt;
      p.y += p.vy * dt;
      if (p.kind === 'pollen') {
        floating += 1;
        p.phase += dt;
        p.x += Math.sin(p.phase * 0.9) * 0.12 * dt;
        p.y += Math.sin(p.phase * 1.3) * 0.12 * dt;
      } else if (p.weight === 0) {
        // Air slows it down as it spreads.
        const slower = Math.exp(-dt * (p.kind === 'smoke' ? 0.25 : 2));
        p.vx *= slower; p.vy *= slower; p.vz *= slower;
      }
      if (p.y < p.floor) { p.left = 0; continue; }
      place.setXYZ(count, p.x, p.y, p.z);
      const shown = Math.min(1, age * 7) * Math.min(1, (1 - age) * (p.kind === 'pollen' ? 5 : 1.6));
      look.setXY(count, p.size + p.grow * age * p.life * 0.6, p.solid * shown);
      tint.setXYZ(count, p.colour.r, p.colour.g, p.colour.b);
      count += 1;
    }
    geometry.setDrawRange(0, count);
    points.visible = count > 0;
    for (const attribute of [place, look, tint]) attribute.needsUpdate = true;
  }

  // Height of the water, for drops thrown up from it.
  const surface = () => waterUniforms.waterHeight.value;
  return { points, update, splash: (x, z, strength) => splash(x, surface(), z, strength), kick, spray, mud, clear: () => { for (const p of pool) p.left = 0; floating = 0; } };
}
