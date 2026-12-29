import * as THREE from 'three';
import { drawnHeight } from './bed.js';
import { inside, isWet } from '../world/grid.js';
import { waterUniforms } from './water-light.js';

const ABOVE = 0.05;
const OPACITY = 0.86;

// Transparent colours laid over the land and water. Corners take the average of the
// squares around them, so areas blend together. Colours end along the real shore,
// or along a soft curve where a layer has nothing to show.
export function createHeatmap() {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false });
  const shore = { value: 0 };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { shore, waterHeight: waterUniforms.waterHeight });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float ground;\nvarying float vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = ground;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGround;\nuniform float shore;\nuniform float waterHeight;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.a = ${OPACITY} * smoothstep(0.3, 0.7, vColor.a);
        // Leaves the lakes clear when a layer is only about the land.
        diffuseColor.a *= mix(1.0, smoothstep(-0.01, 0.02, vGround - waterHeight), shore);`);
  };
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  mesh.visible = false;
  let world = null, land = [], height = NaN;
  const CORNERS = [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]];

  function build(next) {
    world = next;
    land = [];
    for (let y = 0; y < world.size; y++) for (let x = 0; x < world.size; x++) if (inside(world, x, y)) land.push([x, y]);
    mesh.geometry.dispose();
    mesh.geometry = new THREE.BufferGeometry();
    mesh.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(land.length * 18), 3));
    mesh.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(land.length * 24), 4));
    const ground = new Float32Array(land.length * 6);
    let v = 0;
    for (const [x, y] of land) for (const [i, j] of CORNERS) ground[v++] = drawnHeight(world.heights[(y + j) * (world.size + 1) + x + i]);
    mesh.geometry.setAttribute('ground', new THREE.BufferAttribute(ground, 1));
    height = NaN;
    drape();
  }

  // Follows the ground, or the water's surface where that is higher.
  function drape() {
    const surface = waterUniforms.waterHeight.value;
    if (Math.abs(surface - height) < 0.005) return;
    height = surface;
    const { size, heights } = world;
    const { position } = mesh.geometry.attributes;
    let v = 0;
    for (const [x, y] of land) {
      for (const [i, j] of CORNERS) {
        position.setXYZ(v++, x + i - size / 2, Math.max(surface, drawnHeight(heights[(y + j) * (size + 1) + x + i])) + ABOVE, y + j - size / 2);
      }
    }
    position.needsUpdate = true;
  }

  // values has one number per cell, NaN where the land should show through.
  function paint(next, values, ramp) {
    if (world !== next) build(next);
    else drape();
    const { size } = world;
    const stops = ramp.map(([at, hex]) => [at, new THREE.Color(hex)]);
    const mixed = new THREE.Color();
    const colorOf = (value) => {
      if (value <= stops[0][0]) return stops[0][1];
      const k = stops.findIndex(([at]) => at >= value);
      if (k < 0) return stops.at(-1)[1];
      const [a, from] = stops[k - 1], [b, to] = stops[k];
      return mixed.lerpColors(from, to, (value - a) / (b - a));
    };
    const wide = size + 1;
    const corners = new Float32Array(wide ** 2), counts = new Uint8Array(wide ** 2), missing = new Uint8Array(wide ** 2);
    let clear = false;
    for (const [x, y] of land) {
      const value = values[y * size + x];
      const none = Number.isNaN(value), wet = none && isWet(world, world.cells[y * size + x]);
      clear ||= wet;
      for (const k of [y * wide + x, y * wide + x + 1, (y + 1) * wide + x, (y + 1) * wide + x + 1]) {
        if (!none) { corners[k] += value; counts[k] += 1; } else if (!wet) missing[k] += 1;
      }
    }
    shore.value = clear ? 1 : 0;
    const cover = Float32Array.from(counts, (n, k) => (n + missing[k] ? n / (n + missing[k]) : 1));
    for (let k = 0; k < corners.length; k++) if (counts[k]) corners[k] /= counts[k];
    // Carries colour a little way under the water, so that it reaches the shore.
    for (let pass = 0; pass < 3; pass++) {
      const known = counts.slice();
      for (let k = 0; k < corners.length; k++) {
        if (known[k]) continue;
        const near = [k % wide ? k - 1 : -1, k % wide < size ? k + 1 : -1, k - wide, k + wide].filter((n) => known[n]);
        if (!near.length) continue;
        corners[k] = near.reduce((sum, n) => sum + corners[n], 0) / near.length;
        counts[k] = 1;
      }
    }
    const { color } = mesh.geometry.attributes;
    let v = 0;
    for (const [x, y] of land) {
      for (const [i, j] of CORNERS) {
        const k = (y + j) * wide + x + i;
        const c = colorOf(corners[k]);
        color.setXYZW(v++, c.r, c.g, c.b, counts[k] ? cover[k] : 0);
      }
    }
    color.needsUpdate = true;
  }

  // Rebuilt the next time it is painted, so editing the land pays nothing for it.
  return { mesh, paint, clear: () => { world = null; } };
}
