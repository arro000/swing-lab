import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dragTarget, stickTarget } from '../docs/aim.mjs';

const start = { angle: 0, power: 52 };

test('a tap does not change aim and two touch axes change direction and distance independently', () => {
  assert.deepEqual(dragTarget(start, 4, -5, 390, 450), start);
  const right = dragTarget(start, 100, 0, 390, 450);
  assert.ok(right.angle > 0);
  assert.equal(right.power, 52);
  assert.ok(dragTarget(start, 0, -130, 390, 450).power > start.power);
  assert.ok(dragTarget(start, 0, 130, 390, 450).power < start.power);
  assert.deepEqual(dragTarget(start, -1000, -1000, 390, 450), { angle: -35, power: 100 });
});

test('left stick has the same axes and respects the club power ceiling', () => {
  const result = stickTarget(start, { x: -0.5, y: 1 }, 0.3);
  assert.ok(result.angle < 0 && result.power < start.power);
  assert.equal(stickTarget(start, { x: 0, y: -1 }, 1).power, 100);
});
