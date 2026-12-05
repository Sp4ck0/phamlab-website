// "Today" is the viewer's own calendar date, never the UTC one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { todayISO } from './dueDates.ts';

test('today is the local date on both sides of UTC midnight', () => {
  const was = process.env.TZ;
  try {
    process.env.TZ = 'Asia/Tokyo';
    assert.equal(todayISO(new Date('2040-03-01T20:00:00Z')), '2040-03-02'); // already tomorrow there
    process.env.TZ = 'America/Los_Angeles';
    assert.equal(todayISO(new Date('2040-03-02T02:00:00Z')), '2040-03-01'); // still yesterday there
  } finally {
    if (was === undefined) delete process.env.TZ;
    else process.env.TZ = was;
  }
});
