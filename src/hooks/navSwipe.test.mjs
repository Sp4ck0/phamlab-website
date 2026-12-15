import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mount } from '../test/dom.mjs';
import React, { act, useRef, useState } from 'react';

const { canSwipeFrom, settlesOpen, swipeAxis, swipeShift } = await import('../lib/navSwipe.ts');
const { topLine } = await import('../lib/topLine.ts');
const { useNavSwipe } = await import('./useNavSwipe.ts');

const h = React.createElement;
const WIDTH = 300;
Object.defineProperty(window.HTMLElement.prototype, 'offsetWidth', { configurable: true, get() { return this.tagName === 'NAV' ? WIDTH : 0; } });
const frames = [];
globalThis.requestAnimationFrame = (fn) => frames.push(fn);
globalThis.cancelAnimationFrame = () => { frames.length = 0; };
const paint = () => frames.splice(0).forEach((fn) => fn());

// Like PageShell and SideNav: the menu is its own component, before the page it moves.
function Menu({ on, page }) {
  const nav = useRef(null), backdrop = useRef(null), button = useRef(null);
  const [open, setOpen] = useState(false);
  useNavSwipe({ page, nav, backdrop, button }, on, open, setOpen);
  return h('div', { 'data-open': String(open) },
    h('button', { ref: button, onClick: () => setOpen(true) }),
    h('div', { ref: backdrop, className: 'back', onClick: () => setOpen(false) }),
    h('nav', { ref: nav, tabIndex: -1 }));
}
function Shell({ on = true }) {
  const [page, setPage] = useState(null);
  return h(React.Fragment, null,
    h(Menu, { on, page }),
    h('div', { ref: setPage, className: 'page' },
      h('p', null, 'text'), h('input'), h('div', { className: 'trip-map' }, h('i')),
      h('div', { className: 'lane', 'data-nav-swipe': 'off' }, h('b'))));
}

function setup(props) {
  const view = mount(React.createElement(Shell, props));
  const $ = (s) => view.container.querySelector(s);
  // Points are [x, y]; 16ms apart unless told otherwise.
  const swipe = (el, points, { step = 16, hold = 0, end = 'touchend' } = {}) => act(() => {
    points.forEach(([clientX, clientY], i) => fire(el, i ? 'touchmove' : 'touchstart', [{ clientX, clientY }], i * step));
    paint();
    if (end) fire(el, end, [], (points.length - 1) * step + hold);
  });
  return { view, $, swipe, isOpen: () => $('[data-open]').dataset.open === 'true' };
}
function fire(el, type, touches, at) {
  const e = new window.Event(type, { bubbles: true });
  Object.defineProperties(e, { touches: { value: touches }, timeStamp: { value: at } });
  el.dispatchEvent(e);
}
const right = [[100, 300], [120, 302], [200, 304], [290, 305]];
const left = right.map(([x, y]) => [390 - x, y]);

test('a touch is a swipe only once it has clearly gone sideways', () => {
  assert.equal(swipeAxis(6, 2), null);
  assert.equal(swipeAxis(20, 5), 'x');
  assert.equal(swipeAxis(-20, 5), 'x');
  assert.equal(swipeAxis(20, 18), 'y'); // a sloppy scroll
  assert.equal(swipeAxis(3, 30), 'y');
});

test('the page never moves past open or shut', () => {
  assert.equal(swipeShift(0, 120, 300), 120);
  assert.equal(swipeShift(0, 900, 300), 300);
  assert.equal(swipeShift(300, -900, 300), 0);
});

test('lifting the finger goes to the nearer end, and a flick goes its own way', () => {
  assert.equal(settlesOpen(200, 300, 0), true);
  assert.equal(settlesOpen(100, 300, 0), false);
  assert.equal(settlesOpen(40, 300, 0.8), true);
  assert.equal(settlesOpen(280, 300, -0.8), false);
});

