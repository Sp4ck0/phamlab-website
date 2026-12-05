// The service worker's slow-network fallback (public/sw.js), run against a fake cache and network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ORIGIN = "https://site.test";
const BASE = `${ORIGIN}/phamlab-website/`;
const source = readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8");
const html = (js) => `<script src="/phamlab-website/assets/${js}"></script>`;
const res = (body, type = "text/html") => new Response(body, { headers: { "content-type": type } });

// A worker with `kept` already cached; `network(url)` answers its fetches.
function worker(kept, network) {
  const store = new Map(Object.entries(kept));
  const abs = (k) => new URL(typeof k === "string" ? k : k.url, ORIGIN).href;
  const cache = {
    match: async (k) => store.get(abs(k))?.clone(),
    put: async (k, r) => void store.set(abs(k), r),
    keys: async () => [...store.keys()].map((url) => ({ url })),
    delete: async (k) => store.delete(abs(k)),
  };
  const on = {};
  let slow;
  vm.runInNewContext(source, {
    self: { location: new URL(BASE), registration: { scope: BASE }, addEventListener: (n, f) => (on[n] = f) },
    caches: { open: async () => cache },
    fetch: async (k) => network(abs(k)),
    setTimeout: (f) => void (slow = f),
    clearTimeout: () => (slow = undefined),
    URL,
    Response,
  });
  let response;
  const waiting = [];
  on.fetch({
    request: { method: "GET", mode: "navigate", url: BASE },
    respondWith: (p) => (response = p),
    waitUntil: (p) => waiting.push(p),
  });
  const tick = () => new Promise((r) => setImmediate(r));
  return {
    store,
    response: () => response,
    // The wait runs out.
    runOut: async () => (await tick(), slow(), await tick()),
    settled: () => Promise.all(waiting),
  };
}

const old = () => ({ [BASE]: res(html("old.js")), [`${BASE}assets/old.js`]: res("old", "text/javascript") });
const body = async (r) => (await r).clone().text();

test("a quick network answer is used, and files the page no longer names are dropped", async () => {
  const w = worker(old(), () => res(html("new.js")));
  assert.equal(await body(w.response()), html("new.js"));
  assert.equal(w.store.has(`${BASE}assets/old.js`), false);
});

test("no network: the kept page", async () => {
  const w = worker(old(), () => Promise.reject(new TypeError("offline")));
  assert.equal(await body(w.response()), html("old.js"));
});

test("slow network: the kept page now, the new one and its files kept for next time", async () => {
  let arrive;
  const w = worker(old(), (url) => (url === BASE ? new Promise((r) => (arrive = r)) : res("new", "text/javascript")));
  await w.runOut();
  assert.equal(await body(w.response()), html("old.js"));
  arrive(res(html("new.js")));
  await w.settled();
  assert.equal(await body(w.store.get(BASE)), html("new.js"));
  assert.equal(w.store.has(`${BASE}assets/new.js`), true);
  assert.equal(w.store.has(`${BASE}assets/old.js`), true); // the page on screen still needs it
});

test("slow network: the new page is not kept if one of its files can't be fetched", async () => {
  let arrive;
  const w = worker(old(), (url) => (url === BASE ? new Promise((r) => (arrive = r)) : Promise.reject(new TypeError("dropped"))));
  await w.runOut();
  await w.response();
  arrive(res(html("new.js")));
  await w.settled();
  assert.equal(await body(w.store.get(BASE)), html("old.js"));
});

test("nothing kept: waits for the network however long", async () => {
  let arrive;
  const w = worker({}, () => new Promise((r) => (arrive = r)));
  await new Promise((r) => setImmediate(r));
  arrive(res(html("new.js")));
  assert.equal(await body(w.response()), html("new.js"));
});
