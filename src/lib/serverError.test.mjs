// What a person is shown when a backend call fails.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ConvexError } from 'convex/values';
import { errorText, serverMessage } from './serverError.ts';

test('a ConvexError shows what the backend said; anything else shows the friendly fallback', () => {
  assert.equal(serverMessage(new ConvexError('Title is empty'), 'fallback'), 'Title is empty');
  assert.equal(serverMessage(new Error('[CONVEX M(x:y)] Server Error'), 'Could not save'), 'Could not save');
  assert.equal(serverMessage(undefined, 'Could not save'), 'Could not save');
});

test('errorText also reads a plain Error from a dev deployment', () => {
  assert.equal(errorText(new Error('Uncaught Error: Name taken at handler')), 'Name taken');
  assert.equal(errorText(new ConvexError('Too many')), 'Too many');
  assert.equal(errorText(new Error('Server Error')), 'Something went wrong');
});