test('the top line is the bottom of the offline bar, or the top of the screen', () => {
  assert.equal(topLine(), 0);
  document.documentElement.style.setProperty('--offline-bar-h', '28px');
  assert.equal(topLine(), 28);
  document.documentElement.style.removeProperty('--offline-bar-h');
});

test('a swipe right follows the finger, opens the menu and locks the page behind it', () => {
  const { view, $, swipe, isOpen } = setup();
  try {
    assert.equal($('nav').inert, true);
    swipe($('p'), right.slice(0, 3), { end: null });
    // From where the swipe was recognized (120), not from where the finger landed.
    assert.equal($('.page').style.translate, '80px');
    assert.equal($('nav').style.translate, '-220px');
    assert.equal(isOpen(), false);
    swipe($('p'), right);
    assert.equal(isOpen(), true);
    assert.equal($('.page').style.translate, '300px');
    assert.equal($('.page').inert, true);
    assert.equal($('nav').inert, false);
    assert.equal(document.activeElement, $('nav'));
  } finally { view.close(); }
  assert.equal(document.documentElement.hasAttribute('data-nav-moved'), false, 'leaving the page puts it back');
});

test('a swipe left or a tap on the page shuts it, and the page is left unmoved', async () => {
  const { view, $, swipe, isOpen } = setup();
  try {
    act(() => $('button').click());
    assert.equal(isOpen(), true);
    swipe($('.back'), left);
    assert.equal(isOpen(), false);
    assert.equal(document.activeElement, $('button'));
    await new Promise((r) => setTimeout(r, 350));
    assert.equal($('.page').style.translate, '');
    assert.equal(document.documentElement.hasAttribute('data-nav-moved'), false);
    act(() => $('button').click());
    act(() => $('.back').click());
    assert.equal(isOpen(), false);
  } finally { view.close(); }
});

test('a short slow drag, or one the browser takes over, goes back to shut', () => {
  const { view, $, swipe, isOpen } = setup();
  try {
    swipe($('p'), [[100, 300], [120, 300], [160, 300]], { hold: 500 });
    assert.equal(isOpen(), false);
    assert.equal($('.page').style.translate, '0px');
    swipe($('p'), right, { end: 'touchcancel' });
    assert.equal(isOpen(), false);
  } finally { view.close(); }
});

test('scrolls, the screen edge, maps, text boxes and opted-out areas never move the menu', () => {
  const { view, $, swipe, isOpen } = setup();
  const still = (why) => { assert.equal(isOpen(), false, why); assert.equal($('.page').style.translate, '', why); };
  try {
    swipe($('p'), [[100, 100], [104, 130], [250, 160]]); still('a scroll that later drifts sideways');
    swipe($('p'), left); still('leftward');
    swipe($('p'), right.map(([x, y]) => [x - 90, y])); still('the browser\'s back swipe');
    swipe($('input'), right); still('text box');
    swipe($('i'), right); still('map');
    swipe($('b'), right); still('a lane that is not the first');
  } finally { view.close(); }
});

test('something that scrolls sideways keeps its own swipes', () => {
  const page = document.createElement('div');
  page.innerHTML = '<div style="overflow-x:auto"><span></span></div>';
  document.body.append(page);
  const strip = page.firstChild;
  Object.defineProperties(strip, { scrollWidth: { value: 900 }, clientWidth: { value: 300 } });
  assert.equal(canSwipeFrom(strip.firstChild, page), false);
  strip.style.overflowX = 'visible';
  assert.equal(canSwipeFrom(strip.firstChild, page), true);
  page.remove();
});

test('on desktop nothing is moved, locked or listened to', () => {
  const { view, $, swipe, isOpen } = setup({ on: false });
  try {
    swipe($('p'), right);
    assert.equal(isOpen(), false);
    assert.ok(!$('nav').inert);
    assert.equal($('.page').style.translate, '');
  } finally { view.close(); }
});
