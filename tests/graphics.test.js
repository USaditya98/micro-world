import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CHOICES, FRAMES, graphics, QUALITIES, readGraphics } from '../js/core/graphics.js';

test('graphics start on Auto, and anything broken in the browser falls back to it', () => {
  for (const text of [null, '', '{', '7', '{"quality":"toString"}', '{"quality":"ultra","values":{"shadows":0}}']) {
    assert.deepEqual(readGraphics(text), { quality: 'auto', values: QUALITIES.auto }, String(text));
  }
  const own = readGraphics('{"quality":"custom","values":{"shadows":0,"detail":9,"frames":1}}');
  assert.deepEqual([own.values.shadows, own.values.detail, own.values.frames], [0, 2, 1]);
});

test('a quality sets every part, and a part by itself makes a mix of your own', () => {
  graphics.choose('low');
  assert.ok(Object.keys(CHOICES).filter((part) => part !== 'frames').every((part) => graphics.values[part] === 0));
  // A limit on frames stays, whatever the quality.
  graphics.set('frames', 0);
  assert.equal(graphics.quality, 'low');
  graphics.choose('high');
  assert.equal(FRAMES[graphics.values.frames], 30);
  graphics.set('shadows', 1);
  assert.deepEqual([graphics.quality, graphics.values.shadows, graphics.values.detail], ['custom', 1, 2]);
});

test('the new files work offline', () => {
  const worker = readFileSync(new URL('../service-worker.js', import.meta.url), 'utf8');
  for (const file of ['js/core/graphics.js', 'js/ui/graphics-settings.js', 'js/rendering/bodies.js', 'js/rendering/skin.js', 'js/rendering/coats.js', 'js/rendering/legs.js', 'js/rendering/small-bodies.js']) assert.ok(worker.includes(`'${file}'`), file);
});
