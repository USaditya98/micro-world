import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../js/core/rng.js';
import { createTree } from '../js/simulation/trees.js';
import { LAYERS } from '../js/data/layers.js';
import { createTracks, healthName, surveyWorld } from '../js/simulation/survey.js';
import { forceWeather } from '../js/simulation/weather.js';
import { generateLevels, generateWorld } from '../js/world/generator.js';
import { inside, isWet } from '../js/world/grid.js';
import { run } from './helpers.js';

const look = (world, tracks = createTracks()) => surveyWorld(world, tracks);
const at = (world, i) => [i % world.size, Math.floor(i / world.size)];

test('every layer covers the land with values from 0 to 1, and changes nothing', () => {
  for (const world of [run(generateWorld(8), 60), generateLevels(1003)]) {
    const before = structuredClone(world);
    const survey = look(world);
    for (const { id } of LAYERS) {
      const values = survey.layer(id);
      let shown = 0;
      values.forEach((v, i) => {
        if (!inside(world, ...at(world, i))) return assert.ok(Number.isNaN(v), `${id} outside the land`);
        if (Number.isNaN(v)) return assert.ok(world.cells[i].type === 'water' || ['forest', 'growth'].includes(id), `${id} missing on land`);
        assert.ok(v >= 0 && v <= 1, `${id}: ${v}`);
        shown += 1;
        return undefined;
      });
      // Tree health leaves open land clear, and a small land may be mostly open.
      assert.ok(shown > (id === 'forest' ? 60 : 250), id);
    }
    assert.deepEqual(world, before);
  }
});

test('layers follow the real state of the world', () => {
  const world = generateWorld(8);
  const spot = world.cells.findIndex((c, i) => c.type === 'soil' && !c.tree && at(world, i).every((v) => v > 8 && v < 32));
  const read = (id, species) => look(world).layer(id, species)[spot];
  const change = (id, edit) => { const before = read(id); edit(); return read(id) - before; };
  world.cells[spot].grass = 0;
  assert.ok(change('grass', () => { world.cells[spot].grass = 1; }) > 0.9);
  assert.ok(change('soil', () => { world.cells[spot].nutrients = 0.05; }) < 0);
  const [x, y] = at(world, spot);
  const near = (r) => world.cells.filter((_, i) => { const [a, b] = at(world, i); return Math.abs(a - x) <= r && Math.abs(b - y) <= r; });
  assert.ok(change('trees', () => { for (const c of near(1)) if (c.type === 'soil') c.tree = createTree(createRng(1), 'oak', 0.3, 1); }) > 0.1);
  assert.ok(change('food', () => { for (const c of near(4)) c.grass = 0; }) < -0.2);
  world.organisms.forEach((o) => { Object.assign(o, { x: 1, y: 1 }); });
  assert.ok(change('animals', () => { for (const o of world.organisms) Object.assign(o, { x, y }); }) > 0.9);
  assert.equal(read('animals', 'rabbit'), 1);
});

test('lakes are the wettest places, and drought leaves more land short of water', () => {
  const world = generateWorld(8);
  const dryShare = () => { const v = look(world).layer('water'); return v.filter((n) => n < 0.4).length / v.length; };
  const water = look(world).layer('water');
  world.cells.forEach((c, i) => { if (isWet(world, c)) assert.equal(water[i], 1); else assert.ok(water[i] < 0.9); });
  const before = dryShare();
  forceWeather(world, 'drought');
  run(world, 24 * 8);
  assert.ok(dryShare() > before);
});

test('predator tracks build up where they hunt, and fade', () => {
  const world = generateWorld(8);
  const tracks = createTracks();
  world.organisms = world.organisms.filter((o) => o.speciesId === 'fox').slice(0, 1);
  const [fox] = world.organisms;
  tracks.follow(world);
  const start = fox.y * world.size + fox.x;
  const first = tracks.heatOf(world)[start];
  assert.ok(first > 0);
  world.organisms = [];
  for (let i = 0; i < 48; i++) { run(world, 1); tracks.follow(world); }
  assert.ok(Math.abs(tracks.heatOf(world)[start] / first - 0.25) < 0.01);
});

test('inspecting an area gives its own numbers', () => {
  const world = run(generateWorld(8), 50);
  const survey = look(world);
  const rabbit = world.organisms.find((o) => o.alive && o.speciesId === 'rabbit');
  const area = survey.inspect(rabbit.x, rabbit.y);
  assert.ok(area.counts.rabbit >= 1);
  assert.ok(area.cells.length > 0 && area.cells.length <= 25);
  assert.ok(Math.abs(area.degrees - world.weather.temperature) < 8);
  assert.ok(area.kinds > 0 && area.kinds <= area.possibleKinds);
  assert.ok(['Healthy', 'Stressed', 'Critical'].includes(healthName(area.values.health)));
  const edge = survey.inspect(0, 0);
  assert.ok(edge.cells.length <= 9);
});
