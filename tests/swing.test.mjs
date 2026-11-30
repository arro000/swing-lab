import assert from 'node:assert/strict';
import { test } from 'node:test';
import { axis, clampStick, trackSwing } from '../docs/swing.mjs';

const at = depth => ({ x: axis.x * depth, y: axis.y * depth });

test('measures an angled swing at the first crossing of the contact threshold', () => {
  const swing = trackSwing();
  swing.sample(at(-0.84), 100);
  assert.equal(swing.phase(), 'SWEEP FORWARD');
  swing.sample(at(0), 235);
  assert.deepEqual(swing.sample(at(1), 396), { path: 0, transition: 84, rhythm: 270, contact: 0 });
  assert.equal(swing.sample(at(1), 500), undefined);
});

test('ignores forward-only motion and shallow backswing', () => {
  const swing = trackSwing();
  assert.equal(swing.sample(at(1), 100), undefined);
  swing.sample(at(-0.4), 200);
  assert.equal(swing.phase(), 'PULL BACK');
  assert.equal(swing.sample(at(1), 300), undefined);
});

test('reports signed deviations and clamps input to analog range', () => {
  assert.deepEqual(clampStick(3, 4), { x: 0.6, y: 0.8 });
  const swing = trackSwing();
  swing.sample({ x: 0, y: 1 }, 100);
  swing.sample(at(0), 200);
  assert.deepEqual(swing.sample({ x: 0, y: -1 }, 400), {
    path: 28, transition: 88, rhythm: 291, contact: -28,
  });
});
