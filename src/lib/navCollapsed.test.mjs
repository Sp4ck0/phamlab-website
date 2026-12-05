// The desktop menu stays collapsed across reloads, and a browser that blocks storage
// just keeps it open.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { fakeStorage } from '../test/storage.mjs';
import { loadNavCollapsed, saveNavCollapsed } from './navCollapsed.ts';

let storage;
function install(options) {
  storage = fakeStorage(options);
  globalThis.window = { dispatchEvent() {} };
  globalThis.Event = class {};
}
afterEach(() => {
  storage.restore();
  delete globalThis.window;
});

test('open by default, collapsed once saved, open again once cleared', () => {
  install();
  assert.equal(loadNavCollapsed(), false);
  saveNavCollapsed(true);
  assert.equal(loadNavCollapsed(), true);
  saveNavCollapsed(false);
  assert.equal(loadNavCollapsed(), false);
});

test('blocked storage leaves the menu open and does not throw', () => {
  install({ blocked: true });
  assert.equal(loadNavCollapsed(), false);
  assert.doesNotThrow(() => saveNavCollapsed(true));
});
