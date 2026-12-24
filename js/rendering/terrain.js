import * as THREE from 'three';
import { WATER_LEVEL } from '../config.js';
import { cellAt, index, inside, isDamp } from '../world/grid.js';

// The underside of the land.
export const BASE = -1.6;
const color = (hex) => new THREE.Color(hex);
const COLORS = {
  soil: color('#8d6847'),
  sand: color('#e3cd96'),
  rock: color('#8f9490'),
  water: color('#b79f6c'),
  grassLow: color('#a9b259'),
  grassHigh: color('#5f9a3f'),
  straw: color('#cdb364'),
  snow: color('#eef4f7'),
  topsoil: color('#70492f'),
  bedrock: color('#4e3629'),
};

// Shared by every rebuild, so editing the land never recompiles a shader.
const LAND = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 });
const WATER = new THREE.MeshStandardMaterial({
  color: '#3f9fb0', transparent: true, opacity: 0.78, roughness: 0.25, metalness: 0.05,
});

// How parched open grass looks, from 0 to 1.
export const dryness = ({ water }) => Math.min(1, Math.max(0, (0.5 - water) / 0.4));

// Height of the visible surface at any point, matching the triangles below.
export function surfaceHeight(world, px, py) {
  const n = world.size;
  const x = Math.min(n - 1, Math.max(0, Math.floor(px)));
  const y = Math.min(n - 1, Math.max(0, Math.floor(py)));
  const fx = px - x, fy = py - y;
  const h = (i, j) => world.heights[(y + j) * (n + 1) + x + i];
  return fy > fx
    ? h(0, 0) + fy * (h(0, 1) - h(0, 0)) + fx * (h(1, 1) - h(0, 1))
    : h(0, 0) + fx * (h(1, 0) - h(0, 0)) + fy * (h(1, 1) - h(1, 0));
}

function meshFrom(positions, colors, material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (colors) geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

export function createTerrain(world) {
  const n = world.size;
  const half = n / 2;
  const h = (x, y) => world.heights[y * (n + 1) + x];
  const group = new THREE.Group();

  const land = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (inside(world, x, y)) land.push({ x, y });

  const top = [], sea = [];
  for (const { x, y } of land) {
    const square = (out, height) => {
      const p = (i, j) => [x + i - half, height(x + i, y + j), y + j - half];
      out.push(...p(0, 0), ...p(0, 1), ...p(1, 1), ...p(0, 0), ...p(1, 1), ...p(1, 0));
    };
    square(top, h);
    square(sea, () => WATER_LEVEL);
  }
  const surface = meshFrom(top, new Array(top.length).fill(1), LAND);
  surface.receiveShadow = true;
  surface.castShadow = true;
  group.add(surface);

  // The cut sides that make the world look like a slab lifted out of the ground.
  const sides = [], sideColors = [], waterSides = [];
  const wall = (out, a, b, a0, a1, b0, b1) => {
    out.push(a[0], a0, a[1], b[0], b0, b[1], b[0], b1, b[1], a[0], a0, a[1], b[0], b1, b[1], a[0], a1, a[1]);
  };
  const paint = (c) => { for (let i = 0; i < 6; i++) sideColors.push(c.r, c.g, c.b); };
  const edge = (x0, y0, x1, y1) => {
    const a = [x0 - half, y0 - half], b = [x1 - half, y1 - half];
    const ha = h(x0, y0), hb = h(x1, y1);
    wall(sides, a, b, ha - 0.45, ha, hb - 0.45, hb);
    paint(COLORS.topsoil);
    wall(sides, a, b, BASE, ha - 0.45, BASE, hb - 0.45);
    paint(COLORS.bedrock);
    if (ha < WATER_LEVEL || hb < WATER_LEVEL) {
      wall(waterSides, a, b, ha, Math.max(ha, WATER_LEVEL), hb, Math.max(hb, WATER_LEVEL));
    }
  };
  for (const { x, y } of land) {
    if (!cellAt(world, x, y + 1)) edge(x, y + 1, x + 1, y + 1);
    if (!cellAt(world, x, y - 1)) edge(x + 1, y, x, y);
    if (!cellAt(world, x + 1, y)) edge(x + 1, y + 1, x + 1, y);
    if (!cellAt(world, x - 1, y)) edge(x, y, x, y + 1);
  }
  group.add(meshFrom(sides, sideColors, LAND));

  const water = meshFrom(sea, null, WATER);
  water.receiveShadow = true;
  group.add(water);
  if (waterSides.length) group.add(meshFrom(waterSides, null, WATER));

  const attribute = surface.geometry.getAttribute('color');
  const c = new THREE.Color();
  const update = () => {
    const dry = dryness(world.weather);
    const snow = world.weather.snow * 0.85;
    land.forEach(({ x, y }, k) => {
      const i = index(world, x, y);
      const cell = world.cells[i];
      c.copy(COLORS[cell.type]);
      if (cell.grassMax > 0) {
        c.lerp(COLORS.grassLow, Math.min(1, cell.grass * 3));
        c.lerp(COLORS.grassHigh, cell.grass);
        if (dry > 0 && !isDamp(world, i)) c.lerp(COLORS.straw, dry * 0.75);
      }
      if (cell.type !== 'water') c.lerp(COLORS.snow, snow);
      // Slight per-tile variation keeps large areas from looking flat.
      const shade = 0.95 + ((x * 7 + y * 13 + x * y) % 11) * 0.009;
      for (let v = 0; v < 6; v++) attribute.setXYZ(k * 6 + v, c.r * shade, c.g * shade, c.b * shade);
    });
    attribute.needsUpdate = true;
  };
  update();
  return { group, update, surfaces: [surface, water] };
}
