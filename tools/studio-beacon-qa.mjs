// What the live Studio actually sends, and where (read-only). The owner's dashboard reads 0 Studio clicks,
// 0 jobs, 0 transcriptions, 0 downloads while the Studio app dispatches 41 ws_* event names — this measures
// the join between the two: which names the app sends, which endpoint, and which of them the Worker counts.
// Usage: node tools/studio-beacon-qa.mjs
const APP = "https://voice.glyphcall.com/studio-app.js?v=b8dfba98";
const app = await (await fetch(APP)).text();

// Every ws_* name the app dispatches, and the argument it dispatches it with.
const dispatched = [...app.matchAll(/(?:wsTrack|track|emit|dispatch)\s*\(\s*["'`](ws_[a-z_0-9]+)["'`]/g)].map((m) => m[1]);
const allWs = [...new Set([...app.matchAll(/["'`](ws_[a-z_0-9]+)["'`]/g)].map((m) => m[1]))];
// How it leaves the page.
const endpoints = [...new Set([...app.matchAll(/["'`](\/[a-zA-Z0-9/_-]*(?:beacon|\/e\b|analytics|track)[a-zA-Z0-9/_-]*)["'`]/g)].map((m) => m[1]))];
const carriers = [...new Set([...app.matchAll(/(navigator\.sendBeacon|fetch\s*\(|new Image|XMLHttpRequest)/g)].map((m) => m[1]))];
// A sample of the tracking call, to read its real shape.
const callShape = [...app.matchAll(/.{140}(?:sendBeacon|beacon\().{140}/g)].map((m) => m[0]).slice(0, 3);

console.log("the app: " + APP + " (" + Math.round(app.length / 1024) + " KB)");
console.log("ws_* names it names: " + allWs.length + " -> " + allWs.join(", "));
console.log("names it actively dispatches: " + dispatched.length + (dispatched.length ? " -> " + dispatched.join(", ") : ""));
console.log("endpoints it could post to: " + (endpoints.join(", ") || "none found"));
console.log("transports it uses: " + (carriers.join(", ") || "none found"));
for (const c of callShape) console.log("call: " + c.replace(/\s+/g, " ").slice(0, 260));

// Which of those names the Worker would count, from the same repo's source.
const fs = await import("node:fs");
let src = "";
for (const p of ["src/lib/beacon.ts"]) {
  try { src = fs.readFileSync(p, "utf8"); break; } catch {}
}
const m = /FUNNEL_BEACON_EVENTS[\s\S]*?\)\)/.exec(src);
const counted = m ? [...new Set([...m[0].matchAll(/"([a-z0-9_]+)"/g)].map((x) => x[1]))] : [];
console.log("\nthe Worker counts: " + (counted.join(", ") || "source not found here"));
const joined = allWs.filter((n) => counted.includes(n) || counted.includes(n.replace(/_/g, "-")));
console.log("ws_* names the Worker counts: " + (joined.length ? joined.join(", ") : "NONE — every Studio event the app dispatches is dropped"));