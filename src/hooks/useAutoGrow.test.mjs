import assert from 'node:assert/strict';
import { test } from 'node:test';
import React, { useRef } from 'react';
import { dom, mount } from '../test/dom.mjs';
const { useAutoGrow } = await import('./useAutoGrow.ts');

// jsdom has no layout: the text is `height` tall.
let height = 30;
Object.defineProperty(dom.window.HTMLElement.prototype, 'scrollHeight', { configurable: true, get: () => height });

function Box({ value }) {
  const ref = useRef(null);
  useAutoGrow(ref, value);
  return React.createElement('textarea', { ref, value, readOnly: true });
}

test('grows and shrinks with its text', () => {
  const view = mount(React.createElement(Box, { value: '' }));
  const type = (value, next) => {
    height = next;
    view.rerender(React.createElement(Box, { value }));
    return view.container.querySelector('textarea').style.height;
  };
  assert.equal(type('a\nb', 60), '60px');
  assert.equal(type('a', 30), '30px');
  view.close();
});
