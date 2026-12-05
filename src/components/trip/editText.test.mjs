// What the trip editor says when a save or delete fails.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ConvexError } from 'convex/values';
import { errorText } from './editText.ts';
import { OFFLINE_MESSAGE } from '../../lib/offline.ts';

test('a message written for a person is shown', () => {
  assert.equal(errorText(new ConvexError('Set a start time before an end time.'), 'save'), 'Set a start time before an end time.');
});

test('technical error text is never shown', () => {
  const hidden = new Error('[CONVEX M(entries:addActivity)] [Request ID: x] Server Error\n  Called by client');
  assert.equal(errorText(hidden, 'save'), "Couldn't save — try again.");
  assert.equal(errorText(new TypeError('Failed to fetch'), 'delete'), "Couldn't delete — try again.");
  assert.equal(errorText(undefined, 'save'), "Couldn't save — try again.");
});

test('an edit refused while offline says so', () => {
  assert.equal(errorText(new ConvexError(''), 'save'), OFFLINE_MESSAGE);
});
