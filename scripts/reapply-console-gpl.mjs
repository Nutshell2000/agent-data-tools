// Re-apply the GPL/LGPL removal to voice-console.ts after a rebase from v1.343.
import { readFile, writeFile } from "node:fs/promises";
const f = "src/lib/voice-console.ts";
let lines = (await readFile(f, "utf8")).split(/\r?\n/);

lines = lines.map((l) => {
  if (l.includes('import { KokoroTTS, TextSplitterStream } from "https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm"')) {
    return 'import { KokoroTTS, TextSplitterStream, setPhonemizer } from "__ORIGIN__/vendor/kokoro.js?v=fcc78fc7";\nimport { phonemize } from "__ORIGIN__/g2p/g2p.js?v=f0a56369";\nsetPhonemizer(phonemize);';
  }
  if (l.includes('const MODEL="onnx-community/Kokoro-82M-v1.0-ONNX",ESPEAK=')) return 'const MODEL="onnx-community/Kokoro-82M-v1.0-ONNX",ESPEAK={e:"es",i:"it"};';
  if (l.includes('async function* speakOther(model,text,voice,speed,id)')) {
    return 'async function* speakOther(model,text,voice,speed,id){const lang=ESPEAK[voice[0]];for(const s of sentences(text)){if(cancelled===id)return;const ps=toKokoro((await phonemize(s,lang)).join(" ")).slice(0,510);if(!ps)continue;const {input_ids}=model.tokenizer(ps,{truncation:true});const audio=await model.generate_from_ids(input_ids,{voice,speed});yield {text:s,audio};}}';
  }
  if (l.includes('const mk=(src)=>new Worker(')) return 'const mk=(src)=>new Worker(URL.createObjectURL(new Blob([src.replaceAll("__ORIGIN__",location.origin)],{type:"text/javascript"})),{type:"module"});';
  return l;
});

const drop = [
  'const ESPEAK_JS=', 'async function espeakIpa(', 'async function phonemizeOther(', 'const PUNCT=',
  'function lame()', 'async function toMp3(', 'for(const p of parts)for(let i=0;i<p.length;i+=B)',
  'const e=enc.flush();if(e.length)out.push(new Uint8Array(e));return new Blob(out,{type:"audio/mpeg"});}',
  '$("mp3").onclick=',
  'id="${v("mp3")}"',
  'ff_siwis', 'pf_dora', 'pm_alex', 'pm_santa', 'hf_alpha', 'hf_beta', 'hm_omega', 'hm_psi',
  '{ lang: "fr", label:', '{ lang: "pt-br", label:', '{ lang: "hi", label:',
];
lines = lines.filter((l) => !drop.some((d) => l.includes(d)));

let s = lines.join("\n");
for (const bad of ["espeak-ng@", "lamejs", "Mp3Encoder", "audio/mpeg", "kokoro-js@1.2.1", "phonemizeOther"]) {
  if (s.includes(bad)) throw new Error(`leftover: ${bad}`);
}
await writeFile(f, s);
console.log("console GPL removal reapplied after rebase");
