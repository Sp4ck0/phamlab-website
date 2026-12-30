// Synthetic-only checks for the day timeline's ordering: hotels first, then untimed
// transport, then activities in stored order, with timed transport slotted among them.
// On a day with transport, hotels checked into today follow the last of it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildTimeline, departureTime, timelineConflicts, timelineSpans } from './timeline.ts';

const DATE = '2040-01-10';
const same = (item) => ({ item, state: 'same' });
const hotel = (name, extra = {}) => same({ name, srcs: [`${DATE}|h|${name}|a`], checkIn: true, checkOut: false, statuses: ['booked'], who: ['a'], ...extra });
const flight = (id, depart, extra = {}) =>
  same({ route: id, ids: [`${DATE}|f|${id}|a`], statuses: ['booked'], who: ['a'], segments: depart === undefined ? undefined : [{ depart }], ...extra });
const acts = (...list) => list.map((item, ai) => ({ item, state: 'same', ai }));
const build = (input) => buildTimeline({ date: DATE, hotels: [], flights: [], acts: [], gaps: [], tour: false, ...input });
const keys = (entries) => entries.map((e) => e.key);

test('departureTime only counts a time on this day', () => {
  assert.equal(departureTime({ segments: [{ depart: `${DATE}T09:30` }] }, DATE), '09:30');
  assert.equal(departureTime({ segments: [{ depart: DATE }] }, DATE), undefined); // a bare day: no time known
  assert.equal(departureTime({ segments: [{ depart: '2040-01-11T09:30' }] }, DATE), undefined); // another day
  assert.equal(departureTime({ legs: [{ time: '09:30' }] }, DATE), undefined); // legacy free text
  assert.equal(departureTime({}, DATE), undefined);
});

test('with transport, the hotel being left goes above it and the one checked into below', () => {
  const stay = hotel('Stay A', { checkIn: false, checkOut: true });
  const incoming = hotel('Stay B');
  const out = build({ hotels: [incoming, stay], flights: [flight('F1')], acts: acts({ text: 'x' }) });
  assert.deepEqual(keys(out), [stay.item.srcs[0], `${DATE}|f|F1|a`, incoming.item.srcs[0], 'act:0']);
});

test('a travel day reads check-outs, staying on, transport in time order, then check-ins', () => {
  const out1 = hotel('Out 1', { checkIn: false, checkOut: true });
  const out2 = hotel('Out 2', { checkIn: false, checkOut: true });
  const on = hotel('On', { checkIn: false, checkOut: false });
  const incoming = hotel('In');
  const out = build({ hotels: [incoming, out1, on, out2], flights: [flight('Late', `${DATE}T10:15`), flight('Early', `${DATE}T10:00`)] });
  assert.deepEqual(keys(out), [out1.item.srcs[0], out2.item.srcs[0], on.item.srcs[0], `${DATE}|f|Early|a`, `${DATE}|f|Late|a`, incoming.item.srcs[0]]);
});

test('check-ins follow the last transport, between the activities around it', () => {
  const incoming = hotel('In');
  const out = build({
    hotels: [incoming],
    flights: [flight('F1', `${DATE}T11:00`)],
    acts: acts({ time: '09:00', text: 'a' }, { time: '19:00', text: 'b' }),
  });
  assert.deepEqual(keys(out), ['act:0', `${DATE}|f|F1|a`, incoming.item.srcs[0], 'act:1']);
});

test('with no transport, a check-in stays at the top of the day', () => {
  const stay = hotel('Stay A', { checkIn: false, checkOut: true });
  const incoming = hotel('Stay B');
  const out = build({ hotels: [incoming, stay], acts: acts({ text: 'x' }) });
  assert.deepEqual(keys(out), [stay.item.srcs[0], incoming.item.srcs[0], 'act:0']);
});

test('a hotel stayed in last night goes above the one checked into today, even if it is also listed tomorrow', () => {
  const old = hotel('Old', { checkIn: false, checkOut: false });
  const incoming = hotel('New');
  const out = build({ hotels: [incoming, old] });
  assert.deepEqual(keys(out), [old.item.srcs[0], incoming.item.srcs[0]]);
});

test('a day with no times keeps today\'s order: transport, then activities, in data order', () => {
  const out = build({ flights: [flight('F1'), flight('F2')], acts: acts('plain', { text: 'b' }, { text: 'c' }) });
  assert.deepEqual(keys(out), [`${DATE}|f|F1|a`, `${DATE}|f|F2|a`, 'act:0', 'act:1', 'act:2']);
});

