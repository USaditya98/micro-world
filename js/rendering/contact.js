import * as THREE from 'three';
import { inside } from '../world/grid.js';

// Soft shade where things meet the ground: under trees, around stones and in hollows,
// where less light from the sky gets in. And a map of the grass that animals press down.

// Dots per square in each map.
const SHADE_DOTS = 4;
const TREAD_DOTS = 3;
// Seconds until most of the pressed grass stands up again.
const SPRINGS_BACK = 1.6;

const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
export const contactUniforms = { shadeMap: { value: blank }, treadMap: { value: blank } };

function picture(old, size, channels) {
  if (old !== blank) old.dispose();
  const made = new THREE.DataTexture(new Uint8Array(size * size * channels), size, size, channels === 1 ? THREE.RedFormat : THREE.RGBAFormat);
  made.minFilter = made.magFilter = THREE.LinearFilter;
  made.unpackAlignment = 1;
  return made;
}

export function createContact() {
  let hollows = null, size = 0, shadeSize = 0, treadSize = 0;
  let pressed = new Float32Array(0), alive = false;

  function build(world) {
    size = world.size;
    shadeSize = size * SHADE_DOTS;
    treadSize = size * TREAD_DOTS;
    contactUniforms.shadeMap.value = picture(contactUniforms.shadeMap.value, shadeSize, 1);
    contactUniforms.treadMap.value = picture(contactUniforms.treadMap.value, treadSize, 4);
    contactUniforms.treadMap.value.needsUpdate = true;
    pressed = new Float32Array(treadSize * treadSize);

    // How far each corner lies below the land around it.
    const n = size + 1, { heights } = world;
    const deep = new Float32Array(n * n);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        let sum = 0, count = 0;
        for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
          const i = x + dx, j = y + dy;
          if (i < 0 || j < 0 || i >= n || j >= n || !inside(world, Math.min(size - 1, i), Math.min(size - 1, j))) continue;
          sum += heights[j * n + i];
          count += 1;
        }
        if (count) deep[y * n + x] = Math.min(0.34, Math.max(0, (sum / count - heights[y * n + x] - 0.05) * 0.42));
      }
    }
    hollows = new Float32Array(shadeSize * shadeSize);
    for (let j = 0; j < shadeSize; j++) {
      for (let i = 0; i < shadeSize; i++) {
        const px = (i + 0.5) / SHADE_DOTS, py = (j + 0.5) / SHADE_DOTS, x = Math.floor(px), y = Math.floor(py), u = px - x, v = py - y;
        const at = y * n + x;
        hollows[j * shadeSize + i] = (deep[at] * (1 - u) + deep[at + 1] * u) * (1 - v) + (deep[at + n] * (1 - u) + deep[at + n + 1] * u) * v;
      }
    }
  }

  // things: [x, z, radius, strength] of everything that stands on the ground.
  function shade(things) {
    const map = contactUniforms.shadeMap.value, { data } = map.image;
    const open = new Float32Array(hollows.length);
    hollows.forEach((v, k) => { open[k] = 1 - v; });
    for (const [x, z, radius, strength] of things) {
      const cx = (x + size / 2) * SHADE_DOTS, cy = (z + size / 2) * SHADE_DOTS, r = radius * SHADE_DOTS;
      for (let j = Math.max(0, Math.floor(cy - r)); j <= Math.min(shadeSize - 1, cy + r); j++) {
        for (let i = Math.max(0, Math.floor(cx - r)); i <= Math.min(shadeSize - 1, cx + r); i++) {
          const away = Math.hypot(i + 0.5 - cx, j + 0.5 - cy) / r;
          if (away < 1) open[j * shadeSize + i] *= 1 - strength * (1 - away * away) ** 2;
        }
      }
    }
    // Many things together never make it fully dark.
    open.forEach((v, k) => { data[k] = Math.min(0.62, 1 - v) * 255; });
    map.needsUpdate = true;
  }

  // walkers have a position, and tread: how wide they press the grass.
  function tread(walkers, dt) {
    if (!(dt > 0)) return;
    const map = contactUniforms.treadMap.value, { data } = map.image;
    const left = Math.exp(-dt / SPRINGS_BACK);
    let any = false;
    if (alive) {
      for (let k = 0; k < pressed.length; k++) {
        if (!pressed[k]) continue;
        pressed[k] = pressed[k] < 0.01 ? 0 : pressed[k] * left;
        data[k * 4 + 2] = pressed[k] * 255;
        any = true;
      }
    }
    for (const { position, tread: wide } of walkers) {
      if (!wide) continue;
      const cx = (position.x + size / 2) * TREAD_DOTS, cy = (position.z + size / 2) * TREAD_DOTS, r = wide * TREAD_DOTS + 0.6;
      for (let j = Math.max(0, Math.floor(cy - r)); j <= Math.min(treadSize - 1, cy + r); j++) {
        for (let i = Math.max(0, Math.floor(cx - r)); i <= Math.min(treadSize - 1, cx + r); i++) {
          const dx = i + 0.5 - cx, dy = j + 0.5 - cy, away = Math.hypot(dx, dy);
          const force = 1 - (away / r) ** 2, k = j * treadSize + i;
          if (force <= pressed[k]) continue;
          pressed[k] = force;
          data[k * 4] = 127.5 + (dx / Math.max(0.3, away)) * 127;
          data[k * 4 + 1] = 127.5 + (dy / Math.max(0.3, away)) * 127;
          data[k * 4 + 2] = force * 255;
          any = true;
        }
      }
    }
    alive = any;
    if (any) map.needsUpdate = true;
  }

  return { build, shade, tread };
}
