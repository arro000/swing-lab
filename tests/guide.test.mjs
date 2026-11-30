import assert from 'node:assert/strict';
import { test } from 'node:test';
import { catalog, clubGroups, goalsFor, lies, recommendations, shapingModel, shotsFor } from '../docs/guide-data.mjs';

test('the 26-shot reference retains clubs and lies, including specialized shots', () => {
  assert.equal(catalog.length, 26);
  assert.equal(new Set(catalog.map(shot => shot.id)).size, 26);
  assert.ok(catalog.every(shot => shot.clubs.length && shot.clubs.every(id => clubGroups[id]) && shot.lies.every(id => lies[id])));
  assert.deepEqual(shotsFor('putter', 'green').map(shot => shot.id), ['putt', 'tap', 'lag']);
  assert.deepEqual(shotsFor('long', 'fbunker').map(shot => shot.id), ['powerPick']);
  assert.deepEqual(shotsFor('driver', 'green'), []);
});

test('recommendations match the lie and adapt available goals for the green', () => {
  for (const lie of Object.keys(lies)) for (const [goal] of goalsFor(lie)) {
    const picks = recommendations(lie, goal);
    assert.ok(picks.length <= 3);
    assert.ok(picks.every(shot => shot.lies.includes(lie)));
  }
  assert.equal(recommendations('green', 'far')[0].id, 'lag');
  assert.equal(recommendations('heavy', 'safe')[0].id, 'recovery');
  assert.equal(recommendations('bunker', 'clear')[0].id, 'splash');
});

test('ball shaping diagrams respond to loft, spin and handedness-relative direction', () => {
  const baseline = shapingModel(0, 0, 0);
  assert.ok(shapingModel(0, 1, 0).height > baseline.height);
  assert.ok(shapingModel(0, 0, 1).roll < baseline.roll);
  assert.ok(shapingModel(0, 0, -1).roll > baseline.roll);
  assert.equal(shapingModel(-1, 0, 0).curve, 1);
});
