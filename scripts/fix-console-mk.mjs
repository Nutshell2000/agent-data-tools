import { readFile, writeFile } from "node:fs/promises";
const f = "src/lib/voice-console.ts";
let lines = (await readFile(f, "utf8")).split(/\r?\n/);
const idx = lines.map((l, i) => [l, i]).filter(([l]) => l.includes("const mk=")).map(([, i]) => i);
if (idx.length < 2) throw new Error(`expected two mk declarations, found ${idx.length}`);
lines[idx[0]] = 'const mk=(src)=>new Worker(URL.createObjectURL(new Blob([src.replaceAll("__ORIGIN__",location.origin)],{type:"text/javascript"})),{type:"module"});';
lines.splice(idx[1], 1);
await writeFile(f, lines.join("\n"));
console.log("mk deduplicated and origin-aware");
