// Synthetic-only checks for adding to a day and editing hotel stays and transport.
import { ConvexError } from 'convex/values';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import React, { act } from 'react';

const require = createRequire(import.meta.url);
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' });
globalThis.React = React;
for (const name of ['window', 'document', 'HTMLElement', 'localStorage', 'DOMParser', 'Node', 'Element', 'NodeFilter', 'Event', 'KeyboardEvent', 'MouseEvent']) {
  globalThis[name] = name === 'window' ? dom.window : dom.window[name];
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
// After the document exists, so react-dom finds it.
const { createRoot } = await import('react-dom/client');
const { EntryEditingProvider } = await import('./EntryEditing.tsx');
const { useEntryEditing } = await import('./entryEditingContext.ts');
const { storedFlight, storedStay } = await import('../../lib/entryEdit.ts');
const { flightTileKey } = await import('../../lib/tripLogic.ts');
const h = React.createElement;

const [D1, D2, D3] = ['2040-03-01', '2040-03-02', '2040-03-03'];
const STAY = { who: 'all', name: 'Synthetic Stay', status: 'needed' };
const TRAIN = {
  who: 'a', route: 'AAA → BBB', status: 'needed', mode: 'train', fromItem: undefined,
  segments: [{ from: 'AAA', to: 'BBB', depart: `${D1}T09:00`, seat: 'Synthetic seat' }],
};
const days = [
  { date: D1, hotels: [{ ...STAY, room: 'Twin' }], flights: [TRAIN], acts: [] },
  { date: D2, hotels: 'same', flights: [], acts: [] },
  { date: D3, hotels: [{ ...STAY, confirmation: 'SYNTH' }], flights: [], acts: [] },
];

function mount(calls, extra = {}) {
  const save = (name) => async (...args) => { calls.push([name, ...args]); };
  function Surface() {
    const editor = useEntryEditing();
    return h(React.Fragment, null,
      h('button', { onClick: () => editor.editHotel(`${D1}|h|Synthetic Stay|all`) }, 'hotel'),
      h('button', { onClick: () => editor.editTransport(`${D1}|f|AAA → BBB|a`) }, 'train'),
      h('button', { onClick: () => editor.add('hotel', D2) }, 'add-hotel'),
      h('button', { onClick: () => editor.add('transport', D2, 'BBB → CCC') }, 'add-transport'),
      h('button', { onClick: () => editor.add('activity', D2) }, 'add-activity'));
  }
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  act(() => root.render(h(EntryEditingProvider, {
    days, groups: [{ id: 'a', name: 'Group A', color: '#000' }], ticks: {},
    onAddActivity: save('activity'), onSaveStay: save('stay'), onRemoveStay: save('removeStay'),
    onSaveTransport: save('transport'), onRemoveTransport: save('removeTransport'), onUnpromote: save('unpromote'), ...extra,
  }, h(Surface))));
  return () => { act(() => root.unmount()); container.remove(); };
}

const button = (text) => [...document.querySelectorAll('button')].find((b) => b.textContent === text);
const click = (el) => act(async () => el.click());
const field = (label) => document.querySelector(`.edit-sheet [aria-label="${label}"], .edit-sheet [name="${label}"]`)
  ?? [...document.querySelectorAll('.edit-sheet label')].find((l) => l.querySelector('span')?.textContent === label)?.querySelector('input,textarea,select');
// This jsdom setup gets no input events through to React, so call the field's own onChange.
const type = (el, value) => act(() => el[Object.keys(el).find((k) => k.startsWith('__reactProps'))].onChange({ target: { value } }));
const title = () => document.querySelector('.edit-sheet').getAttribute('aria-label');

test('a stay is found whole from any of its rows, with what each row says', () => {
  const stay = storedStay(days, `${D1}|h|Synthetic Stay|all`);
  assert.deepEqual([stay.start, stay.end, stay.hotel.room, stay.hotel.confirmation, stay.rows.length], [D1, D3, 'Twin', 'SYNTH', 2]);
  assert.equal(storedStay(days, `${D1}|h|Gone|all`), null);
});

test('editing a hotel stay opens with the whole stay and sends only what changed, with what it said before', async () => {
  const calls = [];
  const done = mount(calls);
  try {
    await click(button('hotel'));
    assert.equal(title(), 'Edit hotel stay');
    assert.deepEqual(['Check-in', 'Check-out', 'Room', 'Confirmation number'].map((l) => field(l).value), [D1, D3, 'Twin', 'SYNTH']);
    type(field('Room'), 'Double');
    await click(button('Booked'));
    await click(button('Save'));
    assert.deepEqual(calls, [['stay', {
      start: D1, end: D3,
      changes: { status: 'booked', room: 'Double' },
      expected: { status: 'needed', room: 'Twin' },
      original: { date: D1, name: 'Synthetic Stay', who: 'all', start: D1, end: D3 },
    }]]);
    assert.equal(document.querySelector('.edit-sheet'), null);
  } finally { done(); }
});

test('deleting a stay asks first; a refused save stays open and says why', async () => {
  const calls = [];
  const done = mount(calls, { onSaveStay: async () => { throw new ConvexError('Synthetic refusal'); } });
  try {
    await click(button('hotel'));
    type(field('Room'), 'Double');
    await click(button('Save'));
    assert.match(document.querySelector('.edit-sheet .ai-error').textContent, /Synthetic refusal/);
    await click(button('Delete stay'));
    assert.deepEqual(calls, []);
    await click(button('Yes, delete'));
    assert.deepEqual(calls, [['removeStay', { date: D1, name: 'Synthetic Stay', who: 'all', start: D1, end: D3 }, [days[0].hotels[0], days[2].hotels[0]]]]);
  } finally { done(); }
});

test('editing transport keeps what the form does not show, and sends the row as opened', async () => {
  const calls = [];
  const done = mount(calls);
  try {
    await click(button('train'));
    type(field('Hop 1 departure time'), '10:30');
    await click(button('Save'));
    const [, save] = calls[0];
    assert.deepEqual(save.row, { ...TRAIN, segments: [{ ...TRAIN.segments[0], depart: `${D1}T10:30` }] });
    assert.deepEqual([save.date, save.original, save.setStatus], [D1, { date: D1, expected: TRAIN }, false]);
  } finally { done(); }
});

test('adding from a day starts with that day and what is known', async () => {
  const calls = [];
  const done = mount(calls);
  try {
    await click(button('add-transport'));
    assert.deepEqual([title(), field('Route').value, field('Day').value], ['New transport', 'BBB → CCC', D2]);
    await click(button('Save'));
    assert.deepEqual(calls.pop(), ['transport', { date: D2, row: { route: 'BBB → CCC', who: 'all', status: 'needed' } }]);

    await click(button('add-hotel'));
    assert.deepEqual([title(), field('Check-in').value, field('Check-out').value], ['New hotel stay', D2, D3]);
    type(field('Hotel name'), 'Synthetic New');
    await click(button('Save'));
    assert.deepEqual(calls.pop(), ['stay', { start: D2, end: D3, changes: { name: 'Synthetic New', who: 'all', status: 'needed' } }]);

    await click(button('add-activity'));
    assert.equal(title(), 'New activity');
    type(field('Activity text'), 'Synthetic walk');
    await click(button('Save'));
    assert.deepEqual(calls.pop(), ['activity', D2, { text: 'Synthetic walk' }]);
  } finally { done(); }
});

test('two bookings sharing a route: the tile opens its own', () => {
  const pair = ['1', '2'].map((number) => ({ who: 'a', route: 'AAA → BBB', status: 'needed', segments: [{ airline: 'ZZ', number }] }));
  const at = [{ date: D1, hotels: [], flights: pair, acts: [] }];
  assert.equal(storedFlight(at, `${D1}|f|AAA → BBB|a`, flightTileKey(pair[1])).row, pair[1]);
});
