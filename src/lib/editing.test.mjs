// Follow AI edits waits while the reader is typing or has an editor open, and takes up the
// pointers it held once they are done.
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
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { isEditing } = await import('./editing.ts');
const { AiFocusProvider, useAiFocusFeed, useShowAiFocus, useAiFocus } = await import('../hooks/useAiFocus.tsx');
const { MemoryRouter, Route, Routes } = await import('react-router-dom');

const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 10)); });
const add = (html) => { const el = document.createElement('div'); el.innerHTML = html; document.body.append(el); return el; };
const day = (nonce) => ({ slug: 'synthetic', target: { kind: 'day', date: '2040-01-02' }, nonce });

test('a focused text box or a marked editor counts as editing; a checkbox or a button does not', () => {
  const el = add('<input type="checkbox"><button>b</button><textarea></textarea><input><select></select>');
  assert.equal(isEditing(), false);
  for (const [selector, editing] of [['[type=checkbox]', false], ['button', false], ['textarea', true], ['input:not([type])', true], ['select', true]]) {
    el.querySelector(selector).focus();
    assert.equal(isEditing(), editing, selector);
  }
  el.remove();
  const marked = add('<form data-editing></form>');
  assert.equal(isEditing(), true);
  marked.remove();
  assert.equal(isEditing(), false);
});

function mount() {
  const out = {};
  function Probe() {
    const feed = useAiFocusFeed();
    Object.assign(out, { enqueue: feed.enqueue, ai: feed.aiFocus?.nonce ?? null, consume: feed.consume, show: useShowAiFocus() });
    out.day = useAiFocus('day').focus?.nonce ?? null;
    out.clear = useAiFocus('clearMarks').focus?.nonce ?? null;
    return null;
  }
  const container = add('');
  const root = createRoot(container);
  const route = React.createElement(Route, { path: '/trip/:slug', element: React.createElement(Probe) });
  act(() => root.render(React.createElement(AiFocusProvider, null,
    React.createElement(MemoryRouter, { initialEntries: ['/trip/synthetic'] }, React.createElement(Routes, null, route)))));
  out.close = () => { act(() => root.unmount()); container.remove(); };
  return out;
}

test('AI pointers that arrive while the reader types wait, and are offered in order once they stop', async () => {
  const view = mount();
  const box = add('<textarea></textarea>').firstChild;
  act(() => box.focus());
  await tick();
  act(() => view.enqueue(day('first')));
  act(() => view.enqueue({ slug: 'synthetic', target: { kind: 'trip' }, nonce: 'second' }));
  assert.equal(view.ai, null);
  assert.equal(view.day, null);
  act(() => box.blur());
  await tick();
  assert.equal(view.ai, 'first');
  assert.equal(view.day, 'first');
  act(() => view.consume('first'));
  assert.equal(view.ai, 'second');
  box.parentElement.remove();
  view.close();
});

test('a held pointer does not run out while the editor stays open', async () => {
  const view = mount();
  const editor = add('<form data-editing></form>');
  await tick();
  act(() => view.enqueue(day('held')));
  // Past the 5s a pointer normally waits for the page to take it.
  await act(async () => { await new Promise((r) => setTimeout(r, 5200)); });
  assert.equal(view.ai, null);
  editor.remove();
  await tick();
  assert.equal(view.ai, 'held');
  view.close();
});

test("the reader's own links and clear_map_markers don't wait", async () => {
  const view = mount();
  const editor = add('<form data-editing></form>');
  await tick();
  act(() => view.enqueue(day('ai')));
  act(() => view.show(day('mine')));
  assert.equal(view.day, 'mine');
  act(() => view.enqueue({ slug: 'synthetic', target: { kind: 'clearMarks' }, nonce: 'clear' }));
  assert.equal(view.clear, 'clear');
  editor.remove();
  view.close();
});
