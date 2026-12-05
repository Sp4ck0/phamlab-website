import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forAccount, formatAmount, formatDay } from './transactions.ts';
import { accessTokenFrom } from './tellerConnect.ts';

// All data here is made up.
test('an amount keeps the sign the bank gave it', () => {
  assert.equal(formatAmount(12.5), '$12.50');
  assert.equal(formatAmount(-12.5), '-$12.50');
  assert.equal(formatAmount(0), '$0.00');
});

test('a day is shown without a year in the current year, with it otherwise', () => {
  assert.equal(formatDay('2026-12-01', 2026), 'Dec 1');
  assert.equal(formatDay('2025-01-09', 2026), 'Jan 9, 2025');
});

test('a day that is not a plain date is left alone', () => {
  assert.equal(formatDay('soon', 2026), 'soon');
  assert.equal(formatDay('2026-13-01', 2026), '2026-13-01');
});

test('one account, or all of them', () => {
  const rows = [
    { id: 'a', accountId: 'acc_1' },
    { id: 'b', accountId: 'acc_2' },
  ];
  assert.deepEqual(forAccount(rows, 'all'), rows);
  assert.deepEqual(forAccount(rows, 'acc_2'), [rows[1]]);
  assert.deepEqual(forAccount(rows, 'acc_9'), []);
});

test('the access token is found wherever Teller puts it', () => {
  assert.equal(accessTokenFrom({ accessToken: 'token_a' }), 'token_a');
  assert.equal(accessTokenFrom({ enrollment: { accessToken: 'token_b' } }), 'token_b');
  assert.equal(accessTokenFrom({}), null);
  assert.equal(accessTokenFrom(null), null);
});
