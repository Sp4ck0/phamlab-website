// Synthetic-only checks for lib/bookingSite.ts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bookingSite } from './bookingSite.ts';

test('a known booking site shows its name and a logo looked up by domain only', () => {
  const s = bookingSite('https://www.booking.com/hotel/xx/synthetic.html?aid=SECRET&label=SECRET');
  assert.equal(s.name, 'Booking.com');
  assert.equal(s.iconUrl, 'https://www.google.com/s2/favicons?domain=booking.com&sz=32');
  assert.ok(!s.iconUrl.includes('SECRET'));
  assert.equal(bookingSite('https://secure.expedia.co.uk/x').name, 'Expedia');
  assert.equal(bookingSite('https://www.united.com/manage').name, 'United');
});

test('an unknown site shows its host; a look-alike of a known name is not mistaken for it', () => {
  assert.equal(bookingSite('https://www.synthetic-inn.example/reservation/1').name, 'synthetic-inn.example');
  assert.equal(bookingSite('https://notbooking.com/x').name, 'notbooking.com');
  assert.equal(bookingSite('https://booking.com.evil.example/x').name, 'booking.com.evil.example');
});

test('only an https link counts', () => {
  for (const bad of [undefined, '', 'http://booking.com', 'javascript:alert(1)', 'booking.com', 'not a link']) assert.equal(bookingSite(bad), null, String(bad));
});
