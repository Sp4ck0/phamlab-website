// A stand-in localStorage for tests. `blocked` makes every call throw, like a browser that
// blocks site data; it can also be flipped later through `state`.
export function fakeStorage({ blocked = false } = {}) {
  const store = new Map();
  const state = { blocked };
  const check = () => {
    if (state.blocked) throw new Error('blocked');
  };
  globalThis.localStorage = {
    getItem: (k) => { check(); return store.has(k) ? store.get(k) : null; },
    setItem: (k, v) => { check(); store.set(k, String(v)); },
    removeItem: (k) => { check(); store.delete(k); },
  };
  return { store, state, restore: () => { delete globalThis.localStorage; } };
}
