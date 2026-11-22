// Remove the GPL/LGPL paths from the embedded homepage voice console.
import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
const voice = "C:/SpellzCode/02-Affarsomraden/A-AgentDataTools/glyphcall-voice-tools/public";
await mkdir("public/vendor", { recursive: true });
await mkdir("public/g2p", { recursive: true });
for (const f of ["vendor/kokoro.js", "g2p/en.json", "g2p/g2p.js", "g2p/NOTICE.txt"]) {
  await copyFile(`${voice}/${f}`, `public/${f}`);
}

const file = "src/lib/voice-console.ts";
const s = await readFile(file, "utf8");
let lines = s.split(/\r?\n/);
function set(start, end, replacement) { lines.splice(start - 1, end - start + 1, ...replacement); }

set(369, 369, []); // MP3 click handler
set(267, 270, []); // lamejs MP3 encoder
set(223, 227, []); // espeak-ng G2P
set(228, 228, [
  'async function* speakOther(model,text,voice,speed,id){const lang=ESPEAK[voice[0]];for(const s of sentences(text)){if(cancelled===id)return;const ps=(await phonemize(s,lang)).join(" ").slice(0,510);if(!ps)continue;const {input_ids}=model.tokenizer(ps,{truncation:true});const audio=await model.generate_from_ids(input_ids,{voice,speed});yield {text:s,audio};}}',
]);
set(212, 212, []); // espeak URLs
set(211, 211, ['const MODEL="onnx-community/Kokoro-82M-v1.0-ONNX",ESPEAK={e:"es",i:"it"};']);
set(210, 210, [
  'import { KokoroTTS, TextSplitterStream, setPhonemizer } from "__ORIGIN__/vendor/kokoro.js";',
  'import { phonemize } from "__ORIGIN__/g2p/g2p.js";',
  'setPhonemizer(phonemize);',
]);
set(260, 260, ['const mk=(src)=>new Worker(URL.createObjectURL(new Blob([src.replaceAll("__ORIGIN__",location.origin)],{type:"text/javascript"})),{type:"module"});']);

let out = lines.join("\n");
out = out.replace(/<button[^>]*id="\$\{v\("mp3"\)\}"[^>]*>Download MP3<\/button>/g, "");
out = out.split(/\r?\n/).filter((l) => !["ff_siwis", "pf_dora", "pm_alex", "hf_alpha", "hf_beta", "hm_omega", "hm_psi"].some((id) => l.includes(id))).join("\n");
for (const bad of ["espeak-ng@", "lamejs", "Mp3Encoder", "audio/mpeg", "kokoro-js@1.2.1"]) {
  if (out.includes(bad)) throw new Error(`leftover: ${bad}`);
}
await writeFile(file, out);
console.log("voice-console.ts: GPL/LGPL paths removed; vendored kokoro + g2p wired");
