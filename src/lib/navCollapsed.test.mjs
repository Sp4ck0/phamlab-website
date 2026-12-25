// The desktop menu's start state: a saved choice wins at any width; with none, a mid-size
// window starts it as the slim strip, and it follows the window as that changes.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { fakeStorage } from '../test/storage.mjs';
import { loadNavCollapsed, saveNavCollapsed, subscribeNavCollapsed } from './navCollapsed.ts';

let storage;
let midSize;
function install(width, options) {
  storage = fakeStorage(options);
  midSize = Object.assign(new EventTarget(), { matches: width <= 1100 });
  globalThis.window = Object.assign(new EventTarget(), { matchMedia: () => midSize });
}
function resize(width) {
  midSize.matches = width <= 1100;
  midSize.dispatchEvent(new Event('change'));
}
afterEach(() => {
  storage.restore();
  delete globalThis.window;
});

test('with no choice saved the width decides, and a resize is followed', () => {
  install(1280);
  assert.equal(loadNavCollapsed(), false);
  const seen = [];
  const unsubscribe = subscribeNavCollapsed(() => seen.push(loadNavCollapsed()));
  resize(951);
  resize(1280);
  unsubscribe();
  resize(951);
  assert.deepEqual(seen, [true, false]);
});

test('a saved choice wins at every width, the full menu as much as the strip', () => {
  install(951);
  saveNavCollapsed(false);
  assert.equal(loadNavCollapsed(), false);
  saveNavCollapsed(true);
  resize(1440);
  assert.equal(loadNavCollapsed(), true);
});

test('blocked storage leaves it to the width and does not throw', () => {
  install(1280, { blocked: true });
  assert.doesNotThrow(() => saveNavCollapsed(true));
  assert.equal(loadNavCollapsed(), false);
});
