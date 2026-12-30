// Synthetic-only checks for the shared editor sheet and adding / editing / deleting items.
import { ConvexError } from 'convex/values';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import React, { act } from 'react';
import { dom, mount as render } from '../../test/dom.mjs';
const { ItemEditingProvider } = await import('./ItemEditing.tsx');
const { useItemEditing } = await import('./itemEditingContext.ts');
const { ActionItemEditor } = await import('./ActionItemEditor.tsx');
const h = React.createElement;
const DATE = '2040-01-02';

const mount = (element) => render(element).close;
const buttons = () => [...document.querySelectorAll('button')];
const button = (text) => buttons().find((b) => b.textContent === text);
const click = (el) => act(async () => el.click());
const sheet = () => document.querySelector('dialog.edit-sheet');
// This jsdom setup gets no input events through to React, so call the field's own onChange.
const type = (el, value) => act(() => el[Object.keys(el).find((k) => k.startsWith('__reactProps'))].onChange({ target: { value } }));
const escape = () => act(() => document.querySelector('.edit-body textarea').dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));

// The provider with one item, and a button per thing a list or card can ask of it.
function provider({ item, task = {}, onRemoveItem, onUpdateItem = async () => {}, onSetDue = () => {} }) {
  function Surface() {
    const editor = useItemEditing();
    return h(React.Fragment, null,
      h('button', { onClick: () => editor.edit(item.id) }, 'open'),
      h('button', { onClick: () => editor.remove(item.id) }, 'menu-delete'));
  }
  return h(ItemEditingProvider, {
    tasks: [{ key: `item:${item.id}`, done: false, dueDate: DATE, dueDateIsDefault: true, ...task }], items: [item], groups: [], days: [],
    tripStart: DATE, tripEnd: DATE, defaultDue: DATE, onAddItem: async () => {}, onUpdateItem, onSetDone() {}, onSetDue,
    onRemoveItem: onRemoveItem ?? (async () => {}),
  }, h(Surface));
}
const todo = { id: 'a', title: 'Synthetic to-do', detail: '' };

test('closing an unchanged sheet just closes; a changed one asks before discarding', async () => {
  const done = mount(provider({ item: todo }));
  try {
    await click(button('open'));
    assert.equal(sheet().getAttribute('aria-label'), 'Edit to-do');
    escape();
    assert.equal(sheet(), null);
    await click(button('open'));
    type(document.querySelector('.edit-body textarea'), 'Synthetic change');
    escape();
    assert.match(sheet().textContent, /Discard changes\?/);
    await click(button('Keep editing'));
    assert.equal(document.querySelector('.edit-body textarea').value, 'Synthetic change');
    await click(button('Cancel'));
    await click(button('Discard'));
    assert.equal(sheet(), null);
  } finally { done(); }
});

test('saving sends the item as it was opened, for the server to check against', async () => {
  const saves = [];
  const dues = [];
  const done = mount(provider({ item: todo, onUpdateItem: async (...a) => { saves.push(a); }, onSetDue: (...a) => dues.push(a) }));
  try {
    await click(button('open'));
    type(document.querySelector('.edit-body textarea'), 'Synthetic renamed');
    type(document.querySelector('.edit-section input[type=date]'), '2040-01-01');
    await click(button('Save'));
    assert.equal(saves[0][1].title, 'Synthetic renamed');
    assert.deepEqual(saves[0][2], todo);
    assert.deepEqual(dues, [['item:a', '2040-01-01']]);
    assert.equal(sheet(), null);
  } finally { done(); }
});

test('deleting an item nobody voted or commented on offers Undo; a refused delete says why, with no Undo', async () => {
  let refuse = true;
  const done = mount(provider({ item: todo, onRemoveItem: async () => { if (refuse) throw new ConvexError('Synthetic refusal'); } }));
  try {
    await click(button('menu-delete'));
    assert.match(document.querySelector('.edit-toast').textContent, /Synthetic refusal/);
    assert.equal(button('Undo'), undefined);
    await click(button('OK'));
    refuse = false;
    await click(button('menu-delete'));
    assert.match(document.querySelector('.edit-toast').textContent, /Deleted “Synthetic to-do”/);
    assert.ok(button('Undo'));
  } finally { done(); }
});

test('deleting an item with comments asks first', async () => {
  const removed = [];
  const done = mount(provider({ item: todo, task: { comments: [{ id: 'c', text: 'Synthetic' }] }, onRemoveItem: async (id) => { removed.push(id); } }));
  try {
    await click(button('menu-delete'));
    assert.match(sheet().textContent, /Any votes and comments go with it/);
    assert.deepEqual(removed, []);
    await click(button('Yes, delete'));
    assert.deepEqual(removed, ['a']);
    assert.equal(button('Undo'), undefined);
  } finally { done(); }
});

