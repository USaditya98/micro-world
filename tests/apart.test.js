import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reach, ROOM, stepApart } from '../js/core/apart.js';

// Animals that want to stand at home, and are pushed aside from there.
const animal = (x, y, heading, long = 0.9, wide = 0.3) => ({ home: { x, y }, x, y, heading, phase: x * 7 + y * 3 + heading, half: { long, wide }, aside: null });
function live(bodies, seconds, fits) {
  for (let t = 0; t < seconds; t += 1 / 30) {
    stepApart(bodies, 1 / 30, fits);
    // As they are drawn: a little behind where they want to be.
    for (const body of bodies) for (const key of ['x', 'y']) body[key] += (body.home[key] + (body.aside?.[key] ?? 0) - body[key]) * (1 - Math.exp(-7 / 30));
  }
}
const overlap = (a, b) => { const far = Math.hypot(a.x - b.x, a.y - b.y), dx = (a.x - b.x) / far, dy = (a.y - b.y) / far; return reach(a, dx, dy) + reach(b, dx, dy) - far; };

test('animals led to one square step apart and then stand still', () => {
  for (const heading of [0, 0.6, 1.57]) {
    const deer = animal(5.1, 5, 0), wolf = animal(4.9, 5.1, heading, 0.6, 0.22), before = overlap(deer, wolf);
    live([deer, wolf], 6);
    assert.ok(overlap(deer, wolf) < before * 0.35, `${before.toFixed(2)} to ${overlap(deer, wolf).toFixed(2)}`);
    const were = [deer, wolf].map(({ x, y }) => ({ x, y }));
    live([deer, wolf], 3);
    [deer, wolf].forEach(({ x, y }, i) => assert.ok(Math.hypot(x - were[i].x, y - were[i].y) < 0.03));
  }
});

test('those with room stay where they are, and the others come back', () => {
  const near = animal(5, 5, 0), far = animal(7.6, 5, 0), guest = animal(5.1, 5, 0);
  live([near, far, guest], 3);
  assert.equal(far.aside, null);
  assert.ok(near.aside);
  live([near, far], 14);
  assert.ok(Math.hypot(near.x - 5, near.y - 5) < 0.05);
});

test('nobody is pushed too far, or to where they cannot stand', () => {
  const crowd = Array.from({ length: 9 }, (_, i) => animal(5 + (i % 3) * 0.05, 5 + Math.floor(i / 3) * 0.05, i));
  live(crowd, 5);
  for (const { aside } of crowd) assert.ok(!aside || Math.hypot(aside.x, aside.y) <= ROOM.most + 1e-9);
  const shore = [animal(5, 5, 0), animal(5.1, 5, 0)];
  live(shore, 5, (body, aside) => body.home.x + aside.x < 5.2);
  for (const body of shore) assert.ok(body.home.x + (body.aside?.x ?? 0) < 5.25);
});
