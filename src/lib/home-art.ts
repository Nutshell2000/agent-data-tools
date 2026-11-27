// Small drawn pictures for the homepage cards and the start page (27 Nov 2026): one per thing a person can make.
// Plain inline SVG in the brand colours, no files to load, decorative only (aria-hidden).
export type ArtKind = "tts" | "audiobook" | "podcast" | "stt" | "clean" | "projects";

const G = '<defs><linearGradient id="g{id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4f46e5"/><stop offset="1" stop-color="#0f766e"/></linearGradient></defs>';
const bars = (n: number, x0: number, w: number, gap: number, base: number, amp: number, fill: string, seed = 0.7) =>
  Array.from({ length: n }, (_, i) => { const h = 8 + Math.round(Math.abs(Math.sin(i * seed) * Math.cos(i * 0.31)) * amp); return `<rect x="${x0 + i * (w + gap)}" y="${base - h / 2}" width="${w}" height="${h}" rx="${w / 2}" fill="${fill}"/>`; }).join("");

/** The picture for one card; `id` keeps the gradient ids unique when several are on a page. */
export function art(kind: ArtKind, id: number): string {
  const g = G.split("{id}").join(String(id));
  const f = `url(#g${id})`;
  const bg = '<rect width="240" height="150" rx="14" fill="#f3f1ec"/>';
  const body: Record<ArtKind, string> = {
    tts: `${bg}<rect x="24" y="22" width="130" height="10" rx="5" fill="#d9d5cc"/><rect x="24" y="40" width="96" height="10" rx="5" fill="#d9d5cc"/><rect x="24" y="58" width="112" height="10" rx="5" fill="#d9d5cc"/>${bars(24, 24, 5, 4, 112, 46, f)}<circle cx="198" cy="52" r="22" fill="${f}"/><path d="M191 42l16 10-16 10z" fill="#fff"/>`,
    audiobook: `${bg}<path d="M40 40h66a14 14 0 0 1 14 14v62a10 10 0 0 0-10-10H40z" fill="#fff" stroke="#d9d5cc"/><path d="M200 40h-66a14 14 0 0 0-14 14v62a10 10 0 0 1 10-10h70z" fill="#fff" stroke="#d9d5cc"/><rect x="52" y="58" width="52" height="6" rx="3" fill="#d9d5cc"/><rect x="52" y="72" width="40" height="6" rx="3" fill="#d9d5cc"/><rect x="136" y="58" width="52" height="6" rx="3" fill="#d9d5cc"/><path d="M96 24c14-10 34-10 48 0" fill="none" stroke="${f}" stroke-width="5" stroke-linecap="round"/><path d="M104 14c10-6 22-6 32 0" fill="none" stroke="${f}" stroke-width="4" stroke-linecap="round" opacity=".6"/>`,
    podcast: `${bg}<rect x="22" y="30" width="104" height="40" rx="14" fill="${f}"/><path d="M40 70l-4 16 20-16z" fill="#4f46e5"/><rect x="40" y="44" width="68" height="6" rx="3" fill="#fff" opacity=".85"/><rect x="40" y="56" width="44" height="6" rx="3" fill="#fff" opacity=".6"/><rect x="114" y="78" width="104" height="40" rx="14" fill="#fff" stroke="#d9d5cc"/><path d="M200 118l4 16-20-16z" fill="#fff" stroke="#d9d5cc"/><rect x="130" y="92" width="68" height="6" rx="3" fill="#d9d5cc"/><rect x="130" y="104" width="44" height="6" rx="3" fill="#d9d5cc"/>`,
    stt: `${bg}${bars(18, 22, 5, 4, 48, 34, f, 0.9)}<rect x="22" y="84" width="196" height="12" rx="6" fill="#fff" stroke="#d9d5cc"/><rect x="30" y="88" width="90" height="4" rx="2" fill="#d9d5cc"/><rect x="22" y="104" width="150" height="12" rx="6" fill="#fff" stroke="#d9d5cc"/><rect x="30" y="108" width="70" height="4" rx="2" fill="#d9d5cc"/><rect x="22" y="124" width="110" height="12" rx="6" fill="#fff" stroke="#d9d5cc"/>`,
    clean: `${bg}${bars(14, 22, 5, 4, 75, 60, "#c9c4b9", 1.7)}<path d="M112 75h14m-6-7l7 7-7 7" fill="none" stroke="${f}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>${bars(14, 140, 5, 4, 75, 30, f, 0.5)}`,
    projects: `${bg}<rect x="26" y="26" width="86" height="46" rx="10" fill="#fff" stroke="#d9d5cc"/><rect x="128" y="26" width="86" height="46" rx="10" fill="#fff" stroke="#d9d5cc"/><rect x="26" y="82" width="86" height="46" rx="10" fill="${f}"/><rect x="128" y="82" width="86" height="46" rx="10" fill="#fff" stroke="#d9d5cc"/><rect x="38" y="40" width="46" height="6" rx="3" fill="#d9d5cc"/><rect x="140" y="40" width="46" height="6" rx="3" fill="#d9d5cc"/><rect x="38" y="96" width="46" height="6" rx="3" fill="#fff" opacity=".8"/>`,
  };
  return `<svg class="art" viewBox="0 0 240 150" role="img" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">${g}${body[kind]}</svg>`;
}
