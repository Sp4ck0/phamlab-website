import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COUNTRIES, US_STATES, LIST_TEMPLATES } from "./travelData.ts";
import { computeStats, parseListItems, parseNames, parseVisits } from "./travelStats.ts";

const sheet = [
  "Country\tStates\tCity\tVisited Year\tFrom\tTo\tWho",
  "\t\t\t\t\t\t",
  "Japan\t\tTokyo, Kyoto\t2025\t01/05/2025\t01/10/2025\tAlex Sam's Family +2",
  "South Korea\t\tSeoul\t2025\t01/10/2025\t01/12/2025\tAlex",
  "United States \tWashington \t\t2024\t-\t-\t",
  "Canada\t\t\t\t\t\t",
].join("\n");

test("pasted rows become visits, and a row with no year is reported", () => {
  const { visits, errors } = parseVisits(sheet);
  assert.equal(visits.length, 3);
  assert.deepEqual(visits[0], {
    country: "Japan", state: undefined, cities: ["Tokyo", "Kyoto"], year: 2025,
    from: "2025-01-05", to: "2025-01-10", who: ["Alex", "Sam's Family"],
  });
  assert.equal(visits[2].state, "Washington");
  assert.deepEqual(errors, ["Line 6 (Canada): no year"]);
  assert.deepEqual(parseNames("Ann Marie, Bo"), ["Ann Marie", "Bo"]);
});

test("touching visits are one trip and shared days count once", () => {
  const s = computeStats(parseVisits(sheet).visits);
  assert.equal(s.countries.size, 3);
  assert.equal(s.states.size, 1);
  assert.equal(s.trips.length, 1);
  assert.equal(s.totalDays, 8);
  assert.deepEqual(s.companions[0], { name: "Alex", count: 2 });
  assert.equal(s.solo, 1);
  assert.deepEqual(s.coverage.find((c) => c.name === "Asia"), { name: "Asia", done: 2, total: 51 });
});

test("days per place: a shared day counts once per country, and cities split a visit", () => {
  const s = computeStats(parseVisits(sheet).visits);
  assert.deepEqual(s.daysIn.countries, [{ name: "Japan", count: 6 }, { name: "South Korea", count: 3 }]);
  assert.deepEqual(s.daysIn.cities, [
    { name: "Kyoto, Japan", count: 3 },
    { name: "Seoul, South Korea", count: 3 },
    { name: "Tokyo, Japan", count: 3 },
  ]);
});

test("list lines take visited years and place in either order", () => {
  assert.deepEqual(parseListItems("Park\tVisited \tState\nZion\t2021\tUtah\t1919\nPetra\tJordan\t2023\nAcadia\t\tMaine"), [
    { name: "Zion", place: "Utah", visited: "2021" },
    { name: "Petra", place: "Jordan", visited: "2023" },
    { name: "Acadia", place: "Maine" },
  ]);
  assert.equal(parseListItems(LIST_TEMPLATES[0].text).length, 63);
  assert.equal(parseListItems(LIST_TEMPLATES[1].text).length, 7);
});

test("country and state names match the map shapes", () => {
  const atlas = (f, key) => new Set(JSON.parse(readFileSync(`node_modules/${f}`, "utf8")).objects[key].geometries.map((g) => g.properties.name));
  const world = atlas("world-atlas/countries-50m.json", "countries");
  // Too small, or drawn as part of another country.
  const noShape = ["Gibraltar", "Mayotte", "Réunion", "Bonaire", "French Guiana", "Guadeloupe", "Martinique", "Tokelau", "Tuvalu"];
  assert.deepEqual(COUNTRIES.filter((c) => !world.has(c.shape) && !noShape.includes(c.name)).map((c) => c.name), []);
  const us = atlas("us-atlas/states-albers-10m.json", "states");
  assert.deepEqual(US_STATES.filter((s) => !us.has(s)), []);
  assert.equal(US_STATES.length, 51);
  assert.equal(new Set(COUNTRIES.map((c) => c.name)).size, COUNTRIES.length);
});
