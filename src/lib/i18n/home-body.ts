// Every visible string of the homepage body (lib/home-page.ts landingPage), by language (26 Nov 2026).
// English is the source and is the live copy verbatim; the 13 other languages are the translation of it.
//
// The navigation, the menu and the language switcher keep living in home-<lang>.ts (HOME_STRINGS) — this file is
// only the page body, so the two stay independently reviewable.
//
// Rules that hold in every language, exactly as on the rest of the site (tests/i18n.test.cjs scans for them):
// no rival names, no "AI" labels on our own products, no speed claims, no refund or money-back promise, no
// commercial-use promise, no accounts promised, and the free tier is never called "unlimited" — the owner's
// convention is "no monthly cap" (the free work runs on the visitor's own device). Prices stay in US dollars.
//
// Strings may carry the same <a> anchors as the English block, translated around them: a translator never
// changes an href, and tests/i18n.test.cjs fails a language whose anchors differ from the English ones.
import type { Lang } from "./locales";

export interface HomeTile { readonly h3: string; readonly p: string }

export interface HomeBody {
  /** SEO title with the brand; at most 60 characters. */
  title: (brand: string) => string;
  /** Meta description with the voice and language counts; at most 160 characters. */
  description: (voices: number, languages: number) => string;
  skip: string;
  signIn: string;
  /** The hero's two lines: the sentence and the accented continuation. */
  heroH1: string;
  heroAccent: string;
  heroSub: string;
  heroCta: string;
  heroAfter: string;
  /** The four hero facts; the counts arrive as arguments. */
  factVoices: (voices: number, languages: number) => string;
  factFree: string;
  factNoAccount: string;
  factPlans: string;
  factPlansLink: string;
  hearTitle: string;
  hearSub: (voices: number, languages: number) => string;
  workTitle: string;
  tileGo: string;
  tiles: readonly [HomeTile, HomeTile, HomeTile, HomeTile, HomeTile, HomeTile];
  directorH3: string;
  directorP: string;
  directorCta: string;
  guidesLead: string;
  guidesLink: string;
  noteTitle: string;
  noteP: string;
  noteCta: string;
  faqTitle: string;
  /** Four question/answer pairs; the answers may carry the English anchors, translated around them. */
  faq: readonly (readonly [string, string])[];
  footer: Readonly<{ pricing: string; guides: string; contact: string; terms: string; privacy: string; refunds: string }>;
  /**
   * The ten "Use cases" links in the top bar, in the same order as USES in home-page.ts (29 Nov 2026: they were
   * English in every language, so a non-English top bar opened into an English list).
   */
  uses: readonly [string, string, string, string, string, string, string, string, string, string];
  /** The footer's link to the comparison page, and the line that names who makes Glyphcall. */
  alternatives: string;
  madeBy: string;
}

