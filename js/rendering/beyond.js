import * as THREE from 'three';
import { graphics } from '../core/graphics.js';
import { biomeOf } from '../data/biomes.js';
import { cellAt, isWet } from '../world/grid.js';
import { BARK_NOISE } from './bark.js';
import { leafMaterial } from './leaf-cards.js';
import { wornStone } from './plants.js';
import { tuft } from './undergrowth.js';
import { swayInWind } from './wind.js';

// How far the country goes on past the land, in squares, before only hills are left.
const REACH = 44, HILLS = 40, TREES = 340, TUFTS = 2600;
// Along each square where water ends with the land.
const STONES = 5;
// Few trees grow in the country around these places.
const OPEN = { savanna: 0.25, tundra: 0.12, desert: 0.03, arabian_desert: 0.03, outback: 0.2 };

const roll = (i, k) => { const v = Math.sin(i * 91.7 + k * 47.3) * 43758.5; return v - Math.floor(v); };
const swell = (x, y) => Math.sin(x * 0.17 + y * 0.05) * 0.5 + Math.sin(y * 0.21 - x * 0.08) * 0.5;

// Ground that is not all one colour close by, like the land that it carries on from.
function grained(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOut;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOut = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vOut;${BARK_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 spot = vOut.xz + vOut.y * vec2(0.83, 0.55);
        float dot_ = max(length(dFdx(spot)), length(dFdy(spot)));
        float mid = barkNoise(mat2(0.8, 0.6, -0.6, 0.8) * spot * 7.0), fine = mix(0.5, barkNoise(mat2(0.454, 0.891, -0.891, 0.454) * spot * 31.0), 1.0 - smoothstep(0.25, 0.7, dot_ * 31.0));
        diffuseColor.rgb *= (0.74 + 0.24 * fine + 0.16 * mid) * (0.86 + 0.22 * barkNoise(spot * 0.6));`);
  };
  material.customProgramCacheKey = () => 'country';
  return material;
}

// What someone standing in the world sees past its edge: the ground goes on from the height it
// has there, with grass and trees, up to far hills. Everything takes the colours of the land.
export function createBeyond() {
  const group = new THREE.Group();
  group.visible = false;
  const material = (flatShading = true) => new THREE.MeshStandardMaterial({ flatShading, roughness: 1 });
  const many = (geometry, count) => {
    const mesh = new THREE.InstancedMesh(geometry, material(), count);
    mesh.frustumCulled = false;
    return mesh;
  };
  const country = new THREE.Mesh(new THREE.BufferGeometry(), grained(material(false)));
  country.material.vertexColors = true;
  const plain = new THREE.Mesh(new THREE.BufferGeometry(), material(false));
  const hills = many(new THREE.IcosahedronGeometry(1, 2), HILLS);
  const tufts = many(tuft(2, 0.21, 0.36), TUFTS * 3);
  tufts.material = swayInWind(leafMaterial(), 1.1, { low: true, cut: true });
  tufts.receiveShadow = true;
  country.receiveShadow = true;
  // The ground goes down into the lakes that end at the edge.
  const bank = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }));
  group.add(country, plain, hills, tufts, bank);
  let woods = null, stones = null;
  // Which square of the land each point of the country carries on from, and how far off that is.
  let sources = [], reaches = [];
  const shade = new THREE.Color();
  const dummy = new THREE.Object3D();

  // Next to the land the ground has the colour of the land there, and melts into its average.
  function paint({ mean: colour, tint }) {
    const colours = country.geometry.getAttribute('color');
    for (let k = 0; k < reaches.length; k++) {
      shade.copy(colour);
      if (sources[k] && reaches[k] < 9) tint(...sources[k], shade).lerp(colour, reaches[k] / 9);
      colours.setXYZ(k, shade.r, shade.g, shade.b);
    }
    colours.needsUpdate = true;
    plain.material.color.copy(colour);
    bank.material.color.set('#8a7452').lerp(colour, 0.35);
    hills.material.color.copy(colour).multiplyScalar(0.8);
    tufts.material.color.copy(colour).multiplyScalar(1.25);
    woods?.paint();
  }

  // centre and radius: the land, in squares. water: the height of its lakes. plant: grows trees.
  function build(world, { x: cx, y: cy, radius }, water, terrain, plant) {
    const half = world.size / 2, side = Math.ceil(radius + REACH) * 2, n = side + 1;
    const left = Math.floor(cx) - side / 2, top = Math.floor(cy) - side / 2;
    const isLand = (x, y) => Boolean(cellAt(world, x, y));
    const heights = new Float32Array(n * n), away = new Float32Array(n * n).fill(Infinity);
    const edge = [], from = new Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = left + i, y = top + j;
      if (!isLand(x, y) && !isLand(x - 1, y) && !isLand(x, y - 1) && !isLand(x - 1, y - 1)) continue;
      const k = j * n + i;
      away[k] = 0;
      from[k] = [[x, y], [x - 1, y], [x, y - 1], [x - 1, y - 1]].find((cell) => isLand(...cell));
      // Lakes at the edge end at a low bank.
      heights[k] = Math.max(world.heights[y * (world.size + 1) + x], water + 0.1);
      if (!isLand(x, y) || !isLand(x - 1, y) || !isLand(x, y - 1) || !isLand(x - 1, y - 1)) edge.push(k);
    }
    const base = Math.max(water + 0.1, edge.reduce((sum, k) => sum + heights[k], 0) / (edge.length || 1) * 0.6);
    // Spreads the heights of the edge outward, ring by ring.
    for (let ring = edge, far = 1; ring.length; far++) {
      const next = [];
      for (const k of ring) for (const step of [-1, 1, -n, n]) {
        const to = k + step, i = k % n;
        if (to < 0 || to >= n * n || (step === -1 && i === 0) || (step === 1 && i === n - 1) || away[to] <= far) continue;
        away[to] = far;
        heights[to] = heights[k];
        from[to] = from[k];
        next.push(to);
      }
      ring = next;
    }
    for (let k = 0; k < n * n; k++) if (away[k] > 0) {
      const t = Math.min(1, away[k] / 15), ease = t * t * (3 - 2 * t), end = Math.min(1, Math.max(0, (REACH - 6 - away[k]) / 12));
      heights[k] += (base + swell(k % n, Math.floor(k / n)) * 0.7 * end - heights[k]) * ease;
    }
    for (let pass = 0; pass < 10; pass++) for (let j = 1; j < side; j++) for (let i = 1; i < side; i++) {
      const k = j * n + i;
      if (away[k] > 0) heights[k] = (heights[k - 1] + heights[k + 1] + heights[k - n] + heights[k + n]) / 4;
    }

    const places = new Float32Array(n * n * 3), faces = [], walls = [];
    for (let k = 0; k < n * n; k++) places.set([left + (k % n) - half, heights[k], top + Math.floor(k / n) - half], k * 3);
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
      const k = j * n + i;
      if (isLand(left + i, top + j)) {
        for (const [dx, dy, p, q] of [[1, 0, k + 1, k + n + 1], [-1, 0, k, k + n], [0, 1, k + n, k + n + 1], [0, -1, k, k + 1]]) {
          if (isLand(left + i + dx, top + j + dy)) continue;
          const [a, b] = [p, q].map((v) => [places[v * 3], places[v * 3 + 1], places[v * 3 + 2]]), deep = water - 5;
          walls.push(...a, ...b, a[0], deep, a[2], ...b, b[0], deep, b[2], a[0], deep, a[2]);
        }
        continue;
      }
      faces.push(k, k + n, k + n + 1, k, k + n + 1, k + 1);
    }
    bank.geometry.dispose();
    bank.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(walls, 3));
    bank.geometry.computeVertexNormals();
    country.geometry.dispose();
    country.geometry = new THREE.BufferGeometry();
    country.geometry.setAttribute('position', new THREE.BufferAttribute(places, 3));
    country.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * n * 3), 3));
    country.geometry.setIndex(faces);
    sources = from;
    reaches = away;
    country.geometry.computeVertexNormals();
    // Open in the middle, or it would cover the low parts of the land.
    plain.geometry.dispose();
    plain.geometry = new THREE.RingGeometry(radius + REACH - 3, 340, 64).rotateX(-Math.PI / 2);
    plain.position.set(cx - half, base - 0.12, cy - half);

    const put = (mesh, i, x, y, z, turn, sx, sy, sz, lean = 0) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(lean, turn, lean * 0.6);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    };
    // Somewhere outside the land, at least that far from it.
    const spot = (i, least, most) => {
      const a = Math.floor(roll(i, 11) * side), b = Math.floor(roll(i, 12) * side), k = b * n + a;
      return away[k] >= least && away[k] <= most ? { x: places[k * 3] + roll(i, 13) - 0.5, y: heights[k], z: places[k * 3 + 2] + roll(i, 14) - 0.5, away: away[k] } : null;
    };
    const most = graphics.values.detail > 0 ? TUFTS * 3 : TUFTS;
    const wanted = Math.round(TREES * (OPEN[world.biome] ?? OPEN[biomeOf(world).id] ?? 1));
    const stand = [];
    let blades = 0;
    // Ponds and streams that end with the land do so at a bank of stones and tall grass, not in a line.
    const { boulder, stone } = wornStone(), shore = [];
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
      const x = left + i, y = top + j, cell = cellAt(world, x, y);
      if (!cell || !isWet(world, cell)) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!isLand(x + dx, y + dy)) shore.push({ x: x + 0.5 + dx * 0.5 - half, z: y + 0.5 + dy * 0.5 - half, dx, dy, k: (y - top + (dy > 0 ? 1 : 0)) * n + x - left + (dx > 0 ? 1 : 0) });
    }
    if (stones) { group.remove(stones); stones.dispose(); }
    stones = new THREE.InstancedMesh(boulder, stone, Math.max(1, shore.length * STONES));
    stones.count = 0;
    stones.castShadow = stones.receiveShadow = true;
    stones.frustumCulled = false;
    group.add(stones);
    shore.forEach(({ x, z, dx, dy, k }, s) => {
      // Along the edge, and a little to either side of it.
      const at = (i, out) => { const along = roll(s * 20 + i, 71) * 1.2 - 0.6; return [x + dx * out + dy * along, z + dy * out + dx * along]; };
      for (let i = 0; i < STONES; i++) {
        const big = 0.35 + roll(s * 20 + i, 72) ** 2 * 0.75, [px, pz] = at(i, (roll(s * 20 + i, 73) - 0.45) * 0.7);
        put(stones, stones.count++, px, heights[k] - big * 0.22, pz, roll(s * 20 + i, 74) * 6.28, big * (0.9 + roll(s * 20 + i, 75) * 0.5), big * 0.8, big, (roll(s * 20 + i, 76) - 0.5) * 0.3);
      }
      for (let i = 0; i < 8 && blades < most * 0.4; i++) {
        const [px, pz] = at(i + 10, 0.05 + roll(s * 20 + i, 77) * 0.8);
        put(tufts, blades++, px, heights[k] - 0.05, pz, roll(s * 20 + i, 78) * 6, 1.1, 0.9 + roll(s * 20 + i, 79) * 1.1, 1.1);
      }
    });
    for (let i = 0; i < 9000 && stand.length < wanted; i++) {
      const at = spot(i, 4, REACH - 3);
      if (!at) continue;
      stand.push({ x: at.x, h: at.y - 0.05, z: at.z, near: at.away < 18, roll: (k) => roll(i, k + 60) });
    }
    for (let i = 0; i < 24000 && blades < most - 2; i++) {
      const at = spot(i + 20000, 1, 13);
      if (!at) continue;
      for (let b = 0; b < 3; b++) put(tufts, blades++, at.x + (roll(i, 30 + b) - 0.5) * 1.1, at.y - 0.04, at.z + (roll(i, 40 + b) - 0.5) * 1.1, roll(i, 50 + b) * 6, 1, 0.6 + roll(i, 20 + b) * 0.6, 1);
    }
    if (woods) { group.remove(woods.group); woods.dispose(); }
    woods = plant(stand);
    group.add(woods.group);
    tufts.count = blades;
    for (let i = 0; i < HILLS; i++) {
      const angle = (i / HILLS) * Math.PI * 2 + roll(i, 1) * 0.12, far = radius + REACH + 22 + (i % 3) * 18;
      put(hills, i, cx - half + Math.cos(angle) * far, base - 1, cy - half + Math.sin(angle) * far, roll(i, 2) * 6, 22 + roll(i, 3) * 14, 5 + (i % 3) * 4 + roll(i, 4) * 4, 20 + roll(i, 5) * 10);
    }
    for (const mesh of [hills, tufts, stones]) mesh.instanceMatrix.needsUpdate = true;
    paint(terrain);
  }
  return { group, build, paint, lookFrom: (camera) => woods?.lookFrom(camera) };
}
