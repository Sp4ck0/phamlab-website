import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forAccount, formatAmount, formatDay } from './transactions.ts';
import { institutionNameFrom, isOAuthReturn, linkErrorMessage, parseLinkSession } from './plaidLink.ts';

// All data here is made up.
test('a charge is negative and money in is positive', () => {
  assert.equal(formatAmount(12.5), '$12.50');
  assert.equal(formatAmount(-12.5), '-$12.50');
  assert.equal(formatAmount(0), '$0.00');
});

test('other currencies keep their own symbol, and an unknown code never throws', () => {
  assert.equal(formatAmount(-12.5, 'EUR'), '-€12.50');
  assert.equal(formatAmount(-12.5, 'USD'), '-$12.50');
  assert.equal(formatAmount(12.5, 'not-a-code'), '12.50 not-a-code');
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

test('the bank name comes from what Link reports, trimmed, or nothing', () => {
  assert.equal(institutionNameFrom({ institution: { name: ' Sample Bank ' } }), 'Sample Bank');
  assert.equal(institutionNameFrom({ institution: { name: '  ' } }), undefined);
  assert.equal(institutionNameFrom({ institution: null }), undefined);
  assert.equal(institutionNameFrom({}), undefined);
  assert.equal(institutionNameFrom(null), undefined);
});

test('a return from a bank is recognised by Plaid\'s oauth_state_id', () => {
  assert.equal(isOAuthReturn('?oauth_state_id=abc-123'), true);
  assert.equal(isOAuthReturn('?x=1&oauth_state_id=abc-123'), true);
  assert.equal(isOAuthReturn(''), false);
  assert.equal(isOAuthReturn('?other=1'), false);
});

test('a saved link session comes back only if it is whole', () => {
  const session = { linkToken: 'link-sandbox-sample', reconnect: false };
  assert.deepEqual(parseLinkSession(JSON.stringify(session)), session);
  assert.deepEqual(parseLinkSession(JSON.stringify({ ...session, reconnect: true })), { ...session, reconnect: true });
  for (const raw of [null, '', 'nope', 'null', '{}', JSON.stringify({ linkToken: '', reconnect: false }),
    JSON.stringify({ linkToken: 'x' }), JSON.stringify({ linkToken: 1, reconnect: false })]) {
    assert.equal(parseLinkSession(raw), null, String(raw));
  }
});

test('a Plaid exit error becomes one line, and a plain close says nothing', () => {
  assert.equal(
    linkErrorMessage({ error_code: 'INVALID_LINK_TOKEN', error_message: 'invalid link_token', display_message: 'Try again.' }),
    "Plaid couldn't open: Try again. (INVALID_LINK_TOKEN)"
  );
  assert.equal(
    linkErrorMessage({ error_code: 'INVALID_LINK_TOKEN', error_message: 'invalid link_token', display_message: null }),
    "Plaid couldn't open: invalid link_token (INVALID_LINK_TOKEN)"
  );
  assert.equal(linkErrorMessage({ error_code: 'X' }), "Plaid couldn't open: unknown problem (X)");
  assert.equal(linkErrorMessage(null), null);
  assert.equal(linkErrorMessage(undefined), null);
  assert.equal(linkErrorMessage({}), null);
});
