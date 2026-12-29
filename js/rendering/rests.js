import * as THREE from 'three';
import { cellAt, isWalkable, isWet } from '../world/grid.js';
import { refine } from './close-up.js';
import { merge } from './models.js';
import { stony } from './stone.js';
import { surfaceHeight } from './terrain.js';
import { joined, place, turned, wood, woody } from './undergrowth.js';

const MOST = 4, APART = 11, SEES = 9;
// A log to sit on, cut flat on top, with the cold stones and charred sticks of a fire in front
// of it. It faces +Z.
function timber() {
  const across = [-0.66, -0.4, -0.1, 0.2, 0.5, 0.68].map((x, i) => [x, 0.25 + 0.006 * Math.sin(i * 2.1), 0.008 * Math.cos(i * 1.7), 0.125 + 0.007 * Math.sin(i * 3.3)]);
  const seat = wood(across, 26);
  // The flat side shows the wood itself.
  for (let i = 0; i < seat.position.length; i += 3) if (seat.position[i + 1] > 0.315) {
    seat.position[i + 1] = 0.315;
    seat.normal.splice(i, 3, 0, 1, 0);
    seat.color.splice(i, 3, 1.75, 1.42, 1.02);
  }
  const char = (part) => { for (let i = 0; i < part.color.length; i++) part.color[i] = 0.32; return part; };
  return joined([
    seat,
    ...[-0.42, 0.42].map((x) => turned(wood([[0, 0, 0, 0.115], [0.09, 0, 0, 0.108], [0.19, 0, 0, 0.112]], 18), place(x, -0.05, 0, 0, 0, Math.PI / 2))),
    ...[[0.2, 1.42, 0.4, 0.18], [-0.05, 1.5, 1.9, 0.14], [0.02, 1.4, 3.2, 0.2], [-0.12, 1.45, 5.1, 0.12]].map(([x, z, turn, lean]) => char(turned(wood([[-0.17, 0, 0, 0.024], [0, 0.006, 0, 0.026], [0.19, 0, 0, 0.018]], 9), place(x * 0.5, 0.045, z, 0, turn, lean)))),
  ]);
}
// A stone as it lies in a field: lumpy, with a few worn faces, and never like the one beside it.
function fieldstone(size, seed) {
  const shape = new THREE.IcosahedronGeometry(size, 2), at = shape.getAttribute('position'), v = new THREE.Vector3(), any = (k) => { const s = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
  const faces = Array.from({ length: 6 }, (_, k) => [new THREE.Vector3(any(k) - 0.5, any(k + 9) - 0.5, any(k + 18) - 0.5).normalize(), size * (0.6 + 0.26 * any(k + 27))]);
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i);
    v.multiplyScalar(1 + 0.1 * Math.sin(v.x / size * 2.1 + seed) * Math.cos(v.z / size * 1.7 + seed * 2.3));
    for (const [out, far] of faces) { const over = v.dot(out) - far; if (over > 0) v.addScaledVector(out, -over * 0.85); }
    at.setXYZ(i, v.x, v.y, v.z);
  }
  return shape.scale(1.12 + 0.3 * any(40), 0.82 + 0.2 * any(41), 0.95).rotateY(any(42) * 6.3);
}
const GREYS = ['#8a8b86', '#7b7a74', '#97938a', '#6f7171', '#8d857a'];
export const ring = () => refine(merge(Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * Math.PI * 2 + 0.12 * Math.sin(i * 4.1); return [fieldstone(0.088 + Math.sin(a * 5) * 0.018, i + 1), GREYS[(i * 3) % 5], Math.cos(a) * 0.32, 0.035, 1.45 + Math.sin(a) * 0.32]; })), 0);
let parts = null;
export const things = () => (parts ??= [[timber(), woody()], [ring(), stony(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), 4, 0.12)]]);

// Quiet places with a view, the same ones in every walk through the same land. They are no
// part of the world, which stays as it is.
export function createRests() {
  const group = new THREE.Group();
  group.visible = false;
  let spots = [];

  // The way to the closest water, or downhill where there is none.
  function outlook(world, x, y) {
    let best = null;
    for (let dy = -SEES; dy <= SEES; dy++) for (let dx = -SEES; dx <= SEES; dx++) {
      const far = Math.hypot(dx, dy);
      if (far <= SEES && far >= 2 && !(far >= best?.far) && isWet(world, cellAt(world, x + dx, y + dy))) best = { dx, dy, far };
    }
    return best;
  }

  function build(world, trunks) {
    const found = [], half = world.size / 2, seed = world.seed ?? 0;
    const at = (x, y) => surfaceHeight(world, x, y);
    for (let y = 2; y < world.size - 2; y++) for (let x = 2; x < world.size - 2; x++) {
      if (!isWalkable(world, x, y) || isWet(world, cellAt(world, x, y))) continue;
      const cx = x + 0.5, cy = y + 0.5, h = at(cx, cy);
      const steep = Math.max(...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => Math.abs(at(cx + dx, cy + dy) - h)));
      if (steep > 0.28 || trunks.some((trunk) => Math.hypot(trunk.x - cx, trunk.y - cy) < 1.9)) continue;
      const view = outlook(world, x, y);
      const luck = Math.sin(x * 12.9898 + y * 78.233 + seed) * 43758.5453;
      found.push({ x: cx, y: cy, h, yaw: view ? Math.atan2(view.dx, -view.dy) : Math.atan2(at(cx - 1, cy) - at(cx + 1, cy), at(cx, cy + 1) - at(cx, cy - 1)), score: (view ? 3 - Math.abs(view.far - 3.5) * 0.5 : 0) + h * 0.3 - steep * 2 + (luck - Math.floor(luck)) });
    }
    found.sort((a, b) => b.score - a.score);
    spots = [];
    for (const spot of found) if (spots.length < MOST && spots.every((s) => Math.hypot(s.x - spot.x, s.y - spot.y) >= APART)) spots.push(spot);
    group.clear();
    for (const spot of spots) for (const [geometry, material] of things()) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(spot.x - half, spot.h, spot.y - half);
      mesh.rotation.y = Math.PI - spot.yaw;
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  return { group, build, get spots() { return spots; } };
}
