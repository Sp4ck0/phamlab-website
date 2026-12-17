import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import React, { act } from 'react';
import { mount } from '../test/dom.mjs';
const { ConvexProvider } = await import('convex/react');
const { OfflineProvider } = await import('./useOffline.tsx');

// What anything reading the raw page finds, hidden or not.
const OFFLINE = /Offline|Hide offline bar/;

let online;
let view;
const tick = (ms) => act(() => mock.timers.tick(ms));
const setOnline = (next) => act(() => {
  online = next;
  window.dispatchEvent(new Event(next ? 'online' : 'offline'));
});
const html = () => view.container.innerHTML;
const bar = () => view.container.querySelector('.offline-bar');

beforeEach(() => {
  online = true;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { get onLine() { return online; } } });
  mock.timers.enable({ apis: ['setTimeout'] });
  const client = {
    connectionState: () => ({ isWebSocketConnected: online }),
    subscribeToConnectionState: () => () => {},
  };
  view = mount(React.createElement(ConvexProvider, { client }, React.createElement(OfflineProvider)));
});
afterEach(() => {
  view.close();
  mock.timers.reset();
});

test('online, the page holds no offline text or button, only the empty bar', () => {
  tick(10_000);
  assert.equal(bar().childNodes.length, 0);
  assert.doesNotMatch(html(), OFFLINE);
});

test('offline shows the bar, back online turns it green, then its text leaves once it has slid away', () => {
  setOnline(false);
  tick(2000);
  assert.ok(bar().classList.contains('is-open'));
  assert.match(html(), OFFLINE);

  setOnline(true);
  assert.equal(bar().textContent, 'Back online');
  assert.equal(bar().dataset.mode, 'back');
  tick(2200);
  assert.ok(!bar().classList.contains('is-open'));
  assert.equal(bar().textContent, 'Back online'); // still sliding away
  tick(300);
  assert.equal(bar().childNodes.length, 0);
});

test('the × hides the bar and then removes its text, until the next offline stretch', () => {
  setOnline(false);
  tick(2000);
  act(() => bar().querySelector('button').click());
  assert.ok(!bar().classList.contains('is-open'));
  tick(300);
  assert.doesNotMatch(html(), OFFLINE);

  setOnline(true);
  tick(2500);
  setOnline(false);
  tick(2000);
  assert.ok(bar().classList.contains('is-open'));
  assert.match(html(), OFFLINE);
});

test('quick changes show nothing, and reopening while sliding away keeps the text', () => {
  for (let i = 0; i < 5; i++) {
    setOnline(false);
    tick(500);
    assert.doesNotMatch(html(), OFFLINE);
    setOnline(true);
    tick(500);
  }
  assert.equal(bar().childNodes.length, 0);

  setOnline(false);
  tick(2000);
  setOnline(true);
  tick(300);
  setOnline(false); // its bar is due 100ms after the green one starts to leave
  tick(1900);
  assert.ok(!bar().classList.contains('is-open'));
  tick(100);
  assert.match(bar().textContent, OFFLINE);
  tick(1000);
  assert.match(bar().textContent, OFFLINE);

  setOnline(true);
  tick(2200);
  tick(300);
  assert.equal(bar().childNodes.length, 0);
});
