import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clampStick, simulateShot, surfaces, trackSwing } from '../docs/swing.mjs';

const at = depth => ({ x: 0, y: -depth });

test('a vertical swing charges, releases, and scores zero angular error', () => {
  const swing = trackSwing();
  swing.sample(at(-0.84), 100);
  assert.deepEqual(swing.meter(), { pull: 0.84, releasing: false });
  swing.sample(at(0), 235);
  assert.deepEqual(swing.meter(), { pull: 0.84, releasing: true });
  assert.deepEqual(swing.sample(at(1), 396), {
    path: 0, transition: 84, rhythm: 270, contact: 0, impact: at(0.84),
  });
  assert.equal(swing.sample(at(1), 500), undefined);
});

test('ignores forward-only motion and shallow backswing', () => {
  const swing = trackSwing();
  assert.equal(swing.sample(at(1), 100), undefined);
  swing.sample(at(-0.4), 200);
  assert.equal(swing.meter().releasing, false);
  assert.equal(swing.sample(at(1), 300), undefined);
});

test('reports signed deviations and clamps input to analog range', () => {
  assert.deepEqual(clampStick(3, 4), { x: 0.6, y: 0.8 });
  const swing = trackSwing();
  swing.sample({ x: -0.3, y: 0.9 }, 100);
  const { path, contact } = swing.sample({ x: 0.3, y: -0.9 }, 400);
  assert.equal(path, -18);
  assert.equal(contact, 18);
});

test('surface affects carry and roll; a clean swing stays on the target line', () => {
  const clean = { path: 0, transition: 84, rhythm: 270, contact: 0 };
  const fairway = simulateShot(clean);
  const rough = simulateShot(clean, surfaces.rough);
  const bunker = simulateShot(clean, surfaces.sand);
  assert.deepEqual(fairway.at(1), { x: 0, y: 0.38, z: -145 });
  assert.equal(fairway.at(0.5).x, 0);
  assert.ok(fairway.carry > rough.carry && rough.carry > bunker.carry);
  assert.ok(fairway.roll > rough.roll && rough.roll > bunker.roll);
  const miss = simulateShot({ path: -3, transition: 75, rhythm: 390, contact: 8 });
  assert.ok(miss.carry < 145 && miss.lateral > 0);
  assert.equal(miss.at(1).x, miss.lateral);
});
