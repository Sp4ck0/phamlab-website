// The Expenses page's own maths and the spreadsheet paste, on made-up rows.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseDate, parseSheet } from './expenseImport.ts';
import { parseCents, parseWeight, signedUsd } from './expenseMath.ts';

test('amounts and portions as typed or pasted', () => {
  assert.equal(parseCents('$1,135.01'), 113501);
  assert.equal(parseCents('.5'), 50);
  assert.equal(parseCents('12.'), 1200);
  assert.equal(parseCents('฿528.00'), null);
  assert.equal(parseCents('-3'), null);
  assert.equal(parseCents(''), null);
  assert.equal(parseWeight(''), 0);
  assert.equal(parseWeight('1.5'), 1.5);
  assert.equal(parseWeight('0.3'), null);
  assert.equal(parseWeight('x'), null);
  assert.equal(signedUsd(-400), '−$4.00');
  assert.equal(signedUsd(0), '$0.00');
});

test('dates are month first, and must be real', () => {
  assert.equal(parseDate('08/09/2040'), '2040-08-09');
  assert.equal(parseDate('2040-08-09'), '2040-08-09');
  assert.equal(parseDate('2/30/2040'), null);
  assert.equal(parseDate('soon'), null);
});

const header = ['Date', 'City', 'Item', 'Local Cost', 'Cost', 'Paid by', 'Total Portions', 'Ann', 'Ben', 'Cat', 'Ann', 'Ben', 'Cat'];
const sheet = (...rows) => [header, ...rows].map((r) => r.join('\t')).join('\n');

test('rows are read by the header, ignoring the owes columns and blank rows', () => {
  const parsed = parseSheet(
    sheet(
      ['01/02/2040', 'Alpha', 'Dinner', '฿100', '$30.00', 'Ann', '3', '1', '2', '', '$20.00', '-$20.00', ''],
      ['', '', '', '', '', '', '', '', '', '', '', '', ''],
    ),
  );
  assert.deepEqual(parsed.names, ['Ann', 'Ben', 'Cat']);
  assert.deepEqual(parsed.lines.map((l) => l.row), [
    {
      date: '2040-01-02', city: 'Alpha', item: 'Dinner', local: '฿100', usdCents: 3000, paidBy: 'Ann',
      shares: [{ name: 'Ann', weight: 1 }, { name: 'Ben', weight: 2 }],
    },
  ]);
});

test('a bad row says why, with its line number', () => {
  const parsed = parseSheet(
    sheet(
      ['01/02/2040', '', 'Taxi', '', '$9.00', '', '1', '1'],
      ['01/02/2040', '', 'Tea', '', '$9.00', 'Ann', '0'],
      ['soon', '', 'Tram', '', '$9.00', 'Ann', '1', '1'],
    ),
  );
  assert.deepEqual(parsed.lines.map((l) => [l.line, l.error]), [
    [2, 'No payer'],
    [3, 'Nobody has a portion'],
    [4, "Date isn't readable"],
  ]);
});

test('a paste without the header is refused', () => {
  assert.match(parseSheet('01/02/2040\tAlpha\tDinner').problem, /header/);
});
