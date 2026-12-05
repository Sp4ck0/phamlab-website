import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDate } from './datingDate.ts';

const persona = { id: 'p', name: 'Sam', age: 30, blurb: 'b' };
const messages = [{ role: 'assistant', content: 'hi' }];

test('a saved date comes back as it was', () => {
  const date = { persona, messages, report: null };
  assert.deepEqual(parseDate(JSON.stringify(date)), date);
});

test('anything that is not a date is ignored', () => {
  for (const raw of [null, '', 'nope', 'null', '{}', JSON.stringify({ persona, messages: [] }),
    JSON.stringify({ persona, messages: [{ role: 'system', content: 'x' }] })]) {
    assert.equal(parseDate(raw), null, String(raw));
  }
});

test('a broken report is dropped, the conversation kept', () => {
  const got = parseDate(JSON.stringify({ persona, messages, report: { summary: 'x' } }));
  assert.deepEqual(got, { persona, messages, report: null });
});
