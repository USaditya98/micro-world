import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LESSONS } from '../js/data/tutorial.js';

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
// Made by scripts rather than written in the page.
const MADE = ['animals', 'walk-button', 'blueprint-button'];
const steps = LESSONS.flatMap(({ steps }) => steps);

test('every lesson is complete and has its own name', () => {
  assert.equal(new Set(LESSONS.map(({ id }) => id)).size, LESSONS.length);
  for (const { id, name, about, world, steps } of LESSONS) {
    assert.ok(name && about && steps.length > 3, id);
    assert.ok(['forest', 'levels'].includes(world), id);
  }
});

test('steps say something short, and point at things that exist', () => {
  for (const step of [...steps, ...steps.map(({ needs }) => needs).filter(Boolean)]) {
    assert.ok(step.text.length > 10 && step.text.length < 190, step.text);
    const id = step.target?.match(/^#([\w-]+)/)?.[1];
    if (id) assert.ok(MADE.includes(id) || page.includes(`id="${id}"`), id);
  }
});

test('nothing asks fingers for keys or a mouse', () => {
  for (const { text, touch } of steps) assert.doesNotMatch(touch ?? text, /\b(press|mouse|scroll|shift|esc|space)\b/i);
});
