// Finds literal HTML entities and raw angle brackets in the copy of src/lib/i18n (read-only): they are
// double-escaped on the way out, so a reader sees "l'audio" instead of "l'audio".
import fs from "node:fs";
const walk = (d, out = []) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = `${d}/${e.name}`; if (e.isDirectory()) walk(p, out); else if (p.endsWith(".ts")) out.push(p); } return out; };
const ENT = /&#\d+;|&#x[0-9a-f]+;|&\w+;/;
const hits = [];
for (const f of walk("src/lib/i18n")) {
  const lines = fs.readFileSync(f, "utf8").split(/\r?\n/);
  lines.forEach((l, i) => {
    if (ENT.test(l)) hits.push(`${f}:${i + 1}: ENTITY ${l.trim().slice(0, 170)}`);
  });
}
hits.forEach((h) => console.log(h));
console.log("total entity lines", hits.length);