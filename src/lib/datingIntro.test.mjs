import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_GOALS, defaultPrefs, parsePrefs, toggleGoal, toggleUnsure } from './datingIntro.ts';

test('no more than three goals, and one can be taken back', () => {
  let prefs = defaultPrefs();
  for (const goal of ['confidence', 'listening', 'flirting', 'flow']) prefs = toggleGoal(prefs, goal);
  assert.equal(prefs.goals.length, MAX_GOALS);
  assert.ok(!prefs.goals.includes('flow'));
  assert.deepEqual(toggleGoal(prefs, 'listening').goals, ['confidence', 'flirting']);
});

test('"Not sure yet" and goals replace each other', () => {
  const unsure = toggleUnsure(toggleGoal(defaultPrefs(), 'flow'));
  assert.deepEqual([unsure.unsure, unsure.goals], [true, []]);
  assert.equal(toggleGoal(unsure, 'flow').unsure, false);
});

test('stored picks come back, and anything else is the default', () => {
  const prefs = { goals: ['flow'], unsure: false, pace: 'gentle' };
  assert.deepEqual(parsePrefs(JSON.stringify(prefs)), prefs);
  assert.deepEqual(parsePrefs(null), defaultPrefs());
  assert.deepEqual(parsePrefs('not json'), defaultPrefs());
  assert.deepEqual(parsePrefs('{"goals":["nope"],"pace":"fast"}'), defaultPrefs());
});
