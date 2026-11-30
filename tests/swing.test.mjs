import assert from 'node:assert/strict';
import { test } from 'node:test';
import { controllerActions, rightStick } from '../docs/controller.mjs';
import { clampStick, gradeSwing, simulateShot, surfaces, swingMiss, trackSwing } from '../docs/swing.mjs';

test('a stationary backswing charges to 100%; the release locks power and measures rhythm', () => {
  const swing = trackSwing();
  swing.sample({ x: 0, y: 0.84 }, 100);
  assert.equal(swing.meter(460).power, 50);
  assert.equal(swing.meter(820).power, 100);
  swing.sample({ x: 0, y: 0 }, 860);
  assert.equal(swing.meter(1000).releasing, true);
  assert.equal(swing.meter(1000).power, 100);
  const result = swing.sample({ x: 0, y: -0.84 }, 1060);
  assert.deepEqual(result, { path: 0, contact: 0, rhythm: 240, transition: 100, impact: { x: 0, y: -0.84 } });
  assert.ok(Object.values(gradeSwing(result)).every(grade => grade.label === 'Perfect' && grade.quality === 'perfect'));
  assert.equal(swing.sample({ x: 0, y: -1 }, 1200), undefined);
});

test('ignores forward-only motion and shallow backswing', () => {
  const swing = trackSwing();
  swing.sample({ x: 0, y: -1 }, 100);
  swing.sample({ x: 0, y: 0.30 }, 200);
  assert.equal(swing.sample({ x: 0, y: -1 }, 400), undefined);
});

test('distinguishes early and late transition from fast and slow rhythm', () => {
  assert.deepEqual(gradeSwing({ path: -4, contact: 8, transition: 80, rhythm: 180 }),
    { path: { label: 'Left', quality: 'good' }, contact: { label: 'Right', quality: 'warning' },
      transition: { label: 'Early', quality: 'bad' }, rhythm: { label: 'Fast', quality: 'neutral' } });
  assert.deepEqual(gradeSwing({ path: 0, contact: 0, transition: 111, rhythm: 300 }),
    { path: { label: 'Perfect', quality: 'perfect' }, contact: { label: 'Perfect', quality: 'perfect' },
      transition: { label: 'Late', quality: 'warning' }, rhythm: { label: 'Slow', quality: 'neutral' } });
});

test('reads the right stick only, ignoring drift and preserving maximum travel', () => {
  assert.deepEqual(rightStick({ axes: [1, -1, 0.04, 0.05] }), { x: 0, y: 0 });
  assert.deepEqual(rightStick({ axes: [0, 0, 0, -1] }), { x: 0, y: -1 });
  assert.deepEqual(clampStick(3, 4), { x: 0.6, y: 0.8 });
});

test('surface affects carry and roll; a clean swing stays on the target line', () => {
  const clean = { path: 0, transition: 100, rhythm: 240, contact: 0 };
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

test('D-pad and advance act once per press with standard controller mapping', () => {
  const buttons = Array.from({ length: 16 }, (_, index) => ({ pressed: [0, 12, 15].includes(index) }));
  assert.deepEqual(controllerActions(buttons, []), { club: -1, shot: 1, advance: true, shape: 0 });
  assert.deepEqual(controllerActions(buttons, buttons.map(button => button.pressed)), { club: 0, shot: 0, advance: false, shape: 0 });
});


test('a diagonal downswing can miss the acceptance arc and still produce contact', () => {
  const swing = trackSwing();
  swing.sample({ x: 0, y: .9 }, 100);
  swing.sample({ x: 0, y: .4 }, 820);
  swing.sample({ x: .25, y: 0 }, 920);
  const result = swing.sample({ x: .8, y: -.6 }, 1020);
  assert.ok(result.contact > 35);
  assert.ok(Math.abs(Math.hypot(result.impact.x, result.impact.y) - .84) < .00001);
});


test('the wider fairway arc accepts 15 degrees but a bunker still penalizes it', () => {
  const swing = { contact: 15, path: 0 };
  assert.equal(swingMiss(swing, 'fairway', () => .5).mishit, false);
  assert.equal(swingMiss(swing, 'sand', () => .5).mishit, true);
});


test('result colors use error magnitude, current lie, and selected target power', () => {
  const swing = { path: 7, contact: -11, transition: 72, rhythm: 290 };
  const fairway = gradeSwing(swing, 68, 'fairway');
  assert.equal(fairway.path.quality, 'neutral');
  assert.equal(fairway.contact.quality, 'warning');
  assert.equal(fairway.transition.quality, 'perfect');
  assert.equal(fairway.rhythm.quality, 'good');
  assert.equal(gradeSwing(swing, 68, 'sand').contact.quality, 'bad');
});
