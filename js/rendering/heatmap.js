import * as THREE from 'three';
import { inside } from '../world/grid.js';
import { waterUniforms } from './water-light.js';

const ABOVE = 0.05;
const OPACITY = 0.86;

// Transparent colours laid over the land and water, with a fine grid. Corners
// take the average of the squares around them, so areas blend together.
export function createHeatmap() {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGrid;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrid = position.xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGrid;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 line = abs(fract(vGrid - 0.5) - 0.5) / fwidth(vGrid);
        diffuseColor.rgb *= 1.0 - 0.16 * (1.0 - min(1.0, min(line.x, line.y)));`);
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
        position.setXYZ(v++, x + i - size / 2, Math.max(surface, heights[(y + j) * (size + 1) + x + i]) + ABOVE, y + j - size / 2);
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
    const corners = new Float32Array((size + 1) ** 2), counts = new Uint8Array((size + 1) ** 2);
    for (const [x, y] of land) {
      const value = values[y * size + x];
      if (Number.isNaN(value)) continue;
      for (const k of [y * (size + 1) + x, y * (size + 1) + x + 1, (y + 1) * (size + 1) + x, (y + 1) * (size + 1) + x + 1]) {
        corners[k] += value;
        counts[k] += 1;
      }
    }
    const { color } = mesh.geometry.attributes;
    let v = 0;
    for (const [x, y] of land) {
      const empty = Number.isNaN(values[y * size + x]);
      for (const [i, j] of CORNERS) {
        const k = (y + j) * (size + 1) + x + i;
        const c = empty ? mixed.setRGB(0, 0, 0) : colorOf(corners[k] / counts[k]);
        color.setXYZW(v++, c.r, c.g, c.b, empty ? 0 : OPACITY);
      }
    }
    color.needsUpdate = true;
  }

  // Rebuilt the next time it is painted, so editing the land pays nothing for it.
  return { mesh, paint, clear: () => { world = null; } };
}
