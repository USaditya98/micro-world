import * as THREE from 'three';
import { kindOf, nicheOf, SPECIES } from '../data/species.js';
import { cellAt, index, isDamp } from '../world/grid.js';
import { surfaceHeight } from './terrain.js';

const MOST = 3000;
// Tracks fill in after this many hours, and sooner while it snows.
const LASTS = 40;
// Prints in mud and wet sand dry out sooner.
const MUD_LASTS = 16;
// One set of prints for each kind: size, shape number, and distance between sets.
export const PRINTS = {
  rabbit: { size: 0.17, shape: 0, step: 0.42 },
  deer: { size: 0.17, shape: 1, step: 0.34 },
  fox: { size: 0.14, shape: 2, step: 0.3 },
  squirrel: { size: 0.11, shape: 0, step: 0.34 },
  goat: { size: 0.15, shape: 1, step: 0.32 },
  wolf: { size: 0.19, shape: 2, step: 0.36 },
};
PRINTS.person = { size: 0.26, shape: 3, step: 0.62 };
PRINTS.giant = { size: 0.26, shape: 1, step: 0.5 };
// Relatives leave the same prints, larger or smaller.
for (const id of Object.keys(SPECIES)) if (!PRINTS[id] && PRINTS[nicheOf(id)]) PRINTS[id] = PRINTS[nicheOf(id)];
// The same animals as at home, or their nearest kin, but for the larger relatives.
for (const [id, size] of Object.entries({ rabbit: 0.13, deer: 0.2, fox: 0.12, squirrel: 0.07, wolf: 0.17, red_squirrel: 0.07, red_fox: 0.12, grey_wolf: 0.17, arctic_wolf: 0.17 })) PRINTS[id] = { ...PRINTS[id], size };
// Too light, or without feet that press into the ground.
const LIGHT = ['Birds', 'Reptiles', 'Amphibians'];
for (const [id, print] of Object.entries({ leopard: { size: 0.17, shape: 2, step: 0.34 }, sloth_bear: { size: 0.24, shape: 3, step: 0.42 }, barking_deer: { size: 0.12, shape: 1, step: 0.26 }, nilgiri_langur: { size: 0.12, shape: 0, step: 0.34 }, macaque: { size: 0.11, shape: 0, step: 0.32 }, flying_squirrel: { size: 0.07, shape: 0, step: 0.3 } })) PRINTS[id] = print;
for (const id of Object.keys(PRINTS)) if (SPECIES[id] && LIGHT.includes(kindOf(id))) delete PRINTS[id];
PRINTS.emu = { size: 0.2, shape: 1, step: 0.44 };

