import test from "node:test";
import assert from "node:assert/strict";
import { ownListings, servicePage, walkEnds } from "./402index-listings.mjs";

const ORIGIN = "https://agent-data-tools.revmesh2074.workers.dev";
const PAGE = 200;

test("a page we can read lists its services", () => {
  assert.deepEqual(servicePage({ services: [{ id: "a" }, { id: "b" }], total: 2 }), [{ id: "a" }, { id: "b" }]);
  assert.equal(servicePage({ services: [], total: 0 }).length, 0);
});

test("an answer with no service list ends the walk instead of throwing", () => {
  // The body 402Index gave at 03:00 UTC on 28 Nov 2026, and the other shapes a rate limiter or a gateway
  // error page can turn into. Each one read as "no services": the walk stops, nothing throws.
  for (const body of [undefined, null, {}, { error: "rate limited" }, { services: null }, { services: {} }, { services: "many" }, { message: "upstream timeout" }]) {
    const page = servicePage(body);
    assert.deepEqual(page, [], `no services in ${JSON.stringify(body)}`);
    assert.equal(walkEnds(page, PAGE), true, `${JSON.stringify(body)} ends the walk`);
  }
});

test("a full page keeps the walk going and a short page ends it", () => {
  const full = Array.from({ length: PAGE }, (_unused, i) => ({ id: `s${i}` }));
  const short = [{ id: "only" }];
  assert.equal(walkEnds(servicePage({ services: full }), PAGE), false);
  assert.equal(walkEnds(servicePage({ services: short }), PAGE), true);
});

test("only our own listings are picked off a page", () => {
  const page = [
    { id: "ours", url: `${ORIGIN}/time` },
    { id: "ours-longer", url: `${ORIGIN}/law/search?act=ABC` },
    { id: "theirs", url: "https://someone-else.example.com/time" },
    { id: "prefixed", url: `https://evil-${ORIGIN.slice("https://".length)}/time` },
    { id: "no-url" },
    { id: "url-not-a-string", url: 7 },
  ];
  assert.deepEqual(ownListings(page, ORIGIN).map((s) => s.id), ["ours", "ours-longer"]);
  assert.deepEqual(ownListings([], ORIGIN), []);
});