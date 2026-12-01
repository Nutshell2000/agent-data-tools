// Does the live Studio app send its 41 ws_* event names anywhere? (read-only)
// The owner's dashboard reads 0 Studio clicks / 0 jobs / 0 transcriptions / 0 downloads, so this measures
// the only thing that decides it: whether the app has a transport at all, and to where.
const APP = process.env.APP || "https://voice.glyphcall.com/studio-app.js?v=b8dfba98";
const app = await (await fetch(APP)).text();

const urls = [...new Set([...app.matchAll(/https?:\/\/[a-z0-9.-]+glyphcall[a-z0-9./_?=-]*/gi)].map((m) => m[0]))];
const rels = [...new Set([...app.matchAll(/["'`](\/[a-zA-Z0-9._-]{2,40})["'`]/g)].map((m) => m[1]))];
const measurementRels = rels.filter((u) => /^(beacon|track|e|analytics|collect|stats)/i.test(u));

console.log(`app: ${APP} (${Math.round(app.length / 1024)} KB)`);
console.log("fetch( occurrences:      " + (app.match(/\bfetch\s*\(/g) || []).length);
console.log("sendBeacon occurrences:  " + (app.match(/sendBeacon/g) || []).length);
console.log("XMLHttpRequest:          " + (app.match(/XMLHttpRequest/g) || []).length);
console.log("new Image:               " + (app.match(/new Image/g) || []).length);
console.log("\nglyphcall URLs referenced: " + urls.length);
urls.slice(0, 25).forEach((u) => console.log("   " + u));
console.log("\nmeasurement-ish relative paths: " + (measurementRels.join(", ") || "NONE"));
// The helper the ws_* names are handed to, with its body.
for (const needle of ['count5(', 'count4(']) {
  const at = app.indexOf(needle + '"');
  if (at < 0) continue;
  const decl = app.lastIndexOf("count5", at) === -1 ? null : null;
}
const decl = /(?:var|const|let|,)\s*(count\d)\s*=\s*(?:function\s*\([^)]*\)\s*\{|\([^)]*\)\s*=>)/.exec(app);
console.log("\nthe counting helper's declaration: " + (decl ? decl[0].replace(/\s+/g, " ") : "not found by that pattern"));
if (decl) {
  const start = app.indexOf(decl[0]) + decl[0].length;
  console.log("its body begins: " + app.slice(start, start + 300).replace(/\s+/g, " "));
}