test('untimed activities never move, even next to timed ones', () => {
  const out = build({ acts: acts({ time: '09:00', text: 'a' }, 'untimed one', { time: '12:00', text: 'b' }, 'untimed two') });
  assert.deepEqual(keys(out), ['act:0', 'act:1', 'act:2', 'act:3']);
});

test('timed transport slots in before the first activity that starts later', () => {
  const out = build({
    flights: [flight('F1', `${DATE}T11:00`)],
    acts: acts({ time: '09:00', text: 'a' }, { time: '13:00', text: 'b' }),
  });
  assert.deepEqual(keys(out), ['act:0', `${DATE}|f|F1|a`, 'act:1']);
  assert.equal(out[1].time, '11:00');
});

test('timed transport after the last timed activity goes before trailing untimed ones', () => {
  const out = build({
    flights: [flight('F1', `${DATE}T20:00`)],
    acts: acts({ time: '09:00', text: 'a' }, 'untimed'),
  });
  assert.deepEqual(keys(out), ['act:0', `${DATE}|f|F1|a`, 'act:1']);
});

test('an equal time sorts the transport after the activity', () => {
  const out = build({ flights: [flight('F1', `${DATE}T13:00`)], acts: acts({ time: '13:00', text: 'a' }, { time: '15:00', text: 'b' }) });
  assert.deepEqual(keys(out), ['act:0', `${DATE}|f|F1|a`, 'act:1']);
});

test('timed transport with no timed activity closes the transport block, after untimed transport', () => {
  const out = build({
    flights: [flight('Late', `${DATE}T18:00`), flight('Open'), flight('Early', `${DATE}T08:00`)],
    acts: acts('plain'),
  });
  assert.deepEqual(keys(out), [`${DATE}|f|Open|a`, `${DATE}|f|Early|a`, `${DATE}|f|Late|a`, 'act:0']);
});

test('transport departing on another day, or with only a legacy time, is untimed and stays put', () => {
  const out = build({
    flights: [flight('Next', '2040-01-11T07:00'), flight('Legacy', undefined, { legs: [{ route: 'x', time: '07:00' }] })],
    acts: acts({ time: '09:00', text: 'a' }),
  });
  assert.deepEqual(keys(out), [`${DATE}|f|Next|a`, `${DATE}|f|Legacy|a`, 'act:0']);
});

test('placeholders and the tour close the day', () => {
  const out = build({ acts: acts({ text: 'a' }), gaps: [{ key: 'transport:x' }], tour: true });
  assert.deepEqual(keys(out), ['act:0', 'gap:transport:x', 'tour']);
});

test('a removed ghost keeps its place but has no element id, and its key cannot clash', () => {
  const gone = { item: { name: 'Old', srcs: [`${DATE}|h|Old|a`], checkIn: true, checkOut: false }, state: 'gone' };
  const out = build({ hotels: [gone, hotel('New')], acts: [{ item: { text: 'old' }, state: 'gone', ai: -1 }, ...acts({ text: 'new' })] });
  assert.equal(out[0].domKey, undefined);
  assert.equal(out[0].key, 'gone:hotel:0');
  const ghostAct = out.find((e) => e.key.startsWith('gone:act'));
  assert.equal(ghostAct.domKey, undefined);
  assert.equal(new Set(keys(out)).size, out.length);
});

test('spans: activities by their window, transport from departure to arrival, untimed and ghosts left out', () => {
  const dayActs = [{ tag: 'Food', time: '09:00', text: 'a' }, 'untimed'];
  const out = build({
    flights: [
      flight('Ferry', `${DATE}T11:00`, { segments: [{ depart: `${DATE}T11:00`, arrive: `${DATE}T11:45` }] }),
      flight('Night', `${DATE}T22:00`, { segments: [{ depart: `${DATE}T22:00`, arrive: '2040-01-11T06:00' }] }),
      flight('Open', `${DATE}T20:00`),
      flight('Untimed'),
    ],
    acts: acts(...dayActs),
  });
  const spans = timelineSpans(out, { date: DATE, acts: dayActs });
  assert.deepEqual(spans.map((s) => [s.key, s.start, s.end]), [
    ['act:0', 540, 630], // Food: 90 minutes
    [`${DATE}|f|Ferry|a`, 660, 705],
    [`${DATE}|f|Open|a`, 1200, 1200], // no arrival: a moment
    [`${DATE}|f|Night|a`, 1320, 1440], // lands tomorrow: to the end of today
  ]);
});

