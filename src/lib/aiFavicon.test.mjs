import assert from 'node:assert/strict';
import { test } from 'node:test';
import { showDot } from './aiFavicon.ts';

test('the tab icon dot blinks, starting on, so it shows as soon as an AI starts working', () => {
  assert.deepEqual([0, 1, 2, 3].map((t) => showDot(t, false)), [true, false, true, false]);
});

test('with reduced motion the dot stays on', () => {
  assert.deepEqual([0, 1, 2, 3].map((t) => showDot(t, true)), [true, true, true, true]);
});
