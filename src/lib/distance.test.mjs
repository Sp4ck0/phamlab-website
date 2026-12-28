// Synthetic-only checks for distances and which tiles get one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceMeters, formatDistance } from './distance.ts';
import { currentAndNext, distanceChips, stopsOf } from './distanceChips.ts';

test('distance between two points, and how it reads in each unit', () => {
  // One degree of latitude is about 111.2 km.
  assert.equal(Math.round(distanceMeters({ lat: 0, lng: 0 }, { lat: 1, lng: 0 }) / 100), 1112);
  assert.equal(formatDistance(0, 'mi'), '0 ft');
  assert.equal(formatDistance(100, 'mi'), '330 ft');
  assert.equal(formatDistance(1931, 'mi'), '1.2 mi');
  assert.equal(formatDistance(40_000, 'mi'), '25 mi');
  assert.equal(formatDistance(94, 'km'), '90 m');
  assert.equal(formatDistance(999, 'km'), '1.0 km');
  assert.equal(formatDistance(3400, 'km'), '3.4 km');
  assert.equal(formatDistance(1_234_000, 'km'), '1,234 km');
});

const place = (n) => ({ name: `Synthetic ${n}`, placeId: `p${n}` });
const spots = { p1: { lat: 0, lng: 0 }, p2: { lat: 0.01, lng: 0 }, p3: { lat: 0.03, lng: 0 } };
const locate = (p) => spots[p.placeId];
const stop = (key, n) => ({ key, place: place(n) });
const metres = (chips) => Object.fromEntries([...chips].map(([k, c]) => [k, [c.fromYou ? 'you' : 'previous', Math.round(c.meters / 100)]]));

test('each place is measured from the one before, skipping any that cannot be located', () => {
  const chips = distanceChips([stop('a', 1), stop('b', 9), stop('c', 2), stop('d', 3)], locate, null, []);
  assert.deepEqual(metres(chips), { c: ['previous', 11], d: ['previous', 22] });
});

test('nothing is measured across a transport leg', () => {
  const chips = distanceChips([stop('a', 1), { key: 't', leg: true }, stop('b', 2), stop('c', 3)], locate, null, []);
  assert.deepEqual(metres(chips), { c: ['previous', 22] });
});

test('a proposal is measured from the plan, and nothing is measured from it', () => {
  const chips = distanceChips([stop('a', 1), { ...stop('p', 3), proposal: true }, { ...stop('q', 2), proposal: true }, stop('b', 2)], locate, null, []);
  assert.deepEqual(metres(chips), { p: ['previous', 33], q: ['previous', 11], b: ['previous', 11] });
});

test('the current and next tiles are measured from you once your position is known', () => {
  const stops = [stop('a', 1), stop('b', 2), stop('c', 3)];
  assert.deepEqual(metres(distanceChips(stops, locate, spots.p1, ['a', 'b'])), { a: ['you', 0], b: ['you', 11], c: ['previous', 22] });
  assert.deepEqual(metres(distanceChips(stops, locate, null, ['a', 'b'])), { b: ['previous', 11], c: ['previous', 22] });
});

test('current and next follow the now marker', () => {
  const spans = [{ key: 'c', start: 900, end: 960 }, { key: 'a', start: 600, end: 660 }, { key: 'b', start: 720, end: 780 }];
  assert.deepEqual(currentAndNext({ kind: 'during', key: 'a' }, spans), ['a', 'b']);
  assert.deepEqual(currentAndNext({ kind: 'during', key: 'c' }, spans), ['c']);
  assert.deepEqual(currentAndNext({ kind: 'between', beforeKey: 'b' }, spans), ['b']);
  assert.deepEqual(currentAndNext({ kind: 'after', afterKey: 'c' }, spans), []);
  assert.deepEqual(currentAndNext(null, spans), []);
});

test('stops come from activities and proposed activities; planned transport is a leg and removed rows are left out', () => {
  const entries = [
    { kind: 'transport', key: 't', change: { state: 'same', item: {} } },
    { kind: 'activity', key: 'act:0', row: { state: 'same', item: { text: 'x', places: [{ name: 'Name only' }, place(2)] } } },
    { kind: 'activity', key: 'act:1', row: { state: 'same', item: 'plain, no place' } },
    { kind: 'activity', key: 'gone:act:2', row: { state: 'gone', item: { text: 'y', places: [place(3)] } } },
    { kind: 'item', key: 'item:1', item: { id: '1', task: { places: [place(3)] } } },
    { kind: 'item', key: 'item:2', item: { id: '2', task: { proposes: { type: 'transport' } } } },
    { kind: 'plan', key: 'plan' },
  ];
  assert.deepEqual(stopsOf(entries).map((s) => [s.key, s.leg ? 'leg' : s.place.placeId]), [['t', 'leg'], ['act:0', 'p2'], ['item:1', 'p3']]);
  assert.deepEqual(stopsOf(entries).filter((s) => s.proposal).map((s) => s.key), ['item:1']);
});

test('hotels, planned or proposed, get no distance and nothing is measured from them', () => {
  const hotel = (n) => ({ name: `Synthetic Inn ${n}`, placeId: `p${n}` });
  const entries = [
    { kind: 'hotel', key: 'h1', change: { state: 'same', item: hotel(1) } },
    { kind: 'hotel', key: 'h2', change: { state: 'same', item: hotel(2) } },
    { kind: 'item', key: 'item:h', item: { id: 'h', task: { places: [place(3)], proposes: { type: 'hotel', entry: hotel(3) } } } },
    { kind: 'activity', key: 'act:0', row: { state: 'same', item: { text: 'x', places: [place(2)] } } },
    { kind: 'activity', key: 'act:1', row: { state: 'same', item: { text: 'y', places: [place(3)] } } },
  ];
  assert.deepEqual(metres(distanceChips(stopsOf(entries), locate, null, [])), { 'act:1': ['previous', 22] });
});