test('spans: a timed proposed item is a moment; an untimed one is left out', () => {
  const dayActs = [{ tag: 'Food', time: '17:00', text: 'a' }];
  const items = [{ id: 'am', time: '09:00' }, { id: 'pm', time: '15:00' }, { id: 'open' }];
  const out = build({ acts: acts(...dayActs), items });
  const spans = timelineSpans(out, { date: DATE, acts: dayActs });
  assert.deepEqual(spans.map((s) => [s.key, s.start, s.end]), [
    ['item:am', 540, 540],
    ['item:pm', 900, 900],
    ['act:0', 1020, 1110],
  ]);
});

test('spans: with no timed activity, proposals and transport share one time order and the spans match it', () => {
  const items = [{ id: 'pm', time: '15:00' }, { id: 'am', time: '09:00' }];
  const out = build({ flights: [flight('Late', `${DATE}T17:00`, { segments: [{ depart: `${DATE}T17:00`, arrive: `${DATE}T18:00` }] })], items });
  assert.deepEqual(keys(out), ['item:am', 'item:pm', `${DATE}|f|Late|a`]);
  const spans = timelineSpans(out, { date: DATE, acts: [] });
  assert.deepEqual(spans.map((s) => [s.key, s.start, s.end]), [['item:am', 540, 540], ['item:pm', 900, 900], [`${DATE}|f|Late|a`, 1020, 1080]]);
});

test('to-dos and proposedItems: a timed one slots in by time like transport; untimed ones follow the activities', () => {
  const items = [{ id: 'late', time: '21:00' }, { id: 'open' }, { id: 'noon', time: '12:00' }];
  const out = build({ flights: [flight('F1', `${DATE}T12:00`)], acts: acts({ time: '09:00', text: 'a' }, { time: '15:00', text: 'b' }, 'untimed'), items, tour: true });
  assert.deepEqual(keys(out), ['act:0', `${DATE}|f|F1|a`, 'item:noon', 'act:1', 'item:late', 'act:2', 'item:open', 'tour']);
  assert.equal(out.find((e) => e.key === 'item:noon').time, '12:00');
  // With no timed activity, timed items still come in time order, ahead of the untimed activities.
  const flat = build({ acts: acts('plain'), items: [{ id: 'b', time: '18:00' }, { id: 'a', time: '08:00' }, { id: 'c' }] });
  assert.deepEqual(keys(flat), ['item:a', 'item:b', 'act:0', 'item:c']);
});

test('a day with nothing planned gets a placeholder where the activities would be: after transport, before untimed items', () => {
  const out = build({ hotels: [hotel('Stay')], flights: [flight('F1')], items: [{ id: 'later' }], plan: true, tour: true });
  assert.deepEqual(keys(out), [`${DATE}|f|F1|a`, `${DATE}|h|Stay|a`, 'plan', 'item:later', 'tour']);
});

test('all-day activities come right after the hotels, before untimed transport, in data order', () => {
  const stay = hotel('Stay A', { checkIn: false });
  const out = build({ hotels: [stay], flights: [flight('F1')], acts: acts({ time: '09:00', text: 'a' }, { allDay: true, text: 'whole' }, 'untimed', { allDay: true, text: 'fest' }) });
  assert.deepEqual(keys(out), [stay.item.srcs[0], 'act:1', 'act:3', `${DATE}|f|F1|a`, 'act:0', 'act:2']);
});


const proposal = (id, time, task = {}) => ({ id, time, task: { done: false, ...task } });
// Each clashing key's others; a likely-only clash is marked with a trailing "?".
const clashes = (input, groups = []) => Object.fromEntries(
  [...timelineConflicts(build(input), { date: DATE, acts: (input.acts ?? []).map((r) => r.item) }, groups)]
    .map(([key, others]) => [key, others.map((o) => o.key + (o.maybe ? '?' : ''))]),
);

test('a proposal at the same time as an activity flags both', () => {
  assert.deepEqual(clashes({ acts: acts({ text: 'x', time: '13:00' }), items: [proposal('p', '13:00')] }), { 'item:p': ['act:0'], 'act:0': ['item:p'] });
});

test('inside an end time or a ride clashes, up to but not at its end', () => {
  const withEnd = { acts: acts({ text: 'x', time: '13:00', endTime: '15:00' }) };
  assert.deepEqual(clashes({ ...withEnd, items: [proposal('p', '14:00')] })['item:p'], ['act:0']);
  assert.deepEqual(clashes({ ...withEnd, items: [proposal('p', '15:00')] }), {});
  const ride = { flights: [flight('F1', `${DATE}T09:00`, { segments: [{ depart: `${DATE}T09:00`, arrive: `${DATE}T11:00` }] })] };
  assert.deepEqual(clashes({ ...ride, items: [proposal('p', '10:00')] })['item:p'], [`${DATE}|f|F1|a`]);
});

