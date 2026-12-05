// A full-page wait shows the same screen as the app-open splash, so the spinner doesn't move.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
globalThis.React = React;
const { PageLoading } = await import('./PageLoading.tsx');

test('the page wait is the full-screen logo with the spinner under it', () => {
  const html = renderToStaticMarkup(React.createElement(PageLoading));
  assert.match(html, /class="loading-screen" role="status" aria-label="Loading"/);
  assert.match(html, /<img src="\/icons\/icon-192\.png" width="96" height="96" alt=""\/><div class="boot-spinner">/);
});
