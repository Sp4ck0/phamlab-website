// Follow AI edits acts only on signals that arrive while the page is open: the AI's marks and
// jumps are never replayed after a reload.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activityFocus, activityGlow, bubblePosition, GLOW_AFTER_MS, GLOW_MAX_MS, loadShowAiActivity, newSignal, READ_SWEEP_MS, readGlowUntil } from './followAi.ts';

test('the first signal after a page load is only a baseline, so a reload does not bring marks back', () => {
  assert.deepEqual(newSignal(undefined, 'n1'), { seen: 'n1', act: false });
  assert.deepEqual(newSignal(undefined, null), { seen: null, act: false });
});

test('a new signal is acted on once; the same one again is not', () => {
  assert.deepEqual(newSignal('n1', 'n2'), { seen: 'n2', act: true });
  assert.deepEqual(newSignal('n2', 'n2'), { seen: 'n2', act: false });
  assert.deepEqual(newSignal(null, 'n1'), { seen: 'n1', act: true });
});

test('no signal changes nothing, so the last one is not replayed when it comes back', () => {
  assert.deepEqual(newSignal('n1', null), { seen: 'n1', act: false });
  assert.deepEqual(newSignal('n1', 'n1'), { seen: 'n1', act: false });
});

test('the AI button glows for a call that starts or ends while the page is open, never for one from before', () => {
  const running = { startedAt: 100, endedAt: null };
  const ended = { startedAt: 100, endedAt: 150 };
  assert.deepEqual(activityGlow(undefined, running, 1000), { seen: '100:null', glowUntil: null });
  assert.deepEqual(activityGlow('none', running, 1000), { seen: '100:null', glowUntil: 1000 + GLOW_MAX_MS });
  assert.deepEqual(activityGlow('100:null', ended, 2000), { seen: '100:150', glowUntil: 2000 + GLOW_AFTER_MS });
  assert.deepEqual(activityGlow('100:150', ended, 3000), { seen: '100:150', glowUntil: null });
  assert.deepEqual(activityGlow('100:150', null, 3000), { seen: 'none', glowUntil: null });
});

test('the thinking bubble is on unless this browser turned it off', () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null };
  assert.equal(loadShowAiActivity(), true);
  store.set('phamlab.showAiActivity', '0');
  assert.equal(loadShowAiActivity(), false);
  delete globalThis.localStorage;
});

test('the thinking bubble sits under the button, on the side that keeps it on screen', () => {
  // Side menu: the button is on the left half, so the bubble grows rightwards.
  assert.deepEqual(bubblePosition({ left: 160, right: 192, bottom: 62, width: 32 }, 1200), { top: 70, left: 160 });
  // Phone top bar: the button is on the right, so the bubble grows leftwards.
  assert.deepEqual(bubblePosition({ left: 290, right: 330, bottom: 48, width: 40 }, 390), { top: 56, right: 60 });
  // The header that isn't on screen has no size, and gets no bubble.
  assert.equal(bubblePosition({ left: 0, right: 0, bottom: 0, width: 0 }, 390), null);
});

test('the reading glow lasts at least two sweeps and always ends between sweeps', () => {
  assert.equal(readGlowUntil(1000, 1000), 1000 + 2 * READ_SWEEP_MS);
  // Another read partway through extends it, still to a whole number of sweeps.
  assert.equal(readGlowUntil(1000, 1000 + READ_SWEEP_MS / 2), 1000 + 3 * READ_SWEEP_MS);
});

test('turning following on from the button goes where the AI is working, afresh each tap', () => {
  const activity = { startedAt: 100, endedAt: null, slug: 'a-trip', target: { kind: 'day', date: '2030-01-02' } };
  assert.deepEqual(activityFocus(activity, 5), { slug: 'a-trip', target: activity.target, nonce: 'activity:100:5' });
  assert.notEqual(activityFocus(activity, 6).nonce, activityFocus(activity, 5).nonce);
  // Nowhere in particular, an older backend, or no call at all: nothing to go to.
  assert.equal(activityFocus({ startedAt: 100, endedAt: null, slug: null, target: null }, 5), null);
  assert.equal(activityFocus({ startedAt: 100, endedAt: null }, 5), null);
  assert.equal(activityFocus(null, 5), null);
  assert.equal(activityFocus(undefined, 5), null);
});
