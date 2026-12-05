// The site and the backend each work some things out for themselves. If they
// disagree nothing errors: ticks stop matching their tiles and "Missing details"
// goes quiet. These run both sides on the same made-up data. The backend is the
// checkout that src/_generated points into.
import assert from 'node:assert/strict';
import { realpathSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { bookingKey } from './tasks.ts';
import { missingTransportFields } from './tbd.ts';
import { flightId, resolveDays } from './tripLogic.ts';

const generated = realpathSync(fileURLToPath(new URL('../_generated', import.meta.url)));
const backend = (file) => import(pathToFileURL(path.resolve(generated, '..', file)).href);
const tasks = await backend('travel/tasks.ts');
const rules = await backend('travel/rules.ts');

const flight = { who: ['b', 'a'], route: 'Synthetic A → Synthetic B', status: 'booked', segments: [{ from: 'A', to: 'B' }] };
const hotel = { who: 'all', name: 'Synthetic Inn', status: 'needed' };
const day = (date, over) => ({ date, city: 'Synthetic City', country: 'JP', flights: [], hotels: 'same', acts: [], ...over });
const days = [day('2040-01-01', { flights: [flight], hotels: [hotel] }), day('2040-01-02', {}), day('2040-01-03', { hotels: [] })];

test('every booking key the site builds is one the backend knows, carried nights included', () => {
  const known = tasks.validTaskKeys({ days });
  const site = resolveDays({ days });
  assert.equal(site[1].hotels.length, 1); // carried
  for (const d of site) {
    for (const h of d.hotels) assert.ok(known.has(bookingKey(h.src)), bookingKey(h.src));
    for (const f of d.flights) {
      assert.equal(bookingKey(flightId(d.date, f)), tasks.flightKey(d.date, f));
      assert.equal(`details:${flightId(d.date, f)}`, tasks.detailsKey(d.date, f));
    }
  }
  assert.equal(site[0].hotels[0].src, site[1].hotels[0].src);
  assert.equal(tasks.itemKey('synthetic'), 'item:synthetic'); // the site writes `item:` keys by hand
});

test('both sides name the same missing transport details', () => {
  const hop = { from: 'A', to: 'B', airline: 'XX', number: '1', depart: '2040-01-01T09:00', arrive: '2040-01-01T10:00' };
  const cases = [
    {},
    { segments: [] },
    { segments: [hop] },
    { segments: [{ ...hop, airline: undefined, number: undefined, depart: '2040-01-01' }] },
    { mode: 'train', segments: [{ from: 'A' }] },
    { segments: [{ ...hop, mode: 'ferry', carrier: undefined, to: undefined, arrive: undefined }] },
  ];
  for (const c of cases) assert.deepEqual(missingTransportFields(c), rules.missingTransportFields(c));
});