const EN: HomeBody = {
  title: (brand) => `Free text to speech, audiobooks and transcripts | ${brand}`,
  description: (voices, languages) => `Free text to speech with ${voices} voices in ${languages} languages, audiobooks, podcasts, transcription and subtitles in one studio. Runs in your browser, no account.`,
  skip: "Skip to content",
  signIn: "Sign in",
  heroH1: "Turn words into sound.",
  heroAccent: "Make it in Studio.",
  heroSub: "Create voiceovers and transcribe short recordings free on your device. Audiobooks, podcasts and audio cleanup are included with a $1 pack or a monthly plan.",
  heroCta: "Open Studio free",
  heroAfter: "Start without an account. Free browser tools run on your device.",
  factVoices: (voices, languages) => `${voices} voices in ${languages} languages`,
  factFree: "Free on your device",
  factNoAccount: "No account needed",
  factPlans: "Paid plans from $1 · ",
  factPlansLink: "See pricing",
  hearTitle: "Hear the voices",
  hearSub: (voices, languages) => `${voices} voices in ${languages} languages, made in the browser. Press one to listen.`,
  workTitle: "One Studio for the whole audio job.",
  tileGo: "Open in Studio",
  tiles: [
    { h3: "Text to speech", p: "Browse the voice library, try favorites, shape your narration and export audio." },
    { h3: "Audiobooks", p: "Shape narration chapter by chapter, adjust pronunciations and export your audiobook." },
    { h3: "Podcast dialogue", p: "Write each speaker’s lines, give each a voice and shape the episode." },
    { h3: "Transcripts and subtitles", p: "Transcribe recordings, edit captions and export text or subtitles. A paid plan adds long-recording summaries and to-do lists." },
    { h3: "Clean audio", p: "Reduce background noise, compare the result and export a cleaner recording." },
    { h3: "Projects and files", p: "Reopen an audiobook or podcast project, and keep saved work on your device." },
  ],
  directorH3: "Making something from scratch?",
  directorP: "Studio Director helps turn a creative brief into a production plan and script. Save drafts, refine them and restore earlier versions. Pro feature.",
  directorCta: "Explore Studio Director",
  guidesLead: "Need a walkthrough?",
  guidesLink: "Browse the voice and audio how-to guides",
  noteTitle: "A creative workspace for everything you want to say.",
  noteP: "Turn a book into chaptered audio, shape a script into a multi-voice conversation, or add subtitles to a recording. Create, listen and export in one focused Studio, with free processing right in your browser.",
  noteCta: "Create in Studio",
  faqTitle: "Getting started",
  faq: [
    ["Can I explore Studio without making an account?", "Yes. Open Studio and explore the available tools. Some hosted voice and Pro features are paid; Studio shows the relevant price before a paid action."],
    ["What can I make in Studio?", "Create voiceovers, prepare audiobook chapters, draft multi-speaker podcast dialogue, transcribe recordings, edit subtitles and clean audio. Workflows and availability vary by feature."],
    // "$3" is the Starter plan's monthly price (lib/credits.ts PLAN_LADDER); the translations keep the same token.
    ["What does it cost?", `Short text to speech and short transcripts are free, with no account. Audiobooks, podcasts, subtitles, clean audio and longer jobs need a plan from $3 a month, or a $1 pack. See <a href="/pricing">Pricing</a>.`],
    ["Where do I find setup help?", `Browse the <a href="https://voice.glyphcall.com/how-to/">voice and audio how-to guides</a> for practical walkthroughs, or <a href="/contact">contact support</a> if you get stuck.`],
  ],
  footer: { pricing: "Pricing", guides: "Guides", contact: "Contact", terms: "Terms", privacy: "Privacy", refunds: "Refunds" },
  uses: ["PDF to audio", "EPUB to audiobook", "Read a PDF aloud", "Podcast from a script", "Text to MP3", "Voice-over for videos", "Free voice generator", "Read text aloud", "Subtitles for a video", "Speech to text"],
  alternatives: "Alternatives",
  madeBy: "Glyphcall is made by SpellzCode",
};

export { EN as EN_BODY };

import { DE as DE_BODY } from "./home-body-de";
import { ES as ES_BODY } from "./home-body-es";
import { FR as FR_BODY } from "./home-body-fr";
import { SV as SV_BODY } from "./home-body-sv";
import { NL as NL_BODY } from "./home-body-nl";
import { LT as LT_BODY } from "./home-body-lt";
import { TH as TH_BODY } from "./home-body-th";
import { PT as PT_BODY } from "./home-body-pt";
import { RU as RU_BODY } from "./home-body-ru";
import { ZH as ZH_BODY } from "./home-body-zh";
import { UK as UK_BODY } from "./home-body-uk";
import { HI as HI_BODY } from "./home-body-hi";
import { ID as ID_BODY } from "./home-body-id";

/** The homepage body in every language. A language missing here falls back to English in home-page.ts. */
export const HOME_BODY: Record<Lang, HomeBody> = {
  en: EN, de: DE_BODY, es: ES_BODY, fr: FR_BODY, sv: SV_BODY, nl: NL_BODY, lt: LT_BODY, th: TH_BODY,
  pt: PT_BODY, ru: RU_BODY, zh: ZH_BODY, uk: UK_BODY, hi: HI_BODY, id: ID_BODY,
};