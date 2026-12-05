// Synthetic-only checks: the card pane opens at once, before the full card has loaded.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
const require = createRequire(import.meta.url);
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' });
globalThis.React = React;
dom.window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.Node = dom.window.Node;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { CardDrawer } = await import('./components/CardDrawer.tsx');

function drawer(props) {
  const closed = [];
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  const render = (next) =>
    act(() => root.render(React.createElement(CardDrawer, {
      openId: 'c1', board: { type: 'features', people: { a: { name: 'Ann' }, b: { name: 'Bo' } }, lanes: {}, cards: {}, unread: {}, fresh: [] }, lane: null,
      onClose: () => closed.push(true), ...next,
    })));
  render(props);
  return { container, closed, render, done() { act(() => root.unmount()); container.remove(); } };
}

test('still loading: the pane is up with the title, a spinner and a way to close', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const view = drawer({ card: undefined, summary: { title: 'Sample card', kind: 'bug' } });
  try {
    const pane = view.container.querySelector('aside.drawer');
    assert.equal(pane.getAttribute('data-kind'), 'bug');
    assert.match(pane.textContent, /Sample card/);
    assert.doesNotMatch(pane.textContent, /Loading/);
    assert.ok(pane.querySelector('.boot-spinner'));
    assert.equal(pane.querySelector('textarea, input'), null); // nothing to overwrite the real note with
    assert.doesNotMatch(pane.textContent, /seems slow/);
    act(() => t.mock.timers.tick(8000));
    assert.match(pane.textContent, /seems slow/);
    act(() => pane.querySelector('[aria-label=Close]').click());
    assert.equal(view.closed.length, 1);
  } finally { view.done(); }
});

test('a card that is gone says so, and no card asked for means no pane', () => {
  const view = drawer({ card: null });
  try {
    assert.match(view.container.textContent, /isn’t on the board/);
    assert.equal(view.container.querySelector('.boot-spinner'), null);
  } finally { view.done(); }
  const shut = drawer({ openId: null, card: undefined });
  try {
    assert.equal(shut.container.querySelector('aside'), null);
  } finally { shut.done(); }
});

test('when the card arrives, the same pane fills in with the full note', () => {
  const view = drawer({ card: undefined, summary: { title: 'Sample card', kind: 'bug' } });
  try {
    const pane = view.container.querySelector('aside.drawer');
    view.render({ card: {
      id: 'c1', title: 'Sample card', note: 'The whole note', kind: 'bug', weight: 'low', from: 'a',
      assignee: null, actions: [], followUp: null, createdAt: '2026-01-01', log: [], noteImageUrls: [],
    } });
    assert.equal(view.container.querySelector('aside.drawer'), pane);
    assert.equal(pane.querySelector('textarea.drawer__title').value, 'Sample card');
    assert.ok([...pane.querySelectorAll('textarea')].some((t) => t.value === 'The whole note'));
    assert.equal(pane.querySelector('.boot-spinner'), null);
  } finally { view.done(); }
});