// Footprints in snow, mud and wet sand, left where animals really walked. The oldest are used again.
export function createTracks() {
  const geometry = new THREE.InstancedBufferGeometry();
  const square = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  geometry.setIndex(square.index);
  geometry.setAttribute('position', square.getAttribute('position'));
  const place = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); // x, y, z, heading
  const slope = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2), 2);
  const kind = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3).fill(-999), 3); // time, size, shape
  for (const attribute of [place, slope, kind]) attribute.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('place', place);
  geometry.setAttribute('slope', slope);
  geometry.setAttribute('kind', kind);
  geometry.instanceCount = 0;
  const material = new THREE.ShaderMaterial({
    uniforms: { now: { value: 0 }, buried: { value: 0 }, snow: { value: 0 }, shade: { value: new THREE.Color() }, mud: { value: new THREE.Color() } },
    vertexShader: `
      attribute vec4 place; attribute vec2 slope; attribute vec3 kind;
      uniform float now; uniform float buried;
      varying vec2 vAt; varying float vLeft; varying float vShape; varying float vMud; varying float vDry;
      void main() {
        vDry = step(19.5, kind.z);
        // Shapes from 10 on are pressed into mud, which new snow does not fill, and from 20 on
        // into dry earth and sand, where they are faint.
        vMud = step(9.5, kind.z);
        vLeft = 1.0 - (now - buried * vMud - kind.x) / mix(${LASTS.toFixed(1)}, ${MUD_LASTS.toFixed(1)}, vMud);
        vShape = kind.z - 10.0 * vMud - 10.0 * vDry;
        // Forward is +y in the picture.
        vAt = vec2(-position.x, position.z) * 2.0;
        float s = sin(place.w), c = cos(place.w);
        vec2 at = vec2(position.x * c + position.z * s, position.z * c - position.x * s) * kind.y * 2.0 * step(0.0, vLeft);
        gl_Position = projectionMatrix * viewMatrix * vec4(place.x + at.x, place.y + dot(at, slope), place.z + at.y, 1.0);
      }`,
    fragmentShader: `
      uniform float snow; uniform vec3 shade; uniform vec3 mud;
      varying vec2 vAt; varying float vLeft; varying float vShape; varying float vMud; varying float vDry;
      float oval(vec2 at, vec2 size) { return smoothstep(1.0, 0.65, length((vAt - at) / size)); }
      void main() {
        vec2 side = vec2(abs(vAt.x), vAt.y);
        float mark;
        // Rabbit: two long hind feet in front of two small ones, one behind the other.
        if (vShape < 0.5) mark = smoothstep(1.0, 0.65, length((side - vec2(0.42, 0.45)) / vec2(0.2, 0.42))) + oval(vec2(0.08, -0.25), vec2(0.17, 0.2)) + oval(vec2(-0.06, -0.72), vec2(0.17, 0.2));
        // Deer: left and right hooves, each in two halves.
        else if (vShape < 1.5) {
          float foot = vAt.y > 0.0 ? 0.4 : -0.4;
          vec2 at = vAt - vec2(foot, foot * 1.2);
          mark = smoothstep(1.0, 0.65, length(vec2(abs(at.x) - 0.12, at.y) / vec2(0.1, 0.34)));
        }
        // Boots: a sole and a heel, left and right.
        else if (vShape > 2.5) {
          float foot = vAt.y > 0.0 ? 0.2 : -0.2;
          vec2 at = vAt - vec2(foot, foot * 2.5);
          mark = smoothstep(1.0, 0.7, length((at - vec2(0.0, 0.1)) / vec2(0.15, 0.24))) + smoothstep(1.0, 0.7, length((at + vec2(0.0, 0.25)) / vec2(0.12, 0.13)));
        }
        // Fox: neat single paws in a line.
        else mark = oval(vec2(0.0, -0.2), vec2(0.3, 0.26)) + smoothstep(1.0, 0.65, length((side - vec2(0.17, 0.32)) / vec2(0.13, 0.2))) + smoothstep(1.0, 0.65, length((side - vec2(0.38, 0.08)) / vec2(0.12, 0.18)));
        float solid = min(1.0, mark) * smoothstep(0.0, 0.5, vLeft) * mix(snow * 0.62, (1.0 - snow) * mix(0.5, 0.26, vDry), vMud);
        if (solid < 0.02) discard;
        gl_FragColor = vec4(mix(shade, mud, vMud), solid);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  // A warm light along the trail that someone has found.
  const GLOWS = 26;
  const glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vAt; void main() { vAt = uv * 2.0 - 1.0; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vAt; void main() {
      float d = length(vAt), rim = smoothstep(0.62, 0.8, abs(vAt.x)) * smoothstep(1.0, 0.86, abs(vAt.x));
      gl_FragColor = vec4(vec3(1.0, 0.83, 0.5), (0.13 * smoothstep(1.0, 0.2, abs(vAt.x)) + 0.3 * rim) * smoothstep(1.0, 0.6, abs(vAt.y)));
      #include <colorspace_fragment>
    }`,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  }), GLOWS);
  glow.count = 0;
  glow.frustumCulled = false;
  glow.renderOrder = 1;
  const spot = new THREE.Object3D();
  let next = 0, buried = 0, last = 0, changed = false;
  const whose = [];

  function add(world, speciesId, x, y, ground, heading) {
    const muddy = !deep(world), dry = muddy && !soft(world, Math.floor(x), Math.floor(y));
    const print = PRINTS[speciesId];
    const h = (dx, dy) => surfaceHeight(world, x + dx, y + dy);
    const onIce = ground > h(0, 0) + 0.02;
    place.setXYZW(next, x - world.size / 2, ground + 0.02, y - world.size / 2, heading);
    slope.setXY(next, onIce ? 0 : (h(0.1, 0) - h(-0.1, 0)) / 0.2, onIce ? 0 : (h(0, 0.1) - h(0, -0.1)) / 0.2);
    kind.setXYZ(next, material.uniforms.now.value - (muddy ? buried : 0), print.size, print.shape + (dry ? 20 : muddy ? 10 : 0));
    whose[next] = { speciesId, h: ground, x: x - world.size / 2, z: y - world.size / 2, heading, tick: world.clock.tick, lasts: muddy ? MUD_LASTS : LASTS };
    next = (next + 1) % MOST;
    geometry.instanceCount = Math.max(geometry.instanceCount, next || MOST);
    changed = true;
  }

  // Whether there is enough snow to leave a mark.
  const deep = ({ weather }) => weather.snow > 0.25;
  // Bare wet soil and damp sand take prints too.
  function soft(world, x, y) {
    const cell = cellAt(world, x, y);
    if (cell?.type === 'sand') return isDamp(world, index(world, x, y)) || world.weather.wet > 0.4;
    return cell?.type === 'soil' && cell.grass < 0.4 && (world.weather.wet > 0.35 || cell.soak > 0.12 || cell.puddle > 0.05);
  }

  // Dry sand and open earth keep a faint mark.
  function bare(world, x, y) {
    const cell = cellAt(world, x, y);
    return cell?.type === 'sand' || (cell?.type === 'soil' && cell.grass < 0.3);
  }

  return {
    mesh,
    add,
    marks: (world, x, y) => deep(world) || (world.weather.snow < 0.1 && (soft(world, Math.floor(x), Math.floor(y)) || bare(world, Math.floor(x), Math.floor(y)))),
    glow,
    // The freshest trail in front of someone at x, z who looks along yaw: its closest print, or
    // null. It is lit up from here on.
    trail(x, z, yaw, off = false) {
      if (off) { glow.count = 0; return null; }
      const good = whose.filter((print) => print && print.speciesId !== 'person' && last - print.tick < print.lasts * 0.8);
      let found = null, best = 0;
      for (const print of good) {
        const dx = print.x - x, dz = print.z - z, far = Math.hypot(dx, dz);
        if (far > 7 || far < 0.8 || (dx * Math.sin(yaw) - dz * Math.cos(yaw)) / far < 0.72) continue;
        const score = 1 / (1 + far * 0.25) + 1 / (1 + last - print.tick);
        if (score > best) { best = score; found = print; }
      }
      // One animal's way: prints of its kind from about the same time, not far apart.
      const way = found ? good.filter((print) => print.speciesId === found.speciesId && Math.abs(print.tick - found.tick) < 6 && Math.hypot(print.x - found.x, print.z - found.z) < 7).slice(-GLOWS) : [];
      way.forEach((print, i) => {
        spot.position.set(print.x, print.h + 0.035, print.z);
        spot.rotation.y = print.heading;
        spot.scale.set(0.5, 1, PRINTS[print.speciesId].step * 1.7);
        spot.updateMatrix();
        glow.setMatrixAt(i, spot.matrix);
      });
      glow.count = way.length;
      glow.instanceMatrix.needsUpdate = true;
      return found && way.length > 2 ? found : ((glow.count = 0), null);
    },
    update(world, progress, snowing, light) {
      const time = world.clock.tick + progress;
      // Fresh snow fills tracks in faster.
      if (snowing && time > last) buried += (time - last) * 2.5;
      last = time;
      material.uniforms.now.value = time + buried;
      material.uniforms.buried.value = buried;
      material.uniforms.mud.value.set('#4a3524').multiplyScalar(light);
      material.uniforms.snow.value = Math.min(1, Math.max(0, (world.weather.snow - 0.15) * 3));
      material.uniforms.shade.value.set('#6f89a8').multiplyScalar(light);
      mesh.visible = geometry.instanceCount > 0;
      if (!changed) return;
      changed = false;
      for (const attribute of [place, slope, kind]) attribute.needsUpdate = true;
    },
    clear() { glow.count = 0; geometry.instanceCount = 0; whose.length = 0; next = 0; buried = 0; last = 0; },
  };
}
