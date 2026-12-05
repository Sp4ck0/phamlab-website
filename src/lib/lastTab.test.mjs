// Where the app opens: the last visited tab by default, or the section chosen in Settings.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { clearLastTab, loadStartPage, pickStartTab, saveLastTab, saveStartPage } from './lastTab.ts';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
beforeEach(() => store.clear());

const tabs = ['/trip/a', '/trip/b', '/kanban/1', '/kanban/2', '/manage'];

test('by default the last visited tab opens, else the first one', () => {
  assert.equal(loadStartPage(), 'last');
  assert.equal(pickStartTab(tabs), '/trip/a');
  saveLastTab('/kanban/2');
  assert.equal(pickStartTab(tabs), '/kanban/2');
  saveLastTab('/trip/gone');
  assert.equal(pickStartTab(tabs), '/trip/a');
  assert.equal(pickStartTab([]), undefined);
});

test('choosing Trips opens the last trip even after leaving the app on a board', () => {
  saveLastTab('/trip/b');
  saveLastTab('/kanban/2');
  saveStartPage('trips');
  assert.equal(pickStartTab(tabs), '/trip/b');
});

test('choosing Boards opens the last board, or the first when that one is not accessible', () => {
  saveStartPage('boards');
  saveLastTab('/kanban/2');
  saveLastTab('/trip/b');
  assert.equal(pickStartTab(tabs), '/kanban/2');
  assert.equal(pickStartTab(['/trip/a', '/kanban/1']), '/kanban/1');
});

test('a chosen section with nothing in it behaves like the default', () => {
  saveStartPage('boards');
  saveLastTab('/trip/b');
  assert.equal(pickStartTab(['/trip/a', '/trip/b']), '/trip/b');
});

test('logging out forgets the visited tabs but keeps the choice', () => {
  saveStartPage('trips');
  saveLastTab('/trip/b');
  clearLastTab();
  assert.equal(loadStartPage(), 'trips');
  assert.equal(pickStartTab(tabs), '/trip/a');
});

test('an unknown stored choice, or Where I left off, is the default', () => {
  store.set('phamlab.startPage', 'nonsense');
  assert.equal(loadStartPage(), 'last');
  saveStartPage('boards');
  saveStartPage('last');
  assert.equal(loadStartPage(), 'last');
});
