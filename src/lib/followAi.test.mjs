// Follow AI edits acts only on signals that arrive while the page is open: the AI's marks and
// jumps are never replayed after a reload.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activityFocus, activityGlowUntil, activityKey, bubblePosition, GLOW_AFTER_MS, GLOW_MAX_MS, loadFollowAi, loadFollowAiReads, loadShowAiActivity, newSignal, READ_SWEEP_MS, readGlowUntil, saveFollowAi, saveFollowAiReads, saveShowAiActivity } from './followAi.ts';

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

test('a call starting and ending are each a new signal; a running one glows until it ends', () => {
  const running = { startedAt: 100, endedAt: null };
  const ended = { startedAt: 100, endedAt: 150 };
  assert.notEqual(activityKey(running), activityKey(ended));
  assert.equal(activityGlowUntil(running, 1000), 1000 + GLOW_MAX_MS);
  assert.equal(activityGlowUntil(ended, 2000), 2000 + GLOW_AFTER_MS);
});

test('each switch keeps its own key and default, and stores only the other choice', () => {
  const store = new Map();
  globalThis.window = new EventTarget();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  const switches = [
    ['phamlab.followAi', false, '1', loadFollowAi, saveFollowAi],
    ['phamlab.followAiReads', false, '1', loadFollowAiReads, saveFollowAiReads],
    // The thinking bubble is on unless this browser turned it off.
    ['phamlab.showAiActivity', true, '0', loadShowAiActivity, saveShowAiActivity],
  ];
  for (const [key, byDefault, stored, load, save] of switches) {
    assert.equal(load(), byDefault, key);
    save(!byDefault);
    assert.equal(store.get(key), stored, key);
    assert.equal(load(), !byDefault, key);
    save(byDefault);
    assert.equal(store.has(key), false, key);
  }
  // Blocked storage leaves each at its default, and saving doesn't throw.
  const blocked = () => {
    throw new Error('blocked');
  };
  globalThis.localStorage = { getItem: blocked, setItem: blocked, removeItem: blocked };
  for (const [key, byDefault, , load, save] of switches) {
    save(!byDefault);
    assert.equal(load(), byDefault, key);
  }
  delete globalThis.localStorage;
  delete globalThis.window;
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
