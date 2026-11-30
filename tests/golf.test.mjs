import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ballLift, clubs, distanceToPin, holes, lieAt, planShot, playStroke, recommendShot, shotProfile, shots } from '../docs/golf.mjs';

import { heightAt, layoutFor, slopeAt, surfaceHeight } from '../docs/terrain.mjs';

const clean = { transition: 100, rhythm: 240, path: 0, contact: 0 };
const flat = { land: () => 0, fairway: () => [0, 34], bunkers: [], water: [] };
const tee = { hole: { ...holes[1], layout: flat }, from: { x: 0, z: 0 }, club: clubs.driver, type: shots.normal, lie: 'fairway', aim: 0, wind: 0 };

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

test('the same green grade that shapes the ground bends the putt', () => {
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
    assert.ok(Math.abs(partial.carry - profile.carry / 10) < 1e-8);
    assert.ok(partial.total < playStroke({ ...clean, transition: 60 }, setup).total);
    assert.deepEqual(partial.at(1), partial.ground(0));
  }
});


test('each hole has usable ground, hazards, and a non-flat putting surface', () => {
  for (const hole of holes) {
    const { bunkers, water } = layoutFor(hole);
    assert.equal(lieAt(hole, { x: 0, z: 0 }), 'fairway');
    assert.equal(lieAt(hole, { x: 0, z: 8 - hole.length }), 'green');
    for (const trap of bunkers) assert.equal(lieAt(hole, trap), 'sand');
    assert.ok(water.length > 0);
    for (const hazard of water) {
      assert.equal(lieAt(hole, hazard), 'water');
      assert.ok(heightAt(hole, hazard.x, hazard.z) < hazard.level);
      assert.equal(surfaceHeight(hole, hazard.x, hazard.z), hazard.level);
    }
    const grade = slopeAt(hole, 0, 8 - hole.length);
    assert.ok(Math.hypot(grade.x, grade.z) > .006);
    const shot = playStroke(clean, { ...tee, hole });
    for (let i = 0; i <= 30; i++) {
      const air = shot.at(i / 30), ground = shot.ground(i / 30);
      assert.ok(air.y + .04 >= surfaceHeight(hole, air.x, air.z) + ballLift(false));
      assert.equal(ground.y, surfaceHeight(hole, ground.x, ground.z) + ballLift(false));
    }
  }
});

test('the designed routes give a clean swing a safe target on all three holes', () => {
  const [pines, dunes, desert] = holes;
  const teeShot = (hole, club, aim, transition) => playStroke({ ...clean, transition }, { ...tee, hole, club, aim, wind: 1 });
  assert.equal(lieAt(pines, teeShot(pines, clubs.iron, 0, 95).finish), 'green');
  const linksDrive = teeShot(dunes, clubs.driver, 12, 100);
  assert.equal(lieAt(dunes, linksDrive.finish), 'fairway');
  const approach = playStroke({ ...clean, transition: 76 }, { ...tee, hole: dunes, from: linksDrive.finish, club: clubs.wedge, aim: 4, wind: 1 });
  assert.equal(lieAt(dunes, approach.finish), 'green');
  assert.equal(lieAt(desert, teeShot(desert, clubs.driver, 0, 100).finish), 'fairway');
});

test('a hill intercepts a punch shot and water stops rollout', () => {
  const low = { ...tee, type: shots.punch };
  const hill = { ...low.hole, layout: { ...flat, land: (_x, z) => 24 * Math.exp(-((z + 27) ** 2) / 80) } };
  assert.ok(playStroke(clean, { ...low, hole: hill }).carry < 36);
  const pond = { x: 0, z: -248, rx: 19, rz: 10, level: -1, depth: 3 };
  const wet = playStroke(clean, { ...tee, hole: { ...tee.hole, layout: { ...flat, water: [pond] } } });
  assert.equal(wet.water, true);
  assert.deepEqual(wet.finish, wet.ground(1));
  assert.equal(wet.finish.y, pond.level + ballLift(false));
});


test('round presets pick a reachable club for the lie and a safe direction for the dogleg', () => {
  const pines = { ...tee, hole: holes[0], wind: 1 };
  assert.deepEqual(recommendShot(pines), { club: 'iron', type: 'normal', aim: 0 });
  const dunes = { ...pines, hole: holes[1] };
  const drive = recommendShot(dunes);
  assert.equal(drive.club, 'driver');
  assert.ok(drive.aim > 0);
  const plan = planShot({ ...dunes, aim: drive.aim, club: clubs[drive.club], type: shots[drive.type] });
  assert.equal(lieAt(dunes.hole, plan.shot.finish), 'fairway');
  assert.equal(recommendShot({ ...pines, lie: 'sand', from: layoutFor(pines.hole).bunkers[0] }).club, 'wedge');
  assert.deepEqual(recommendShot({ ...pines, lie: 'green' }), { club: 'putter', type: 'putt', aim: 0 });
});

test('the preview is exactly a clean stroke at selected power, including rollout', () => {
  const setup = { ...tee, hole: holes[0], club: clubs.iron, wind: 1 };
  const preset = planShot(setup);
  assert.ok(preset.power >= 85 && preset.power < 100);
  for (const { power, shot } of [preset, planShot(setup, 50)]) {
    const actual = playStroke({ ...clean, transition: power }, setup, () => assert.fail('clean stroke is deterministic'));
    assert.deepEqual(actual.at(.5), shot.at(.5));
    assert.deepEqual(actual.ground(.75), shot.ground(.75));
    assert.deepEqual(actual.finish, shot.finish);
  }
  const from = { x: 0, z: 8 - setup.hole.length };
  const putt = planShot({ ...setup, from, lie: 'green', club: clubs.putter, type: shots.putt });
  assert.ok(putt.power > 30 && putt.power < 95);
  assert.ok(distanceToPin(setup.hole, putt.shot.finish) < 1);
});

test('a large off-arc swing disperses to the same side and loses distance', () => {
  const cleanShot = playStroke(clean, tee);
  const run = (contact, seed) => playStroke({ ...clean, contact }, tee, () => seed);
  const right = run(34, .1), furtherRight = run(34, .95);
  assert.ok(right.mishit && right.lateral > cleanShot.lateral + 65);
  assert.ok(furtherRight.carry < right.carry && furtherRight.finish.x !== right.finish.x);
  assert.ok(run(-34, .4).lateral < -65);
  assert.equal(run(10, 0).mishit, false);
  assert.equal(playStroke({ ...clean, contact: 10 }, { ...tee, lie: 'sand' }, () => .5).mishit, true);
});


test('the expanded bag changes reach and lets the round pick an intermediate iron', () => {
  assert.equal(Object.keys(clubs).length, 15);
  const woods = [clubs.driver, clubs.wood3, clubs.wood5, clubs.hybrid4];
  const carries = woods.map(club => playStroke(clean, { ...tee, club }).carry);
  assert.ok(carries.every((carry, i) => !i || carry < carries[i - 1]));
  const hole = { ...tee.hole, length: 165 };
  assert.equal(recommendShot({ ...tee, hole }).club, 'iron6');
});