test("saving a proposed activity keeps what its draft holds: description, places, who and all day", async () => {
  const entry = { text: 'Synthetic market', description: 'Synthetic stalls', places: [{ name: 'Synthetic square', placeId: 'synthetic-id' }], who: ['g'], allDay: true };
  const saved = [];
  const done = mount(h(ActionItemEditor, {
    groups: [{ id: 'g', name: 'Group', color: '#000' }], minDate: DATE, maxDate: DATE,
    initial: { id: 'p', title: 'Synthetic idea', detail: 'two\nlines', kind: 'proposed', date: DATE, proposes: { type: 'activity', entry } },
    onSave: async (f) => { saved.push(f); }, onCancel() {},
  }));
  try {
    // The draft's own who and places are what the common fields show.
    assert.equal(document.querySelector('[aria-label="Place 1 name"]').value, 'Synthetic square');
    assert.equal(button('Group').getAttribute('aria-pressed'), 'true');
    await click(button('Save'));
    assert.deepEqual(saved[0].proposes, { type: 'activity', entry });
    assert.equal(saved[0].detail, 'two\nlines');
    // Untouched, they stay the draft's: the item gets no copy of them.
    assert.equal(saved[0].who, undefined);
    assert.equal(saved[0].places, undefined);
  } finally { done(); }
});

const draftItem = { id: 'q', title: 'Synthetic idea', detail: '', kind: 'proposed' };
const place = { name: 'Synthetic square', placeId: 'synthetic-id' };
const editor = (initial, saved) => h(ActionItemEditor, {
  groups: [{ id: 'g', name: 'Group', color: '#000' }], minDate: DATE, maxDate: DATE, initial, onSave: async (f) => { saved.push(f); }, onCancel() {},
});

test('dropping a draft keeps the who, places and time the form showed from it', async () => {
  const saved = [];
  const done = mount(editor({ ...draftItem, date: DATE, proposes: { type: 'activity', entry: { text: 'Synthetic walk', time: '10:00', who: ['g'], places: [place] } } }, saved));
  try {
    await click(button('Just an idea'));
    await click(button('Save'));
    assert.equal(saved[0].proposes, undefined);
    assert.deepEqual([saved[0].who, saved[0].places, saved[0].time], ['g', [place], '10:00']);
  } finally { done(); }
});

test("an untouched save leaves the item's and the draft's times as each was", async () => {
  const saved = [];
  const entry = { text: 'Synthetic walk', time: '10:00' };
  const done = mount(editor({ ...draftItem, date: DATE, proposes: { type: 'activity', entry } }, saved));
  try {
    await click(button('Save'));
    assert.equal(saved[0].time, undefined);
    assert.deepEqual(saved[0].proposes.entry, entry);
  } finally { done(); }
});

test('a whole-trip proposal whose draft has an end time can still be saved', async () => {
  const saved = [];
  const entry = { text: 'Synthetic walk', time: '10:00', endTime: '11:00' };
  const done = mount(editor({ ...draftItem, proposes: { type: 'activity', entry } }, saved));
  try {
    await click(button('Save'));
    assert.deepEqual(saved[0].proposes.entry, entry);
  } finally { done(); }
});

// jsdom does no layout, so this reads the rule: with flex:1 (a 0% basis) inside the
// content-sized sheet, Safari draws the editor 0px tall and only the dimmed backdrop shows.
test('the editor inside the sheet takes its content height, not a 0% basis', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../../styles/globals.css', import.meta.url), 'utf8');
  const rule = css.match(/\.edit-sheet \.ai-editor\{([^}]*)\}/)?.[1];
  assert.ok(rule, 'the .edit-sheet .ai-editor rule exists');
  assert.match(rule, /flex:1 1 auto/);
});

test('proposing from a day starts on that day, closes untouched without asking, and saves as a proposed item', async () => {
  const added = [];
  function Surface() {
    const editor = useItemEditing();
    return h(React.Fragment, null,
      h('button', { onClick: () => editor.compose('proposed', undefined, DATE) }, 'from-day'),
      h('button', { onClick: () => editor.compose('proposed') }, 'from-list'));
  }
  const done = mount(h(ItemEditingProvider, {
    tasks: [], items: [], groups: [], days: [], tripStart: DATE, tripEnd: DATE, defaultDue: DATE,
    onAddItem: async (fields) => { added.push(fields); }, onUpdateItem: async () => {}, onRemoveItem: async () => {}, onSetDone() {}, onSetDue() {},
  }, h(Surface)));
  const pressed = () => document.querySelector('[aria-label="When"] [aria-pressed="true"]').textContent;
  const dayField = () => document.querySelector('.ai-time input[type=date]');
  try {
    await click(button('from-list'));
    assert.equal(pressed(), 'Whole trip');
    escape();
    await click(button('from-day'));
    assert.equal(sheet().getAttribute('aria-label'), 'New proposed item');
    assert.equal(pressed(), 'One day');
    assert.equal(dayField().value, DATE);
    escape();
    assert.equal(sheet(), null);
    await click(button('from-day'));
    type(document.querySelector('.edit-body textarea'), 'Synthetic idea');
    await click(button('Save'));
    assert.equal(added[0].kind, 'proposed');
    assert.equal(added[0].date, DATE);
  } finally { done(); }
});
