// The expenses table, on made-up rows.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import React, { act } from 'react';
import { mount } from '../../test/dom.mjs';

const { ExpenseList } = await import('./ExpenseList.tsx');
const people = [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Ben' }];
const row = (id, item, usdCents, shares, nets) => ({ id, item, usdCents, shares, nets, date: '2040-01-02', city: 'Alpha', paidBy: 'a' });
const expenses = [
  row('1', 'Dinner', 3000, [{ person: 'a', weight: 1 }, { person: 'b', weight: 2 }], { a: 2000, b: -2000 }),
  row('2', 'Snack', 500, [{ person: 'a', weight: 1 }], { a: 0 }),
];
const cells = (tr) => [...tr.children].map((c) => c.textContent);
const view = (selected, onOpen = () => {}) => mount(React.createElement(ExpenseList, { expenses, people, selected, onOpen }));

test('a column per person, blank when not in it, with totals under the rows', () => {
  const { container, close } = view(null);
  const [dinner, snack] = container.querySelectorAll('tbody tr');
  assert.deepEqual(cells(dinner).slice(5), ['1 · +$20.00', '2 · −$20.00']);
  assert.deepEqual(cells(snack).slice(5), ['1 · $0.00', '']);
  assert.deepEqual(cells(container.querySelector('tfoot tr')).slice(3), ['$35.00', '', '+$20.00', '−$20.00']);
  close();
});

test('a selected person narrows the rows and totals; only its pencil opens it', () => {
  const opened = [];
  const { container, close } = view('b', (e) => opened.push(e.id));
  assert.equal(container.querySelectorAll('tbody tr').length, 1);
  assert.equal(cells(container.querySelector('tfoot tr'))[3], '$30.00');
  act(() => container.querySelector('tbody td').click());
  assert.deepEqual(opened, []);
  assert.equal(container.querySelector('th[scope=row] button').closest('th').firstChild.textContent, 'Dinner');
  act(() => container.querySelector('.exp-edit').click());
  assert.deepEqual(opened, ['1']);
  close();
});
