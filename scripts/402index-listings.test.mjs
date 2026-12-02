import test from "node:test";
import assert from "node:assert/strict";
import { ownListings, servicePage, readDirectoryPage } from "./402index-listings.mjs";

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

test("the final page must account for the reported total", () => {
  const read = (rows, total) => readDirectoryPage({ services: rows, total, offset: PAGE, limit: PAGE }, PAGE, PAGE, PAGE + 1, new Set(["previous"]));
  assert.deepEqual(read([{ id: "last" }], PAGE + 1).rows, [{ id: "last" }]);
  assert.throws(() => read([], PAGE + 1), /incomplete/);
  assert.throws(() => read([{ id: "last" }], PAGE + 2), /metadata changed/);
  assert.throws(() => read([{ id: "previous" }], PAGE + 1), /repeated listing ID/);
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