// What printing and copying an itinerary say about an activity. Made-up data only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildItinerary } from './itinerary.ts';

test('an activity keeps its description and says who it is for when it is not everyone', () => {
  const data = {
    title: 'Synthetic', kicker: 'k', dateRangeLabel: 'd', citiesLabel: 'c',
    groups: [{ id: 'a', name: 'Group A', color: '#000' }, { id: 'b', name: 'Group B', color: '#111' }],
    days: [{
      date: '2040-01-02', city: 'Synthetic City', country: 'JP', flights: [], hotels: [],
      acts: [{ text: 'Synthetic walk', description: 'Meet at the synthetic gate', who: 'b' }, { text: 'Synthetic lunch' }],
    }],
  };
  const [walk, lunch] = buildItinerary(data).days[0].rows.find((r) => r.label === 'Plan').items;
  assert.deepEqual(walk.lines, ['Meet at the synthetic gate']);
  assert.equal(walk.who, 'Group B');
  assert.equal(lunch.lines, undefined);
  assert.equal(lunch.who, undefined);
});
