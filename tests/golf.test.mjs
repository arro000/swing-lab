import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clubs, distanceToPin, holes, lieAt, playStroke, shotProfile, shots } from '../docs/golf.mjs';

const clean = { transition: 100, rhythm: 240, path: 0, contact: 0 };
const tee = { hole: holes[1], from: { x: 0, z: 0 }, club: clubs.driver, type: shots.normal, lie: 'fairway', aim: 0, wind: 0 };

test('club, shot type, lie and wind all affect flight', () => {
  const calm = playStroke(clean, tee);
  assert.ok(playStroke(clean, { ...tee, club: clubs.iron }).carry < calm.carry);
  assert.ok(playStroke(clean, { ...tee, lie: 'sand' }).carry < calm.carry);
  assert.ok(playStroke(clean, { ...tee, type: shots.punch }).at(0.5).y < calm.at(0.5).y);
  const windy = playStroke(clean, { ...tee, wind: 1 });
  assert.ok(windy.finish.x < 0 && windy.carry > calm.carry);
  assert.ok(playStroke(clean, { ...tee, aim: 12 }).finish.x > 0);
  assert.equal(lieAt(tee.hole, calm.finish), 'fairway');
});

test('putts roll, ignore wind, and capture the cup only at a manageable speed', () => {
  const setup = { ...tee, from: { x: 0, z: -tee.hole.length + 8 }, club: clubs.putter, type: shots.putt, lie: 'green' };
  const putt = playStroke({ ...clean, transition: 61 }, setup);
  assert.equal(putt.carry, 0);
  assert.equal(putt.holed, true);
  assert.equal(distanceToPin(tee.hole, putt.finish), 0);
  assert.deepEqual(playStroke({ ...clean, transition: 61 }, { ...setup, wind: 2 }).finish, putt.finish);
  assert.equal(playStroke(clean, setup).holed, false);
  assert.equal(lieAt(tee.hole, setup.from), 'green');
});

test('strike point bends the shot and trades height for rollout; neutral is unchanged', () => {
  const neutral = playStroke(clean, tee);
  const draw = playStroke(clean, { ...tee, strike: { x: -0.8, y: 0 } });
  const fade = playStroke(clean, { ...tee, strike: { x: 0.8, y: 0 } });
  const backspin = playStroke(clean, { ...tee, strike: { x: 0, y: 0.8 } });
  const topspin = playStroke(clean, { ...tee, strike: { x: 0, y: -0.8 } });
  assert.ok(draw.finish.x < neutral.finish.x && fade.finish.x > neutral.finish.x);
  assert.ok(backspin.at(0.5).y > neutral.at(0.5).y && topspin.at(0.5).y < neutral.at(0.5).y);
  assert.ok(backspin.total - backspin.carry < topspin.total - topspin.carry);
  const putting = { ...tee, club: clubs.putter, type: shots.putt };
  assert.deepEqual(playStroke(clean, { ...putting, strike: { x: 0.8, y: 0.8 } }).finish, playStroke(clean, putting).finish);
});

test('green slope bends a putt and is ignored off the green', () => {
  const setup = { ...tee, from: { x: 0, z: -tee.hole.length + 8 }, club: clubs.putter, type: shots.putt, lie: 'green' };
  const putt = playStroke({ ...clean, transition: 30 }, setup);
  assert.equal(putt.holed, false);
  assert.ok(putt.finish.x > 0.02, `slope bend: ${putt.finish.x}`);
  assert.equal(playStroke(clean, tee).finish.x, 0);
});


test('the aim range matches a clean swing for every club and supports partial chips', () => {
  for (const [club, type] of [[clubs.driver, shots.normal], [clubs.iron, shots.punch], [clubs.wedge, shots.chip]]) {
    const setup = { ...tee, club, type, lie: 'rough', wind: 2, aim: 30, strike: { x: 0.5, y: -0.6 } };
    const profile = shotProfile(setup);
    const partial = playStroke({ ...clean, transition: 10 }, setup);
    assert.ok(Math.abs(partial.total - (profile.carry + profile.roll) / 10) < 1e-8);
    assert.deepEqual(partial.at(1), partial.ground(0));
  }
});
