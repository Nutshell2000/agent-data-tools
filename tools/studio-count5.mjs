// Where do the Studio's count*() calls actually go? (read-only)
const app = await (await fetch("https://voice.glyphcall.com/studio-app.js?v=b8dfba98")).text();

// The helper is minified. Find its definition by looking for the pattern `count5 = ...` (any form).
const declRe = /(?:count\d)\s*=\s*(?:function\s*)?\(?[A-Za-z, ]{0,30}\)?\s*(?:=>)?\s*\{/g;
let m;
const found = [];
while ((m = declRe.exec(app)) && found.length < 3) found.push({ at: m.index, head: m[0].replace(/\s+/g, " "), body: app.slice(m.index + m[0].length, m.index + m[0].length + 460).replace(/\s+/g, " ") });
console.log("candidate definitions: " + found.length);
for (const f of found) console.log(`  @${f.at} ${f.head}\n     ${f.body}\n`);

// Everything the app fetches, with its target.
const fetchRe = /\bfetch\(\s*([`"'])([^`"']{1,120})\1/g;
const targets = [];
while ((m = fetchRe.exec(app))) targets.push(m[2]);
console.log("fetch targets (" + targets.length + "): " + targets.join(" | "));

// Any function that both names an event and does something with a URL.
const near = [...app.matchAll(/.{160}ws_(?:open|studio_speech|limit_shown).{200}/g)].map((x) => x[0]);
console.log("\ncontext around three ws_ events:");
near.slice(0, 3).forEach((n) => console.log("  " + n.replace(/\s+/g, " ").slice(0, 340) + "\n"));