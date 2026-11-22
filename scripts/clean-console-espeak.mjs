import { readFile, writeFile } from "node:fs/promises";
const f = "src/lib/voice-console.ts";
let lines = (await readFile(f, "utf8")).split(/\r?\n/);
lines = lines.filter((l) => !l.includes('const es=await esF(') && !l.includes('return es.FS.readFile('));
lines = lines.map((l) => l.replace(',esF=null,esM=null', '').replace(' through espeak-ng)', ')'));
let s = lines.join("\n");
for (const bad of ["espeak-ng@", "esF", "esM", "phonemizeOther"]) if (s.includes(bad)) throw new Error(`leftover: ${bad}`);
await writeFile(f, s);
console.log("espeak leftovers removed from console");
