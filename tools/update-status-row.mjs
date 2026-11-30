// One-shot (this lane's own row only): records the push and finding 9 in SESSION-STATUS.md.
import fs from "node:fs";
const p = "C:/MoneyWallet/SESSION-STATUS.md";
const B = "`";
let text = fs.readFileSync(p, "utf8");
const line = text.split("\n").find((l) => l.includes("glyphcall.com site layout + top-bar links audit"));
if (!line) throw new Error("row not found");
const from = [
  "Open for the owner: " + B + "/account" + B + " still English-only with no switcher; the dead " + B + "usesSection" + B + " blurbs. |",
  "COMMITTED " + B + "937f3760" + B + " on branch " + B + "opencode/glyphcall-layout" + B + " (worktree " + B + "glyphcall-layout" + B + ", REBASED onto PR #718 which landed after the first commit — one resolved conflict, kept by this lane; tsc 0, i18n+studio-home+home-faq+start-page+pages+glyphcall-seo **51/51**); NOT deployed — owner merges",
];
const to = [
  "FINDING 9: " + B + "/account" + B + " sent every visitor back to **English** (both header links named " + B + "/" + B + " though it is reachable from all 14 languages) — it now reads the " + B + "gc_lang" + B + " cookie the rest of the site keeps and points at that language home (8 Miniflare cases pass); the page stays English-only by design. Dead " + B + "usesSection" + B + " blurbs remain. |",
  "PUSHED " + B + "cdcf04c9" + B + " on " + B + "opencode/glyphcall-layout" + B + " (PR: https://github.com/Nutshell2000/agent-data-tools/pull/new/opencode/glyphcall-layout; REBASED onto PR #718, one resolved line); tsc 0, i18n+studio-home+home-faq+start-page+pages+glyphcall-seo **51/51**, +account suites **16/16**; NOT deployed — owner merges",
];
for (const f of from) if (!line.includes(f)) throw new Error("not found: " + f.slice(0, 50));
const next = line.replace(from[0], to[0]).replace(from[1], to[1]);
fs.writeFileSync(p, text.replace(line, next));
console.log("row updated (" + next.length + " chars)");