// Text to speech in the visitor's browser. Nothing is sent to our servers:
// the voice model is fetched once from Hugging Face and cached by the browser.
// 21 Nov 2026 upgrade:
// - graphics-card mode (WebGPU, fp32 model) with automatic fallback to the processor (WebAssembly, 8-bit model);
// - Spanish and Italian voices use the same permissive G2P hook as English; other language voices are
//   transcription-only for now because no clean browser front end passes the voice-QA gate yet.
// - every sentence is posted as it is made ("chunk"), so the page can start playing after the first sentence.
// Messages in:  {type:"load", device} | {type:"speak", id, text, voice, speed, device} | {type:"cancel"}
// Messages out: download, ready {voices, device}, progress {done,total}, chunk {id, pcm, rate}, audio {id, pcm, rate}, error
import "./rs-polyfill.js?v=6abae178"; // must stay the first import (iOS/Safari)
import { KokoroTTS, TextSplitterStream, setPhonemizer } from "./vendor/kokoro.js?v=fcc78fc7";
import { phonemize } from "./g2p/g2p.js?v=f0a56369";
setPhonemizer(phonemize);

const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
// Permissive G2P languages only. fr/pt-br/hi have no clean browser front end yet, so those voices
// are not offered for TTS until one passes the voice-QA gate; transcription still works in them.
const G2P_LANG = { e: "es", i: "it" };
// Extra voices (names and grades from the Kokoro v1.0 voice list). Merged into the list the page receives.
const EXTRA_VOICES = {
  ef_dora: { name: "Dora", language: "es", gender: "Female" }, em_alex: { name: "Alex", language: "es", gender: "Male" },
  em_santa: { name: "Santa", language: "es", gender: "Male" },
  if_sara: { name: "Sara", language: "it", gender: "Female" }, im_nicola: { name: "Nicola", language: "it", gender: "Male" },
};

let tts = null, loading = null, device = "wasm", cancelled = false;

const files = {}; // file -> [loaded, total], summed so the percentage only moves forward
function progress(p) {
  if (p && p.status === "progress" && p.total) {
    files[p.file] = [p.loaded, p.total];
    let loaded = 0, total = 0;
    for (const k in files) { loaded += files[k][0]; total += files[k][1]; }
    self.postMessage({ type: "download", file: p.file, loaded, total });
  }
}

async function load(want, wasmDtype) {
  if (tts) return tts;
  if (!loading) {
    device = want === "webgpu" ? "webgpu" : "wasm";
    // q4f16 is 1.3-1.7x faster on desktops (scorecard 21 Nov 2026); phones keep q8 (smaller download).
    const wd = wasmDtype === "q4f16" ? "q4f16" : "q8";
    const opts = device === "webgpu" ? { dtype: "fp32", device: "webgpu" } : { dtype: wd, device: "wasm" };
    loading = KokoroTTS.from_pretrained(MODEL, { ...opts, progress_callback: progress })
      .catch((err) => {
        if (device !== "webgpu") throw err;
        device = "wasm"; // old driver or blocked GPU: the standard engine still works
        self.postMessage({ type: "note", message: "Graphics mode is not available here, using the standard engine." });
        return KokoroTTS.from_pretrained(MODEL, { dtype: "q8", device: "wasm", progress_callback: progress });
      })
      .then(async (m) => {
        // The first WebGPU run compiles shaders (~27 s); do it now with a throwaway word so the visitor's text is fast.
        if (device === "webgpu") { try { await m.generate("Hi.", { voice: "af_heart" }); } catch {} }
        tts = m; return m;
      })
      .catch((err) => { loading = null; throw err; }); // 21 Nov 2026: a failed load can be retried with the next press
  }
  return loading;
}

const allVoices = (model) => ({ ...model.voices, ...EXTRA_VOICES });

// Fold affricates into the single symbols Kokoro was trained on.
function toKokoro(ps) {
  return ps.replace(/t͡?ʃ/g, "ʧ").replace(/d͡?ʒ/g, "ʤ").replace(/t͡s/g, "ʦ").replace(/d͡z/g, "ʣ").replace(/ʲ/g, "j").replace(/\s+/g, " ").trim();
}