test('an end time earlier than the start runs into the next day', () => {
  const late = { acts: acts({ text: 'x', time: '23:00', endTime: '01:00' }) };
  assert.deepEqual(clashes({ ...late, items: [proposal('p', '23:30')] }), { 'item:p': ['act:0'], 'act:0': ['item:p'] }); // known end: not a maybe
  assert.deepEqual(clashes({ ...late, items: [proposal('p', '22:00')] }), {});
  const day = { date: DATE, acts: late.acts.map((r) => r.item) };
  assert.equal(timelineSpans(build(late), day)[0].end, 25 * 60);
});

test('with no end time, starting inside the guessed length is a maybe', () => {
  const lunch = { acts: acts({ text: 'x', time: '13:00', tag: 'Food' }) };
  assert.deepEqual(clashes({ ...lunch, items: [proposal('p', '13:30')] }), { 'item:p': ['act:0?'], 'act:0': ['item:p?'] });
  assert.deepEqual(clashes({ ...lunch, items: [proposal('p', '14:30')] }), {}); // a meal is guessed at 90 minutes
  const untagged = { acts: acts({ text: 'x', time: '13:00' }) };
  assert.deepEqual(clashes({ ...untagged, items: [proposal('p', '13:59')] })['item:p'], ['act:0?']);
  assert.deepEqual(clashes({ ...untagged, items: [proposal('p', '14:00')] }), {});
});

test('the guess stops at the next timed activity, and an end time replaces it', () => {
  const next = acts({ text: 'x', time: '13:00', tag: 'Food' }, { text: 'y', time: '13:45', endTime: '14:00' });
  assert.deepEqual(clashes({ acts: next, items: [proposal('p', '13:50')] })['item:p'], ['act:1']);
  const short = acts({ text: 'x', time: '13:00', endTime: '13:15', tag: 'Food' });
  assert.deepEqual(clashes({ acts: short, items: [proposal('p', '13:30')] }), {});
});

test('all-day and removed entries never clash', () => {
  assert.deepEqual(clashes({ acts: acts({ text: 'x', time: '13:00', allDay: true }), items: [proposal('p', '13:00')] }), {});
  const gone = [{ item: { text: 'x', time: '13:00' }, state: 'gone', ai: -1 }];
  assert.deepEqual(clashes({ acts: gone, items: [proposal('p', '13:00')] }), {});
});

test('proposals do not clash with each other, and settled ones not at all', () => {
  assert.deepEqual(clashes({ items: [proposal('p', '13:00'), proposal('q', '13:00')] }), {});
  const planned = { acts: acts({ text: 'x', time: '13:00' }) };
  for (const task of [{ outcome: 'dropped' }, { outcome: 'chosen' }, { done: true }])
    assert.deepEqual(clashes({ ...planned, items: [proposal('p', '13:00', task)] }), {});
});

const people = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }];
const clashing = (planned, task) => 'item:p' in clashes({ ...planned, items: [proposal('p', '13:00', task)] }, people);
const activity = (who) => ({ acts: acts({ text: 'x', time: '13:00', who }) });
const draft = (who) => ({ type: 'activity', entry: { text: 'y', who } });

test('entirely different people do not clash; one person in common does', () => {
  assert.equal(clashing(activity('a'), { who: 'b' }), false);
  assert.equal(clashing(activity(['a', 'b']), { who: ['b', 'c'] }), true);
});

test('either side being for everyone still clashes', () => {
  assert.equal(clashing(activity('a'), {}), true);
  assert.equal(clashing(activity(undefined), { who: 'b' }), true);
  assert.equal(clashing(activity('a'), { who: 'all' }), true);
  assert.equal(clashing({ acts: acts({ text: 'x', time: '13:00' }) }, { who: 'b' }), true);
});

test('who the draft entry names wins over who the proposal is for', () => {
  assert.equal(clashing(activity('a'), { who: 'a', proposes: draft('b') }), false);
  assert.equal(clashing(activity('a'), { who: 'b', proposes: draft('a') }), true);
  assert.equal(clashing(activity('a'), { who: 'b', proposes: draft(undefined) }), false);
});

test('transport counts everyone on its merged rows', () => {
  const ride = { flights: [flight('F1', `${DATE}T13:00`, { who: ['a', 'b'] })] };
  assert.equal(clashing(ride, { who: 'c' }), false);
  assert.equal(clashing(ride, { who: 'b' }), true);
});
