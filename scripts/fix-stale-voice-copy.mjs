// Live copy must match the current product: 33 voices in 4 groups, WAV output, monthly free allowance.
import { readFile, writeFile } from "node:fs/promises";
const files = ["src/lib/i18n/home-strings.ts", "src/lib/i18n/home-de.ts", "src/lib/i18n/home-es.ts", "src/lib/i18n/home-fr.ts", "src/lib/voice-pro.ts"];
const pairs = [
  ["41 in 7 languages", "33 in 4 language groups"],
  ["41 in 7 Sprachen", "33 in 4 Sprachgruppen"],
  ["41 en 7 idiomas", "33 en 4 grupos de idiomas"],
  ["41 en 7 langues", "33 en 4 groupes de langues"],
  ["Free, no daily limits", "Free every month"],
  ["Kostenlos, ohne Tageslimit", "Kostenlos jeden Monat"],
  ["Gratis, sin límite diario", "Gratis cada mes"],
  ["Gratuit, sans limite quotidienne", "Gratuit chaque mois"],
  ["Download MP3, WAV or subtitles", "Download WAV or subtitles"],
  ["Download als MP3, WAV und Untertitel", "Download als WAV und Untertitel"],
  ["Descarga MP3, WAV o subtítulos", "Descarga WAV o subtítulos"],
  ["Téléchargez en MP3, WAV ou sous-titres", "Téléchargez en WAV ou sous-titres"],
  ["Jeder Download: MP3, WAV, SRT, VTT", "Jeder Download: WAV, SRT, VTT"],
  ["Todas las descargas: MP3, WAV, SRT, VTT", "Todas las descargas: WAV, SRT, VTT"],
  ["Tous les téléchargements : MP3, WAV, SRT, VTT", "Tous les téléchargements : WAV, SRT, VTT"],
  ["Every download: MP3, WAV, SRT, VTT", "Every download: WAV, SRT, VTT"],
  ["MP3 and WAV downloads", "WAV downloads"],
  ["Descargas gratis en MP3 y WAV", "Descargas gratis en WAV"],
  ["Téléchargements MP3 et WAV gratuits", "Téléchargements WAV gratuits"],
  ["Download MP3", "Download WAV"],
  ["MP3-, WAV- und Untertitel-Dateien", "WAV- und Untertitel-Dateien"],
  ["Los archivos MP3, WAV y de subtítulos", "Los archivos WAV y de subtítulos"],
  ["Les fichiers MP3, WAV et de sous-titres", "Les fichiers WAV et de sous-titres"],
];
for (const f of files) {
  let s = await readFile(f, "utf8"), n = s;
  for (const [a, b] of pairs) n = n.split(a).join(b);
  if (n !== s) { await writeFile(f, n); console.log("updated " + f); }
}
