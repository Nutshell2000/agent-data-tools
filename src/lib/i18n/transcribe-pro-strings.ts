// /transcribe-pro in other languages, step B of the i18n plan: the search title (<= 60 characters) and description
// (<= 160) first, so the page can join the hreflang cluster as soon as its body is translated. English is the source,
// as lib/voice-pro.ts writes it today; hours and price are computed by the page (voiceProHours, VOICE_PRO_CENTS).
// tests/i18n.test.cjs checks the lengths with a three-digit hour count and the owner's rules per language.
import type { Lang } from "./locales";

export interface ProMeta { title: (brand: string, hours: number, price: string) => string; description: (hours: number, price: string) => string }

export const TRANSCRIBE_PRO_META: Record<Lang, ProMeta> = {
  en: {
    title: (b, h, p) => `${b} Transcribe Pro: ${h} hours a month for ${p}`,
    description: (h, p) => `Audio and video to text on our servers, with SRT and VTT subtitles in 90+ languages. ${p} a month is about ${h} hours. No account, cancel any time.`,
  },
  es: {
    title: (b, h, p) => `Transcribe Pro: ${h} horas al mes por ${p} | ${b}`,
    description: (h, p) => `Audio y vídeo a texto en nuestros servidores, con subtítulos SRT y VTT en más de 90 idiomas. ${p} al mes, unas ${h} horas. Sin cuenta; cancela cuando quieras.`,
  },
  de: {
    title: (b, h, p) => `Transcribe Pro: ${h} Stunden im Monat für ${p} | ${b}`,
    description: (h, p) => `Audio und Video in Text auf unseren Servern, mit SRT- und VTT-Untertiteln in über 90 Sprachen. ${p} im Monat, etwa ${h} Stunden. Ohne Konto, jederzeit kündbar.`,
  },
  fr: {
    title: (b, h, p) => `Transcribe Pro : ${h} heures par mois pour ${p} | ${b}`,
    description: (h, p) => `Audio et vidéo en texte sur nos serveurs, sous-titres SRT et VTT en plus de 90 langues. ${p} par mois : environ ${h} heures. Sans compte, sans engagement.`,
  },
  sv: {
    title: (b, h, p) => `Transcribe Pro: ${h} timmar i månaden för ${p} | ${b}`,
    description: (h, p) => `Ljud och video till text på våra servrar, med SRT- och VTT-undertexter på 90+ språk. ${p} i månaden, cirka ${h} timmar. Utan konto, avsluta när du vill.`,
  },
  nl: {
    title: (b, h, p) => `Transcribe Pro: ${h} uur per maand voor ${p} | ${b}`,
    description: (h, p) => `Audio en video naar tekst op onze servers, met SRT- en VTT-ondertiteling in 90+ talen. ${p} per maand, circa ${h} uur. Zonder account, opzeggen wanneer je wilt.`,
  },
  lt: {
    title: (b, h, p) => `Transcribe Pro: ${h} valandų per mėnesį už ${p} | ${b}`,
    description: (h, p) => `Garsas ir vaizdas į tekstą serveriuose, su SRT ir VTT subtitrais daugiau nei 90 kalbų. ${p} per mėnesį, apie ${h} valandų. Be paskyros, atšaukite kada norite.`,
  },
  th: {
    title: (b, h, p) => `Transcribe Pro: ${h} ชั่วโมงต่อเดือนในราคา ${p} | ${b}`,
    description: (h, p) => `เสียงและวิดีโอเป็นข้อความบนเซิร์ฟเวอร์ของเรา พร้อมซับไตเติล SRT และ VTT ในมากกว่า 90 ภาษา ${p} ต่อเดือน ประมาณ ${h} ชั่วโมง ไม่ต้องมีบัญชี ยกเลิกได้ทุกเมื่อ`,
  },
  pt: {
    title: (b, h, p) => `Transcribe Pro: ${h} horas por mês por ${p} | ${b}`,
    description: (h, p) => `Áudio e vídeo para texto em nossos servidores, com legendas SRT e VTT em mais de 90 idiomas. ${p} por mês, cerca de ${h} horas. Sem conta, cancele quando quiser.`,
  },
  ru: {
    title: (b, h, p) => `Transcribe Pro: ${h} часов в месяц за ${p} | ${b}`,
    description: (h, p) => `Аудио и видео в текст на наших серверах, с субтитрами SRT и VTT более чем на 90 языках. ${p} в месяц — около ${h} часов. Без аккаунта, отмена в любой момент.`,
  },
  zh: {
    title: (b, h, p) => `Transcribe Pro：每月 ${h} 小时，${p} | ${b}`,
    description: (h, p) => `在我们的服务器上把音视频转成文字，提供 90 多种语言的 SRT 和 VTT 字幕。${p} / 月，约 ${h} 小时。无需账户，可随时取消。`,
  },
  uk: {
    title: (b, h, p) => `Transcribe Pro: ${h} годин на місяць за ${p} | ${b}`,
    description: (h, p) => `Аудіо й відео в текст на наших серверах, із субтитрами SRT і VTT понад 90 мовами. ${p}/місяць — близько ${h} годин. Без облікового запису, скасувати будь-коли.`,
  },
  hi: {
    title: (b, h, p) => `Transcribe Pro: ${h} घंटे महीने में ${p} | ${b}`,
    description: (h, p) => `हमारे सर्वर पर ऑडियो और वीडियो टेक्स्ट में, 90 से अधिक भाषाओं में SRT और VTT सबटाइटल के साथ। ${p} महीने में, लगभग ${h} घंटे। बिना खाते, कभी भी रद्द करें।`,
  },
  id: {
    title: (b, h, p) => `Transcribe Pro: ${h} jam per bulan ${p} | ${b}`,
    description: (h, p) => `Audio/video jadi teks di server kami, dengan subtitle SRT dan VTT dalam lebih dari 90 bahasa. ${p} per bulan, sekitar ${h} jam. Tanpa akun, batalkan kapan saja.`,
  },
};
