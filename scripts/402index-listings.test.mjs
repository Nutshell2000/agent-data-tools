import test from "node:test";
import assert from "node:assert/strict";
import { ownListings, servicePage, serviceTotal, walkEnds } from "./402index-listings.mjs";

const ORIGIN = "https://agent-data-tools.revmesh2074.workers.dev";
const PAGE = 200;

test("a page we can read lists its services", () => {
  assert.deepEqual(servicePage({ services: [{ id: "a" }, { id: "b" }], total: 2 }), [{ id: "a" }, { id: "b" }]);
  assert.equal(servicePage({ services: [], total: 0 }).length, 0);
});

test("a missing service list fails an incomplete walk", () => {
  for (const body of [null, {}, { services: null }, { error: "rate limited" }]) {
    assert.throws(() => servicePage(body), /services array/);
  }
});

test("a full page keeps the walk going and a short page ends it", () => {
  const full = Array.from({ length: PAGE }, (_unused, i) => ({ id: `s${i}` }));
  const short = [{ id: "only" }];
  assert.equal(walkEnds(servicePage({ services: full }), PAGE), false);
  assert.equal(walkEnds(servicePage({ services: short }), PAGE), true);
});

test("the directory's own count is read when it reports one", () => {
  assert.equal(serviceTotal({ services: [], total: 2100 }), 2100);
  assert.equal(serviceTotal({ services: [], total: "many" }), null);
  assert.equal(serviceTotal({ services: [] }), null);
  assert.equal(serviceTotal(null), null);
});

test("one repeated window is tolerated and two in a row end the walk", () => {
  // 6 Dec 2026, measured live: the directory reported total 2100 while serving 1582 unique entries and
  // its offset 1400 returned offset 1200's rows exactly. The sync read that as an infinite loop and died.
  const full = Array.from({ length: PAGE }, (_unused, i) => ({ id: `s${i}` }));
  const context = { reportedTotal: 2100, unique: 1400 };
  assert.equal(walkEnds(full, PAGE, { ...context, repeats: 0 }), false, "a normal full page keeps walking");
  assert.equal(walkEnds(full, PAGE, { ...context, repeats: 1 }), false, "one glitch window is not the end");
  assert.equal(walkEnds(full, PAGE, { ...context, repeats: 2 }), true, "two in a row end it");
});

test("the walk ends as soon as it holds every entry the directory reported", () => {
  const full = Array.from({ length: PAGE }, (_unused, i) => ({ id: `s${i}` }));
  assert.equal(walkEnds(full, PAGE, { reportedTotal: 1500, unique: 1500, repeats: 0 }), true);
  assert.equal(walkEnds(full, PAGE, { reportedTotal: 1500, unique: 1499, repeats: 0 }), false);
  // A directory that reports no total keeps walking on the page length alone.
  assert.equal(walkEnds(full, PAGE, { repeats: 0 }), false);
});

test("a walk that never stops is bounded: the page length, the repeats or the reported total end it", () => {
  // No rule here can loop forever on its own: the caller also caps the offsets it will read.
  const full = Array.from({ length: PAGE }, (_unused, i) => ({ id: `s${i}` }));
  const rules = [
    walkEnds(full, PAGE, { repeats: 2 }),
    walkEnds(full, PAGE, { reportedTotal: 200, unique: 200 }),
    walkEnds([{ id: "x" }], PAGE, {}),
  ];
  assert.ok(rules.every(Boolean), "each of the three end conditions ends the walk");
});

test("only our own listings are picked off a page", () => {
  const page = [
    { id: "ours", url: `${ORIGIN}/time` },
    { id: "ours-longer", url: `${ORIGIN}/law/search?act=ABC` },
    { id: "suffix", url: ORIGIN + ".example/time" },
    { id: "theirs", url: "https://someone-else.example.com/time" },
    { id: "prefixed", url: `https://evil-${ORIGIN.slice("https://".length)}/time` },
    { id: "no-url" },
    { id: "url-not-a-string", url: 7 },
  ];
  assert.deepEqual(ownListings(page, ORIGIN).map((s) => s.id), ["ours", "ours-longer"]);
  assert.deepEqual(ownListings([], ORIGIN), []);
});