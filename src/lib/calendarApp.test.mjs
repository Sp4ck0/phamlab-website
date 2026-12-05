// Synthetic-only checks for the Apple Calendar form of the calendar links.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allDayUrl, appleCalendarUrl, timedUrl } from './calendar.ts';
import { calendarLink } from './calendarApp.ts';

const params = (url) => new URL(url, 'http://x').searchParams;

test('wall times in the event zone become UTC, with the same text', () => {
  const google = timedUrl({ title: '🍜 Synthetic', date: '2040-01-02', start: { h: 19, m: 0 }, tz: 'Asia/Tokyo', defaultMinutes: 90, location: 'Somewhere, JP', details: 'Day 1' });
  const apple = appleCalendarUrl(google);
  assert.match(apple, /\/calendar\.ics\?/);
  assert.deepEqual(Object.fromEntries(params(apple)), { text: '🍜 Synthetic', dates: '20400102T100000Z/20400102T113000Z', location: 'Somewhere, JP', details: 'Day 1' });
});

test('a flight across zones and an all-day stay keep their dates', () => {
  const flight = timedUrl({ title: 'F', date: '2040-01-02', start: { h: 10, m: 0 }, tz: 'America/Los_Angeles', end: { h: 14, m: 0 }, endDayOffset: 1, endTz: 'Asia/Taipei', defaultMinutes: 60 });
  assert.equal(params(appleCalendarUrl(flight)).get('dates'), params(flight).get('dates'));
  const stay = allDayUrl({ title: 'Stay', startDate: '2040-01-02', endDate: '2040-01-04' });
  assert.equal(params(appleCalendarUrl(stay)).get('dates'), '20400102/20400105');
});

test('Google opens a new tab as before; Apple stays on this one', () => {
  const google = allDayUrl({ title: 'T', startDate: '2040-01-02', endDate: '2040-01-02' });
  assert.deepEqual(calendarLink(google, 'google'), { href: google, sameTab: false });
  assert.deepEqual(calendarLink(google, 'apple'), { href: appleCalendarUrl(google), sameTab: true });
});
