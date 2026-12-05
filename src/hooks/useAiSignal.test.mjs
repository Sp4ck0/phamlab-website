import assert from 'node:assert/strict';
import { test } from 'node:test';
import React, { act } from 'react';
import { mount as render } from '../test/dom.mjs';
const { useNewSignal, useGlowEnd } = await import('./useAiSignal.ts');

function mount(Component, props) {
  const view = render(React.createElement(Component, props));
  return { render: (next) => view.rerender(React.createElement(Component, next)), close: view.close };
}

test('only signals that arrive while watching are acted on, and turning off forgets the baseline', () => {
  const acted = [];
  function Probe({ signal, on = true }) {
    useNewSignal(signal, (s) => s.nonce, (s) => acted.push(s.nonce), on);
    return null;
  }
  const view = mount(Probe, { signal: undefined });
  view.render({ signal: { nonce: 'before' } }); // the baseline
  view.render({ signal: { nonce: 'before' } }); // the same one again
  view.render({ signal: { nonce: 'a' } });
  view.render({ signal: null });
  view.render({ signal: { nonce: 'a' } }); // not replayed when it comes back
  view.render({ signal: { nonce: 'b' }, on: false });
  view.render({ signal: { nonce: 'b' } }); // a baseline again
  view.render({ signal: { nonce: 'c' } });
  assert.deepEqual(acted, ['a', 'c']);
  view.close();
});

test('a glow ends when its time comes, and a later time puts that off', async () => {
  let ended = 0;
  function Probe({ until }) {
    useGlowEnd(until, () => ended++);
    return null;
  }
  const wait = (ms) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));
  const view = mount(Probe, { until: 0 });
  await wait(20);
  assert.equal(ended, 0);
  view.render({ until: Date.now() + 30 });
  view.render({ until: Date.now() + 200 });
  await wait(80);
  assert.equal(ended, 0);
  await wait(250);
  assert.equal(ended, 1);
  view.close();
});
