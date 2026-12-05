// Synthetic-only checks: the category filter, and dragging while cards are hidden.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
const require = createRequire(import.meta.url);
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' });
globalThis.React = React;
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.Node = dom.window.Node;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { applyShownMove, filterLanes } = await import('./lib.ts');
const { CategoryFilter } = await import('./components/CategoryFilter.tsx');

const lanes = (over = {}) => ({ raised: [], talking: [], doing: [], followup: [], settled: [], ...over });
const card = (category) => ({ category });

test('filtering leaves out hidden categories and says how many Done cards were not looked at', () => {
  const done = Array.from({ length: 12 }, (_, i) => `d${i}`);
  const cards = { a: card('trips'), b: card('dating'), c: card(undefined), ...Object.fromEntries(done.map((id) => [id, card('trips')])) };
  const full = lanes({ raised: ['a', 'b', 'c'], settled: done });
  const out = filterLanes(full, cards, new Set(['dating']), false);
  assert.deepEqual(out.lanes.raised, ['a', 'c']);
  assert.equal(out.lanes.settled.length, 10);
  assert.equal(out.older, 2);
  assert.deepEqual(filterLanes(full, cards, new Set(['none', 'trips']), true).lanes.raised, ['b']);
  assert.equal(filterLanes(full, cards, new Set(['dating']), true).older, 0);
});

test('a drag among the visible cards keeps every hidden card where it was', () => {
  // h1, h2, h3 are hidden.
  const full = lanes({ raised: ['a', 'h1', 'b', 'h2'], talking: ['h3', 'c'] });
  const shown = lanes({ raised: ['a', 'b'], talking: ['c'] });

  // Reorder within a lane: b above a.
  assert.deepEqual(applyShownMove(full, shown, lanes({ raised: ['b', 'a'], talking: ['c'] }), 'b').raised, ['b', 'a', 'h1', 'h2']);
  // To another lane, above a visible card.
  const above = applyShownMove(full, shown, lanes({ raised: ['b'], talking: ['a', 'c'] }), 'a');
  assert.deepEqual(above.raised, ['h1', 'b', 'h2']);
  assert.deepEqual(above.talking, ['h3', 'a', 'c']);
  // Below the last visible card.
  assert.deepEqual(applyShownMove(full, shown, lanes({ raised: ['b'], talking: ['c', 'a'] }), 'a').talking, ['h3', 'c', 'a']);
  // Into a lane with nothing visible: the top.
  assert.deepEqual(applyShownMove(full, shown, lanes({ raised: ['b'], talking: ['c'], doing: ['a'] }), 'a').doing, ['a']);
  // Dropped where it was, or lost by the drag: nothing changes.
  assert.equal(applyShownMove(full, shown, shown, 'a'), full);
  assert.equal(applyShownMove(full, shown, lanes({ raised: ['b'], talking: ['c'] }), 'a'), full);
});

test('the menu hides a category, shows only one, and shows all again', () => {
  window.HTMLElement.prototype.getBoundingClientRect = () => ({ top: 0, bottom: 0, left: 0 });
  window.innerWidth = 800;
  const changes = [];
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  const render = (hidden) =>
    act(() => root.render(React.createElement(CategoryFilter, { hidden: new Set(hidden), onChange: (h) => changes.push(h) })));
  const button = (name) => [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === name);
  const click = (name) => act(() => button(name).click());
  try {
    render([]);
    click('Categories');
    click('Dating Sim');
    assert.deepEqual(changes.pop(), ['dating']);
    click('Show only Trips');
    assert.deepEqual(changes.pop(), ['board', 'dating', 'ai', 'settings', 'dev', 'none']);
    render(['dating']);
    assert.equal(button('Dating Sim').getAttribute('aria-pressed'), 'false');
    assert.ok(button('Categories · 1 hidden'));
    click('Show all');
    assert.deepEqual(changes.pop(), []);
  } finally {
    act(() => root.unmount());
    container.remove();
  }
});
