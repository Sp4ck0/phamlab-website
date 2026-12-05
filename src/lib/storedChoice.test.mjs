// Choices remembered per browser: only the non-default one is stored, and a browser that blocks
// storage just keeps the default.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { fakeStorage } from '../test/storage.mjs';
import { readStored, storedSwitch, subscribeStored, writeStored } from './storedChoice.ts';

let storage;
function install(options) {
  storage = fakeStorage(options);
  globalThis.window = new EventTarget();
}
afterEach(() => {
  storage.restore();
  delete globalThis.window;
});

test('a switch stores only the choice that is not its default', () => {
  install();
  for (const [byDefault, stored] of [[false, '1'], [true, '0']]) {
    const key = `synthetic.${byDefault}`;
    const choice = storedSwitch(key, byDefault);
    assert.equal(choice.load(), byDefault);
    choice.save(!byDefault);
    assert.equal(storage.store.get(key), stored);
    assert.equal(choice.load(), !byDefault);
    choice.save(byDefault);
    assert.equal(storage.store.has(key), false);
  }
});

test('this page hears a save until it unsubscribes, and not a quiet one', () => {
  install();
  let heard = 0;
  const stop = subscribeStored(() => heard++);
  writeStored('synthetic', 'a');
  writeStored('synthetic', 'b', false);
  assert.equal(heard, 1);
  assert.equal(readStored('synthetic'), 'b');
  stop();
  writeStored('synthetic', null);
  assert.equal(heard, 1);
  assert.equal(readStored('synthetic'), null);
});

test('blocked storage leaves the default and does not throw', () => {
  install({ blocked: true });
  const choice = storedSwitch('synthetic', true);
  assert.doesNotThrow(() => choice.save(false));
  assert.equal(choice.load(), true);
});
