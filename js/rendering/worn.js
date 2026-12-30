import * as THREE from 'three';
import { TRAILS } from '../data/trails.js';

// So many dots a square, and how wide a trail is on either side of its middle: worn a little, and
// worn bare.
const DOTS = 6, NARROW = 0.1, WIDE = 0.3, EDGE = 0.17;
const WAYS = [[1, 0], [0, 1], [1, 1], [-1, 1]];
// Shared with the ground, which shows bare earth there.
export const wornUniforms = { wornMap: { value: new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat) }, wornColour: { value: new THREE.Color('#a5835a') } };

const roll = (x, y, turn) => { const n = Math.sin(x * 127.1 + y * 311.7 + turn * 74.7) * 43758.5453; return n - Math.floor(n); };

// The trails that animals have worn, drawn as thin winding lines from square to square.
export function createWorn() {
  // The feet of a village wear wider ways than those of animals.
  let size = 0, dots = null, widest = WIDE;

  function line(ax, ay, aw, bx, by, bw) {
    const wide = size * DOTS, reach = widest + EDGE, long = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
    const left = Math.max(0, Math.floor((Math.min(ax, bx) - reach) * DOTS)), right = Math.min(wide - 1, Math.ceil((Math.max(ax, bx) + reach) * DOTS));
    const top = Math.max(0, Math.floor((Math.min(ay, by) - reach) * DOTS)), bottom = Math.min(wide - 1, Math.ceil((Math.max(ay, by) + reach) * DOTS));
    for (let j = top; j <= bottom; j++) for (let k = left; k <= right; k++) {
      const x = (k + 0.5) / DOTS, y = (j + 0.5) / DOTS;
      const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long)), w = aw + (bw - aw) * t;
      const far = Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t) - (NARROW + (widest - NARROW) * w);
      if (far >= EDGE) continue;
      const much = 255 * (0.35 + 0.65 * w) * Math.min(1, w * 6) * (far <= 0 ? 1 : 1 - far / EDGE), at = j * wide + k;
      if (much > dots[at]) dots[at] = much;
    }
  }

  // Can stop at every yield and go on later. Until it is done, the trails stay as they were.
  function* repaint({ trails, cells, size: now, village }) {
    widest = village ? 0.5 : WIDE;
    if (now !== size) {
      size = now;
      wornUniforms.wornMap.value.dispose();
      const map = new THREE.DataTexture(new Uint8Array((size * DOTS) ** 2), size * DOTS, size * DOTS, THREE.RedFormat);
      Object.assign(map, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true });
      wornUniforms.wornMap.value = map;
    }
    dots = new Uint8Array((size * DOTS) ** 2);
    const from = TRAILS.shows * 0.8;
    // From nothing to worn bare.
    const wear = (x, y) => (x < 0 || y < 0 || x >= size || y >= size || cells[y * size + x].type === 'water' ? 0 : Math.min(1, Math.max(0, ((trails?.worn[y * size + x] ?? 0) - from) / (0.85 - from))));
    const px = (x, y) => x + 0.5 + (roll(x, y, 1) - 0.5) * 0.62, py = (x, y) => y + 0.5 + (roll(x, y, 2) - 0.5) * 0.62;
    let count = 0;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const here = wear(x, y);
      if (!here) continue;
      for (const [dx, dy] of WAYS) {
        const there = wear(x + dx, y + dy);
        if (!there) continue;
        // No short cut beside a way that is already there, or bends would fill up.
        if (dx && dy && Math.max(wear(x + dx, y), wear(x, y + dy)) >= Math.min(here, there) * 0.7) continue;
        line(px(x, y), py(x, y), here, px(x + dx, y + dy), py(x + dx, y + dy), there);
        if (++count % 12 === 0) yield;
      }
    }
    const map = wornUniforms.wornMap.value;
    map.image.data = dots;
    map.needsUpdate = true;
  }

  return {
    repaint,
    // How bare the ground is at a point, from 0 to 1.
    at(x, y) {
      const wide = size * DOTS, k = Math.floor(x * DOTS), j = Math.floor(y * DOTS);
      return dots && k >= 0 && j >= 0 && k < wide && j < wide ? dots[j * wide + k] / 255 : 0;
    },
  };
}
