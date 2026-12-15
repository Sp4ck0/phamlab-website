import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mount } from '../../test/dom.mjs';
import React, { act, createRef } from 'react';

const { MemoryRouter, useLocation } = await import('react-router-dom');
const { barAfterScroll, lastOrFirst } = await import('../../lib/barScroll.ts');
const { BottomBar } = await import('./BottomBar.tsx');
const h = React.createElement;
const run = (tops, was = { away: false, top: 0, travel: 0 }) => tops.reduce(barAfterScroll, was);

test('scrolling down hides the bar, scrolling back up or reaching the top brings it back', () => {
  assert.equal(run([100, 110]).away, true);
  const away = run([400, 500]);
  assert.equal(run([495, 500, 494], away).away, true, 'a wobble changes nothing');
  assert.equal(run([490, 480], away).away, false);
  assert.equal(run([0], away).away, false);
  assert.equal(run([-30], away).away, false, 'pulled past the top');
});

test('a button opens the last one visited while it is still open to you, else the first', () => {
  assert.equal(lastOrFirst(['/trip/a', '/trip/b'], '/trip/b'), '/trip/b');
  assert.equal(lastOrFirst(['/trip/a', '/trip/b'], '/trip/gone'), '/trip/a');
  assert.equal(lastOrFirst([], '/trip/gone'), undefined);
});

function setup(path, props) {
  let at;
  const Where = () => { at = useLocation(); return null; };
  const view = mount(h(MemoryRouter, { initialEntries: [path] }, h(Where), h(BottomBar, { bar: createRef(), trips: [{ slug: 'a' }, { slug: 'b' }], boards: [{ _id: 'x', unread: 2 }], covered: false, ...props })));
  return { view, at: () => at, $: (s) => view.container.querySelector(s), tab: (l) => view.container.querySelector(`[aria-label^="${l}"]`) };
}

test('the bar marks where you are, shows unread boards, and opens your last trip', () => {
  localStorage.setItem('phamlab.lastTab.trips', '/trip/b');
  const { view, tab, at } = setup('/kanban/x');
  try {
    assert.equal(tab('Board').getAttribute('aria-current'), 'page');
    assert.match(tab('Board').getAttribute('aria-label'), /new replies/);
    assert.equal(tab('Trip').getAttribute('href'), '/trip/b');
    act(() => tab('Trip').click());
    assert.equal(at().pathname, '/trip/b');
    assert.equal(document.documentElement.dataset.bottomBar, 'shown');
  } finally { view.close(); localStorage.clear(); }
  assert.equal(document.documentElement.dataset.bottomBar, undefined);
});

test('tapping the button of the page you are on goes to its top, without starting it over', () => {
  const calls = [];
  window.scrollTo = (o) => calls.push(o.top);
  const { view, tab, at } = setup('/trip/a?tab=map');
  try {
    const key = at().key;
    act(() => tab('Trip').click());
    assert.deepEqual(calls, [0]);
    assert.equal(at().key, key);
    assert.equal(at().search, '?tab=map');
  } finally { view.close(); }
});

test('only the reader\'s own scrolling hides the bar, not a jump', () => {
  const { view, $ } = setup('/trip/a');
  const to = (y) => act(() => { window.scrollY = y; window.dispatchEvent(new window.Event('scroll')); });
  try {
    to(10); to(900);
    assert.equal($('nav').hasAttribute('data-away'), false);
    act(() => window.dispatchEvent(new window.Event('touchmove')));
    to(1000);
    assert.equal($('nav').hasAttribute('data-away'), true);
    to(950);
    assert.equal($('nav').hasAttribute('data-away'), false);
  } finally { view.close(); window.scrollY = 0; }
});

test('with no trip or board there is no bar, and a missing one leaves its button out', () => {
  const none = setup('/settings', { trips: [], boards: [] });
  assert.equal(none.$('nav'), null);
  none.view.close();
  const boardsOnly = setup('/settings', { trips: [] });
  assert.equal(boardsOnly.tab('Trip'), null);
  assert.ok(boardsOnly.tab('All'));
  boardsOnly.view.close();
});
