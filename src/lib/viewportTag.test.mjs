// In iOS split screen (iPad Split View, a resized pane on a folding iPhone) WebKit zooms a
// width=device-width page out whenever something is laid out wider than the pane, shrinking all
// its text. The open menu does that: the page slides right to make room for it. shrink-to-fit=no
// is WebKit's switch to turn the zoom-out off, so both pages keep it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

for (const page of ['index.html', 'pwa/index.html']) {
  test(`${page} is laid out at the pane's width and never shrunk to fit`, () => {
    const html = readFileSync(new URL(`../../${page}`, import.meta.url), 'utf8');
    const content = html.match(/<meta name="viewport" content="([^"]*)"/)?.[1];
    assert.ok(content, 'no viewport tag');
    const parts = content.split(',').map((part) => part.trim());
    assert.ok(parts.includes('width=device-width'));
    assert.ok(parts.includes('shrink-to-fit=no'));
  });
}