// Sentences of at most ~400 characters (Kokoro's input window is 510 tokens).
// 21 Nov 2026: split at sentence ends only where a space follows (so "3.5" stays whole), never after a short
// abbreviation ("Dr.", "Sra.", "M.", "p. ej."), and merge very short sentences into the next one (Kokoro sounds weak
// on chunks of only a few words and best at roughly 50-150 tokens).
const ABBR = /(^|\s)(dr|dra|sr|sra|srta|mr|mrs|ms|mme|mlle|st|sto|sta|prof|ing|etc|ecc|ej|p|vs|no|nr|nº|[A-ZÀ-Ý])\.$/i;
function splitSentences(para) {
  const raw = para.split(/(?<=[.!?।…]["'»)\]]*)\s+/u);
  const out = [];
  for (const piece of raw) {
    const prev = out[out.length - 1];
    if (prev !== undefined && (ABBR.test(prev) || prev.length < 24)) out[out.length - 1] = prev + " " + piece;
    else out.push(piece);
  }
  return out;
}
function sentences(text) {
  const out = [];
  for (const para of text.split(/\n+/)) {
    const parts = splitSentences(para);
    for (let s of parts) {
      s = s.trim();
      while (s.length > 400) {
        const cut = Math.max(s.lastIndexOf(",", 400), s.lastIndexOf(" ", 400), 200);
        out.push(s.slice(0, cut + 1).trim()); s = s.slice(cut + 1).trim();
      }
      if (s) out.push(s);
    }
  }
  return out;
}

async function* speakOther(model, text, voice, speed) {
  const lang = G2P_LANG[voice[0]];
  for (const sent of sentences(text)) {
    if (cancelled) return;
    const ps = (await phonemize(sent, lang)).join(" ").slice(0, 510);
    if (!ps) continue;
    const { input_ids } = model.tokenizer(ps, { truncation: true });
    const audio = await model.generate_from_ids(input_ids, { voice, speed });
    yield { text: sent, audio };
  }
}

async function* speakEnglish(model, text, voice, speed) {
  // stream() splits long text into sentences. The splitter must be closed, or the last sentence is never released.
  const splitter = new TextSplitterStream();
  splitter.push(text);
  splitter.close();
  for await (const piece of model.stream(splitter, { voice, speed })) {
    if (cancelled) return;
    yield piece;
  }
}

// 21 Nov 2026: finished audio is kept as 16-bit (half the memory of Float32; WAV/MP3 are 16-bit anyway).
function i16(f) { const o = new Int16Array(f.length); for (let i = 0; i < f.length; i++) { const s = f[i] < -1 ? -1 : f[i] > 1 ? 1 : f[i]; o[i] = s < 0 ? s * 0x8000 : s * 0x7fff; } return o; }
function concat16(parts) { const n = parts.reduce((a, p) => a + p.length, 0), out = new Int16Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; }
function concat(parts) {
  const n = parts.reduce((a, p) => a + p.length, 0);
  const out = new Float32Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

self.onmessage = async (e) => {
  const m = e.data;
  if (m.type === "cancel") { cancelled = true; return; }
  try {
    if (m.type === "load") {
      const model = await load(m.device, m.dtype);
      self.postMessage({ type: "ready", voices: allVoices(model), device });
      return;
    }
    if (m.type !== "speak") return;
    cancelled = false;
    const model = await load(m.device, m.dtype);
    self.postMessage({ type: "ready", voices: allVoices(model), device });
    const voice = m.voice in EXTRA_VOICES || m.voice in model.voices ? m.voice : "af_heart";
    const parts = [];
    let rate = 24000, done = 0;
    // 21 Nov 2026: paragraph by paragraph, with a longer pause at each paragraph break (0.45 s) than between sentences.
    const paras = m.text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
    for (let pi = 0; pi < paras.length; pi++) {
      const gen = G2P_LANG[voice[0]] ? speakOther(model, paras[pi], voice, m.speed) : speakEnglish(model, paras[pi], voice, m.speed);
      for await (const piece of gen) {
        const a = piece.audio;
        rate = a.sampling_rate;
        const pause = new Float32Array(Math.round(rate * 0.12)); // a short pause between sentences
        const chunk = concat([polish(a.audio, rate), pause]);
        parts.push(i16(chunk));
        self.postMessage({ type: "chunk", id: m.id, pcm: chunk, rate, text: piece.text || "" }, [chunk.buffer]);
        done += (piece.text || "").length;
        self.postMessage({ type: "progress", done, total: m.text.length });
      }
      if (cancelled) return;
      if (pi < paras.length - 1) {
        const gap = new Float32Array(Math.round(rate * 0.33)); // on top of the sentence pause: about 0.45 s in all
        parts.push(new Int16Array(gap.length));
        self.postMessage({ type: "chunk", id: m.id, pcm: gap, rate }, [gap.buffer]);
      }
    }
    if (cancelled) return;
    const pcm = concat16(parts); parts.length = 0;
    self.postMessage({ type: "end", id: m.id });
    self.postMessage({ type: "audio", id: m.id, pcm, rate }, [pcm.buffer]);
  } catch (err) {
    self.postMessage({ type: "error", id: m.id, message: String((err && err.message) || err) });
  }
};

// Glyphcall sentence polish (21 Nov 2026): smooth seams and even loudness between sentences in long audio.
// For each finished sentence: trim the model's silent lead-in and tail down to a small pad, fade the edges (no clicks),
// and bring the speech to the same loudness, with a peak ceiling. Pure function on Float32 PCM; ES module for the worker.
// Measured with bench-polish.mjs: see README-polish.md.
const TARGET_RMS = 0.075; // about -22.5 dBFS of speech energy (the voices measured 0.04-0.11 before)
const CEIL = 0.89; // -1 dBFS: room for the MP3 encoder overshoot (live samples peaked at 1.03-1.05 and clipped)
const GATE = 0.0056; // about -45 dBFS
const FLOOR = 0.125; // at most -18 dB of gating
const MIN_PAUSE = 4; // windows of 10 ms: only pauses of 40 ms or longer are gated
function polish(pcm, rate, opt = {}) {
  const pad = Math.round(rate * (opt.padMs ?? 120) / 1000), fade = Math.round(rate * (opt.fadeMs ?? 12) / 1000);
  // Speech edges: the first and last 10 ms window whose RMS is above 2% of full scale.
  const w = Math.max(1, Math.round(rate * 0.01));
  const loud = (i) => { let s = 0; for (let k = i; k < i + w && k < pcm.length; k++) s += pcm[k] * pcm[k]; return Math.sqrt(s / w) > 0.02; };
  let a = 0, b = pcm.length;
  while (a < pcm.length - w && !loud(a)) a += w;
  while (b - w > a && !loud(b - w)) b -= w;
  if (b - a < w * 3) return pcm; // silent or tiny: leave it alone
  a = Math.max(0, a - pad); b = Math.min(pcm.length, b + pad);
  const out = pcm.slice(a, b);
  // Loudness: RMS over the voiced windows only, so pauses inside the sentence do not count.
  let e = 0, n = 0;
  for (let i = 0; i + w <= out.length; i += w) { let s = 0; for (let k = i; k < i + w; k++) s += out[k] * out[k]; if (Math.sqrt(s / w) > 0.02) { e += s; n += w; } }
  let g = n ? TARGET_RMS / Math.sqrt(e / n) : 1;
  g = Math.min(4, Math.max(0.25, g));
  let peak = 0; for (const x of out) { const v = Math.abs(x); if (v > peak) peak = v; }
  if (peak * g > CEIL) g = CEIL / peak;
  // Pause gate (21 Nov, owner listening test: "glitch, click or noise" on 12 of 14 clips): the model leaves a hiss floor
  // of about -51 dBFS in pauses between words. 10 ms windows quieter than GATE get pulled down by up to 18 dB, with a
  // smoothed gain (5 ms attack, 40 ms release), so word endings are not chopped.
  const gw = Math.max(1, Math.round(rate * 0.01)), gains = new Float32Array(Math.ceil(out.length / gw));
  const lvl = new Float32Array(gains.length);
  for (let j = 0; j < gains.length; j++) { let s = 0; const st = j * gw, en = Math.min(out.length, st + gw); for (let k = st; k < en; k++) s += out[k] * out[k]; lvl[j] = Math.sqrt(s / (en - st)) * g; }
  // Only real pauses: at least MIN_PAUSE windows (40 ms) in a row below GATE. Quiet moments inside a word stay untouched
  // (v1 gated those too, which voice-qa read as band dropouts: bm_daniel 0.44 -> 2.28 per second).
  gains.fill(1);
  for (let j = 0; j < gains.length;) {
    if (lvl[j] >= GATE) { j++; continue; }
    let e = j; while (e < gains.length && lvl[e] < GATE) e++;
    if (e - j >= MIN_PAUSE) for (let k = j; k < e; k++) gains[k] = Math.max(FLOOR, (lvl[k] / GATE) ** 2); // 1:2 downward expansion
    j = e;
  }
  for (let j = 1; j < gains.length; j++) gains[j] = Math.max(gains[j], gains[j - 1] * 0.78); // release: no sudden drop after a word
  for (let j = gains.length - 2; j >= 0; j--) gains[j] = Math.max(gains[j], gains[j + 1] * 0.5); // attack: open just before a word
  let gp = gains[0];
  for (let i = 0; i < out.length; i++) {
    const f = i < fade ? i / fade : i >= out.length - fade ? (out.length - 1 - i) / fade : 1;
    const tg = gains[Math.min(gains.length - 1, Math.floor(i / gw))]; gp += (tg - gp) * 0.02; // per-sample smoothing, about 2 ms
    out[i] *= g * f * gp;
  }
  return out;
}
