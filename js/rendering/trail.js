import * as THREE from 'three';
import { joinPlaces, rounded } from '../core/route.js';
import { FOREST } from '../data/trees.js';
import { cellAt, isRiver, isWet } from '../world/grid.js';

// So many dots a square. A footpath, and the ruts of a road, with grass between them.
const DOTS = 8, WIDE = 0.62, RUT = 0.53, TYRE = 0.17;
// Water that can be waded through on the way.
const WADES = 0.36, PLACES = 3;
// Shared with the ground, which is trodden bare along the path.
export const trailUniforms = { trailMap: { value: new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat) }, underfoot: { value: 0 } };
const { smoothstep } = THREE.MathUtils;

// A footpath past the places to rest, or a road for a jeep. It is only seen from the ground,
// and stays the same for as long as the forest does.
export function createTrail() {
  let size = 1, dots = null, paths = [];

  // Places all over the land, so that the path leads everywhere.
  function morePlaces(world, footing) {
    const found = [], step = world.size / PLACES;
    for (let j = 0; j < PLACES; j++) for (let i = 0; i < PLACES; i++) {
      const mx = (i + 0.5) * step, my = (j + 0.5) * step;
      let best = null;
      for (let y = Math.floor(my - step * 0.35); y < my + step * 0.35; y++) for (let x = Math.floor(mx - step * 0.35); x < mx + step * 0.35; x++) {
        const cell = cellAt(world, x, y);
        if (!cell || cell.type !== 'soil' || cell.tree || !footing(x + 0.5, y + 0.5)) continue;
        const far = Math.hypot(x - mx, y - my);
        if (!(far >= best?.far)) best = { x, y, far };
      }
      if (best) found.push(best);
    }
    return found;
  }

  function paint(path, loop) {
    const wide = size * DOTS, reach = loop ? RUT + TYRE + 0.45 : WIDE + 0.5, n = path.length;
    for (let i = loop ? 0 : 1; i < n; i++) {
      const a = path[(i + n - 1) % n], b = path[i], long = Math.hypot(b.x - a.x, b.y - a.y) || 1, steps = Math.max(1, Math.ceil(long * 4)), ux = (b.x - a.x) / long, uy = (b.y - a.y) / long;
      for (let s = 0; s < steps; s++) {
        const x = a.x + ((b.x - a.x) * s) / steps, y = a.y + ((b.y - a.y) * s) / steps;
        for (let j = Math.floor((y - reach) * DOTS); j <= (y + reach) * DOTS; j++) for (let k = Math.floor((x - reach) * DOTS); k <= (x + reach) * DOTS; k++) {
          if (k < 0 || j < 0 || k >= wide || j >= wide) continue;
          const dx = (k + 0.5) / DOTS - x, dy = (j + 0.5) / DOTS - y;
          let much;
          if (loop) {
            // Only straight to the side, or the ends of each piece would fill the ruts.
            if (Math.abs(dx * ux + dy * uy) > 0.2) continue;
            const aside = Math.abs(dx * uy - dy * ux);
            much = Math.max(1 - smoothstep(Math.abs(aside - RUT), TYRE * 0.7, TYRE + 0.22), aside < RUT ? 0.4 : 0);
          } else much = 1 - smoothstep(Math.hypot(dx, dy), WIDE * 0.45, reach);
          if (much * 255 > dots[j * wide + k]) dots[j * wide + k] = much * 255;
        }
      }
    }
  }

  return {
    get paths() { return paths; },
    // footing(x, y): { h, deep } of the ground there. road: the way of a jeep, instead of a footpath.
    build(world, places, footing, road = null) {
      size = world.size;
      dots = new Uint8Array((size * DOTS) ** 2);
      if (road) paths = [road.dots];
      else if (!places.length) paths = [];
      else {
        const cost = (x, y) => {
          const cell = cellAt(world, x, y);
          if (!cell || cell.tree?.growth >= FOREST.blocks) return 0;
          if (isWet(world, cell)) return isRiver(cell) && (footing(x + 0.5, y + 0.5)?.deep ?? 9) < WADES ? 4 : 0;
          return cell.type === 'rock' ? 2.5 : 1;
        };
        const spots = [...places.map(({ x, y }) => ({ x: Math.floor(x), y: Math.floor(y) })), ...morePlaces(world, footing)];
        paths = joinPlaces(size, spots, { cost, height: (x, y) => footing(x, y)?.h ?? 0 }).map((path) => rounded(path, 4));
      }
      for (const path of paths) paint(path, Boolean(road));
      trailUniforms.trailMap.value.dispose();
      const map = new THREE.DataTexture(dots, size * DOTS, size * DOTS, THREE.RedFormat);
      Object.assign(map, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true });
      map.unpackAlignment = 1;
      trailUniforms.trailMap.value = map;
    },
    // The closest place on the path, and which way it leads on from there.
    near(x, y, reach) {
      let best = null;
      for (const path of paths) path.forEach((p, i) => {
        const far = Math.hypot(p.x - x, p.y - y), ahead = Math.min(path.length - 1, i + 6), next = path[ahead === i ? Math.max(0, i - 6) : ahead];
        if (far < (best?.far ?? reach)) best = { ...p, far, yaw: Math.atan2(next.x - p.x, p.y - next.y) };
      });
      return best;
    },
    // How trodden the ground is at a point, from 0 to 1.
    at(x, y) {
      const wide = size * DOTS, k = Math.floor(x * DOTS), j = Math.floor(y * DOTS);
      return dots && k >= 0 && j >= 0 && k < wide && j < wide ? dots[j * wide + k] / 255 : 0;
    },
  };
}
