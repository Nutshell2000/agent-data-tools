// Permissive browser G2P for the Kokoro voices. No espeak-ng, no phonemizer, no GPL.
// English uses a CMUdict-derived word -> IPA table (BSD notice in NOTICE.txt); Spanish and Italian
// use small rule tables; the remaining languages are honestly unsupported for TTS here.
// Kokoro's tokenizer silently deletes characters outside its whitelist, so every emitted symbol is
// filtered through the same whitelist and long strings are capped at 510 characters.

const WHITELIST = new Set(Array.from((
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz' +
  'ɑæəɔaʊaɪɛɹeɪɪi oʊɔɪʊu ʌ ʎ ɲ' +
  'æβɒçðɑɜɡɛɝɚɛɜɟɡɪʲŋøɐθœɹɾʁʧʦʣʃʒʔʧʤˈˌː↓→↗↘' +
  '$;:,.!?—…"()“” '
).replace(/\s+/g, "")));

const sanitize = (s) => Array.from(s).filter((c) => WHITELIST.has(c)).join("");

let enLex = null;
async function english() {
  if (!enLex) {
    const res = await fetch(new URL("./en.json", import.meta.url));
    if (!res.ok) throw new Error("English pronunciation table could not be loaded");
    enLex = await res.json();
  }
  return enLex;
}

// Conservative OOV fallback: common digraphs and silent-e, with a single primary stress.
function englishRules(word) {
  const w = word.toLowerCase().replace(/[^a-z']/g, "");
  if (!w) return "";
  let s = w
    .replace(/tion/g, "ʃən").replace(/sch/g, "sk").replace(/ch/g, "tʃ")
    .replace(/sh/g, "ʃ").replace(/th/g, "θ").replace(/ph/g, "f")
    .replace(/ee/g, "i").replace(/oo/g, "u").replace(/ai/g, "eɪ")
    .replace(/ay/g, "eɪ").replace(/ou/g, "aʊ").replace(/igh/g, "aɪ")
    .replace(/e$/g, "");
  const vowels = "aeiouy";
  let out = "", stressed = false;
  for (const c of s) {
    if (vowels.includes(c) && !stressed) { out += "ˈ"; stressed = true; }
    const map = { a: "ə", e: "ɛ", i: "ɪ", o: "ɑ", u: "ʌ", y: "ɪ", "'": "" };
    out += map[c] ?? c;
  }
  return out;
}

const ES = { c: "k", g: "ɡ", qu: "k", ll: "ʎ", ñ: "ɲ", r: "ɹ", rr: "r", v: "b", z: "θ", b: "b", d: "d" };
const IT = { c: "k", g: "ɡ", gl: "ʎ", gn: "ɲ", r: "ɹ", rr: "r", z: "dz", zz: "dz" };
function romance(word, table) {
  const w = word.toLowerCase().replace(/[^a-z']/g, "");
  if (!w) return "";
  let out = "";
  for (let i = 0; i < w.length; i++) {
    const two = w.slice(i, i + 2);
    out += table[two] ?? table[w[i]] ?? w[i];
    if (table[two]) i++;
  }
  const idx = out.search(/[aeiou]/);
  if (idx > 0) out = out.slice(0, idx) + "ˈ" + out.slice(idx);
  return out;
}

/** Return one string per word chunk, as kokoro.js's phonemize hook expects. */
export async function phonemize(chunk, lang = "en-us") {
  const words = String(chunk).split(/\s+/).filter(Boolean);
  const results = [];
  if (lang === "en-us" || lang === "en") {
    const lex = await english();
    for (const w of words) {
      const key = w.toLowerCase().replace(/[^a-z']/g, "");
      results.push(sanitize(lex[key] || englishRules(key)).slice(0, 510));
    }
  } else if (lang === "es") {
    for (const w of words) results.push(sanitize(romance(w, ES)).slice(0, 510));
  } else if (lang === "it") {
    for (const w of words) results.push(sanitize(romance(w, IT)).slice(0, 510));
  } else {
    throw new Error(`No permissive G2P for ${lang}; this voice is transcription-only for now`);
  }
  return results;
}
