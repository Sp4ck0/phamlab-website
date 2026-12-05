// Synthetic-only checks for the comment thread on a proposed item.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
const require = createRequire(import.meta.url);
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' });
globalThis.React = React;
// sanitizeHtml parses titles with these.
for (const name of ['window', 'document', 'DOMParser', 'Node', 'Element', 'NodeFilter', 'Text', 'Comment', 'DocumentFragment']) globalThis[name] = name === 'window' ? dom.window : dom.window[name];
const { describeItemTile } = await import('./itemTile.tsx');
const { ItemComments, CommentsContext } = await import('./ItemComments.tsx');

const comment = (id, by, text, mine = false) => ({ id, by, text, at: Date.UTC(2040, 0, 1), mine });
const thread = [comment('c1', 'Ann', 'Synthetic <b>first</b>'), comment('c2', 'Ben', 'Synthetic second', true)];
const html = (el) => renderToStaticMarkup(el);
const render = (actions) =>
  html(React.createElement(CommentsContext.Provider, { value: actions }, React.createElement(ItemComments, { itemId: 'p1', title: 'Synthetic idea', comments: thread })));

test('lists who said what, as text, with a delete only on your own', () => {
  const out = render({ add() {}, remove() {} });
  assert.match(out, /<b>Ann<\/b>/);
  assert.match(out, /<b>You<\/b>/);
  assert.match(out, /Synthetic &lt;b&gt;first/);
  assert.equal(out.match(/Delete comment/g).length, 1);
  assert.match(out, /Comment on Synthetic idea/);
});

test('with nowhere to save it is read-only', () => {
  const out = render(null);
  assert.match(out, /Synthetic second/);
  assert.doesNotMatch(out, /textarea|Delete comment/);
});

const tile = (kind, comments) =>
  describeItemTile({
    item: { id: 'p1', task: { key: 'item:p1', kind, title: 'Synthetic idea', scope: { kind: 'trip' }, comments } },
    domId: 'x', groups: [], pendingVotes: {}, onVote() {}, done: false, promoteDays: [], menu: [],
  }).tile;

test('the closed tile counts its comments, and says nothing without any', () => {
  assert.match(tile('proposed', thread).meta, /💬 2/);
  assert.doesNotMatch(tile('proposed', []).meta, /💬/);
});
