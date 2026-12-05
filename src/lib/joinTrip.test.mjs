import { test } from 'node:test';
import assert from 'node:assert/strict';
import { joinTrip } from './joinTrip.ts';

const core = { slug: 'x', days: [] };
const items = [{ id: 'a' }];

test('the two halves make one trip', () => {
  assert.deepEqual(joinTrip(core, items), { slug: 'x', days: [], actionItems: items });
});

test('loading until both halves have answered', () => {
  assert.equal(joinTrip(undefined, items), undefined);
  assert.equal(joinTrip(core, undefined), undefined);
});

test('no trip, or no access, is null', () => {
  assert.equal(joinTrip(null, null), null);
  assert.equal(joinTrip(core, null), null);
});
