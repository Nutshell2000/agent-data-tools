// Focused product pages for people who arrive from a search engine: one page per product, written for a developer
// deciding in ten seconds. What it does, a way to try it, the request in curl, Python and Node, the answer, and the
// monthly plan first. The tool pages (/tools/<slug>) stay the reference; these are the front door.
//
// Why (audit of 14 Nov 2026): every solo API seller found above $1,000 a month sells a focused product by monthly
// plan from its own pages, found through search, while our pages opened with payment protocols. Copy here may only
// restate what the tools' own descriptions and limits say. Prices and call counts are computed from the catalog and
// the plans, never typed, so a price change cannot leave a wrong number on a page.
import { HOSTED_LANGUAGES_TEXT, HOSTED_LANGUAGE_COUNT, HOSTED_VOICE_COUNT } from "./hosted-voices";
import { ENDPOINTS, SERVICE_NAME, exampleParams, toolSlug, type Endpoint } from "../endpoints";
import { TOOL_COUNT } from "../endpoints";
import { FREE_KEY_CALLS, WEB_PACKS, WEB_PLANS, PLAN_PORTAL_URL, callsAt, paymentLinkForTool } from "./credits";
import { keyPrice } from "./key-prices";
import { FREE_CALLS_PER_CALLER } from "./free-calls";
import { TRY_FORM_CSS, tryForm } from "./try-form";
import { COMPANY_FOOTER } from "./legal";
import { webApplicationScript } from "./app-jsonld";
import { VOICE_CONSOLE_CSS, VOICE_SITE, voiceConsole, voiceConsoleScript } from "./voice-console";
import { metaDescription, seoTitle } from "./seo-text";

/** Which product pages carry the free voice console, and the tab it opens on. */
const VOICE_CONSOLE_FIRST: Record<string, "tts" | "stt"> = { "/transcribe": "stt", "/text-to-speech": "tts" };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const jsonLd = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

export interface Product {
  /** URL path of the page, without the leading slash. */
  slug: string;
  /** The search phrase: page title and h1. */
  name: string;
  /** One sentence under the h1: input, output, how. */
  tagline: string;
  /** The tool the page sells first: its example drives the code samples and the try form. */
  tool: string;
  /** Other tools the same key covers, shown as "also included". */
  also: readonly string[];
  /** Three or four short benefits, each a fact from the tool's description. */
  points: readonly string[];
  /** What it does not do, stated plainly. */
  limits: readonly string[];
  /** The noun a plan is counted in ("PDFs", "pages", "checks"). */
  unit: string;
  faq: readonly (readonly [string, string])[];
  /** Guides to link, by slug. */
  guides: readonly string[];
  /** The main tool also takes the file itself in a POST body (lib/pdf-upload.ts). */
  upload?: boolean;
  /** Further pages of the product: path and link text. */
  more?: readonly (readonly [string, string])[];
  /** Show the "read a list" section: worker-pool code for many URLs, the sitemap flow and the measured bulk run. */
  batch?: boolean;
}

/**
 * The bulk run quoted on the bulk reader page (18 Nov 2026): 100 current Hacker News links read through the same
 * extract() code from the owner's PC, 8 at a time. Rerun and update together; the page says where it was measured.
 */
export const BULK_RUN = { date: "18 Nov 2026", urls: 100, ok: 82, concurrency: 8, wallSeconds: 19, p50Ms: 350, p90Ms: 774, botBlocked: 9, jsOnly: 6, timeouts: 2, notFound: 1 } as const;

export const PRODUCTS: readonly Product[] = [
  {
    slug: "pdf-to-text-api",
    name: "PDF to text API",
    tagline: "Send a PDF as a URL or as a file, get its text back as JSON, page by page. One request, no SDK.",
    upload: true,
    tool: "/pdf/text",
    also: ["/extract", "/arxiv/search"],
    points: [
      "Text per page, with the title, author and page count",
      "Read only the pages you need: a first page and a page count, up to 200 pages a call",
      "A public URL or the file itself, up to 10 MB; arXiv abstract links work as they are",
      "Uploaded files are read in memory for the one request and not stored",
      "A file that cannot be read (scanned, encrypted, not a PDF) is never charged",
    ],
    limits: [
      "No OCR: it reads the text layer, so a scanned PDF without one returns little or nothing (and is not charged).",
      "No password-protected or encrypted files, and no pages behind a login.",
    ],
    unit: "PDFs",
    faq: [
      ["Does it OCR scanned PDFs?", "No. It extracts the text layer. A scanned file without one fails and is not charged."],
      ["How large can the PDF be?", "Up to 10 MB, and up to 200 pages in one call. Ask for a first page and a page count to read a long report in parts."],
      ["Can I send a file instead of a URL?", "Yes. POST the file as application/pdf, as a multipart form field named file, or as base64 in JSON, up to 10 MB. firstPage, pages and maxChars go in the query string or as form fields."],
      ["What happens to a file I upload?", "It is read in memory to answer that one request and then dropped. It is not written to any store or cache and is never fetched again."],
      ["What happens when the site blocks the download?", "The Internet Archive's dated copy is read when there is one, then a paper's open-access copy by its DOI, then a hosted browser read; the answer says which. If nothing can be read, the call is not charged."],
      ["Is there a subscription?", "There is a monthly plan and there are one-off credit packs. Both give one API key; a plan adds credits each month and unused credits stay."],
    ],
    guides: ["pdf-to-text-api-python", "pdf-to-text-api-nodejs", "pdf-to-text-api", "extract-text-from-pdf-url", "pdf-parser-api-for-llm-and-rag", "arxiv-paper-to-text-api"],
  },
  // 18 Nov 2026 (owner: "Cheap bulk reader pitch"): the batch research found the largest open batch job on Base is page
  // reading wired into an agent by its developer (16,000+ reads in two days by one buyer). Listed before the Markdown page
  // so PRODUCT_FOR_TOOL keeps sending /extract's tool page to the Markdown page.
  {
    slug: "bulk-web-reader-api",
    name: "Bulk web page reader API",
    tagline: "Read thousands of web pages as clean Markdown or text for an LLM: one GET per URL, run as many in parallel as you like, pay only for pages that read.",
    tool: "/extract",
    also: ["/sitemap", "/extract/rendered", "/contents", "/pdf/text"],
    batch: true,
    points: [
      "Main content as Markdown or plain text with headings, tables, code blocks and links; menus and footers left out",
      "No rate limit on our side: run a worker pool over your list and keep going",
      "Bot-blocked, empty, JavaScript-only and missing pages are never charged, so a messy list costs only what it reads",
      "A whole site from its sitemap: list the URLs, then read them",
    ],
    limits: [
      "Public pages only: no logins or paywalls.",
      "Sites that block automated readers stay blocked; the call fails and is not charged.",
      "The bulk reader does not run JavaScript; single-page apps need the rendered reader, which costs more per page.",
    ],
    unit: "pages",
    faq: [
      ["Is there a rate limit?", "Not on our side. Each page is one GET; run them in parallel. The sites you read may slow down or block heavy traffic from one reader, so spread a large list over many sites or keep a few requests per site at a time."],
      ["What does a failed page cost?", "Nothing. Pages that block bots, need JavaScript, are empty, time out or are missing answer an error and are not charged."],
      ["Can an agent pay per page without a key?", "Yes. An agent with its own wallet can pay for each page as it reads it; the For AI agents section below has the details."],
      ["How do I read a whole site?", "Read its sitemap with the sitemap tool (up to 100 URLs a call, with an offset to page through), then read each URL."],
      ["Is there a subscription?", "There is a monthly plan and there are one-off credit packs. Both give one API key; a plan adds credits each month and unused credits stay."],
    ],
    guides: ["url-to-markdown-api", "sitemap-parser-api"],
  },
  {
    slug: "web-page-to-markdown-api",
    name: "Web page to Markdown API",
    tagline: "Send a page URL, get clean Markdown or text for an LLM: main content, headings, tables, code blocks and links.",
    tool: "/extract",
    also: ["/extract/rendered", "/pdf/text", "/sitemap"],
    points: [
      "Main content as Markdown or plain text, with code blocks, tables, links and headings kept",
      "Up to 100,000 output characters a call (20,000 by default), or one section by its ID",
      "Pages that build their content with JavaScript: the rendered reader loads them in a real browser",
      "Empty pages, browser challenges and errors are never charged",
    ],
    limits: [
      "Public pages only: no logins or paywalls.",
      "The static reader does not run JavaScript; use the rendered reader for single-page apps.",
    ],
    unit: "pages",
    faq: [
      ["Does it render JavaScript?", "The static reader does not. The rendered reader loads the page in a real browser first and returns the same output; it costs more per call."],
      ["How much of a page do I get?", "20,000 characters by default and up to 100,000 a call. Pass a section ID to read one part of a long page."],
      ["What is not charged?", "Empty pages, missing sections, browser challenges and errors."],
      ["Is there a subscription?", "There is a monthly plan and there are one-off credit packs. Both give one API key; a plan adds credits each month and unused credits stay."],
    ],
    guides: ["url-to-markdown-api", "sitemap-parser-api"],
  },
  {
    slug: "company-check-api",
    name: "Company check API",
    tagline: "Check a business before you invoice or pay it: EU VAT number, Swedish, Norwegian, Finnish and French company registers, and the OFAC sanctions list. One GET request each.",
    tool: "/vat/validate",
    also: ["/se/company", "/no/company", "/fi/company", "/fr/company", "/sanctions/check", "/lei/lookup"],
    points: [
      "EU VAT numbers checked against the European Commission's VIES service, with the registered name and address where the member state shares them",
      "Company registers of Sweden, Norway, Finland and France: legal form, status, bankruptcy or liquidation, registration date, industry codes, address",
      "OFAC SDN screening of a person or company name, with a block, review or pass verdict",
      "Legal Entity Identifiers from GLEIF by LEI or company name",
    ],
    limits: [
      "Register facts only: this is not a credit report and gives no credit score.",
      "Sanctions screening is an aid, not legal advice; it covers the OFAC SDN list.",
    ],
    unit: "checks",
    faq: [
      ["Which countries are covered?", "VAT validation covers every EU member state and Northern Ireland through VIES. The company registers are Sweden (Bolagsverket and SCB), Norway (Brønnøysund), Finland (PRH) and France (Sirene)."],
      ["Is this a credit report?", "No. It returns facts from public registers: names, legal form, status, dates, industry codes and addresses. No credit score and no personal data about owners."],
      ["How fresh is the data?", "Norway, Finland and France are read live from the register. Sweden is the register's weekly open data. VAT numbers are checked live against VIES."],
      ["Is there a subscription?", "There is a monthly plan and there are one-off credit packs. Both give one API key; a plan adds credits each month and unused credits stay."],
    ],
    guides: ["eu-vat-number-validation-api", "eu-vat-number-validation-api-python", "eu-vat-number-validation-api-nodejs", "eu-vat-number-validation-api-php", "company-lookup-api", "ofac-wallet-screening-api"],
    more: [["/vat-number-check", "VAT number formats and a live check for every EU country"], ["/company-register", "Company registers of Sweden, Norway, Finland and France: number formats and a live lookup"]],
  },
  // The document toolkit (14 Nov 2026), for people who build automations and hold a file, not a link. Research of that
  // day (reports\Focused API product for 10k monthly.md): inside n8n, Make and Power Automate the installs go to
  // document conversion, and field extraction is what sellers there price per document.
  {
    slug: "invoice-data-extraction-api",
    name: "Invoice data extraction API",
    tagline: "Send an invoice, receipt or any document and the field names you want; get them back as JSON. PDF, Word, Excel, scans and photos. One request, no template to train.",
    tool: "/document/extract",
    also: ["/document/text", "/pdf/text"],
    points: [
      "You name the fields (invoice_number, total, due_date, supplier…) and get one JSON object; a value the file does not state comes back as null, never guessed",
      "Reads PDF, Word (.docx), Excel (.xlsx) and PowerPoint (.pptx) files, and scans or photos (PNG, JPEG, WebP) by OCR",
      "Send the file itself in a POST body or give its public URL; up to 10 MB (images 3 MB)",
      "A file that cannot be read is never charged",
    ],
    limits: [
      "An AI model reads the file: check amounts and dates that matter before you act on them.",
      "It reads the first 24,000 characters of a file, and at most three pages of a scanned PDF.",
      "Old .doc, .xls and .ppt files and password-protected files are refused; save them in the current format first.",
    ],
    unit: "documents",
    faq: [
      ["Do I have to set up a template per supplier?", "No. You send the field names with each request and the model finds them in the file, whatever its layout or language."],
      ["Does it read scanned invoices and photos?", "Yes, by OCR: PNG, JPEG and WebP images up to 3 MB, and scanned PDFs whose pages are stored as JPEG images, which is how scanners write them. At most three pages of a scan in one call."],
      ["What happens to a field that is not in the document?", "It comes back as null and is listed under missing. The model is told never to guess."],
      ["Are my files stored?", "No. A file sent in a request is held in memory for that request only. It is not stored, cached or logged."],
      ["Can I use it in n8n, Make or Power Automate?", "Yes. It is one HTTP request with the file as the body, and there is an n8n community node, n8n-nodes-agent-data-tools, with an Extract Fields action."],
      ["Is there a subscription?", "There is a monthly plan and there are one-off credit packs. Both give one API key; a plan adds credits each month and unused credits stay."],
    ],
    guides: [],
  },
  {
    slug: "document-to-text-api",
    name: "Document to text API",
    tagline: "Turn Word, Excel, PowerPoint and PDF files, scans and photos into clean Markdown or plain text. Send the file or its URL; one request, no SDK.",
    tool: "/document/text",
    also: ["/document/extract", "/pdf/text", "/extract"],
    points: [
      "Word (.docx) with its headings, lists and tables kept as Markdown",
      "Excel (.xlsx) with each sheet as a table; PowerPoint (.pptx) slide by slide",
      "PDFs by their text layer; scanned PDFs and images (PNG, JPEG, WebP) by OCR",
      "Send the file itself in a POST body or give its public URL; up to 10 MB (images 3 MB)",
    ],
    limits: [
      "Old .doc, .xls and .ppt files and password-protected files are refused and not charged.",
      "Excel cells hold the values the file stores: a formula's last result, and dates as Excel's day numbers.",
      "OCR reads at most three pages of a scanned PDF in one call, and is read by an AI model: check what matters.",
    ],
    unit: "documents",
    faq: [
      ["Which file types does it read?", "Word .docx, Excel .xlsx, PowerPoint .pptx, PDF, and PNG, JPEG and WebP images. The kind of file is read from the file itself, not from its name."],
      ["Does it OCR scanned files?", "Yes. Images, and scanned PDFs whose pages are stored as JPEG images, are read by a vision model, up to three pages of a scan in one call."],
      ["Can I send a file instead of a URL?", "Yes. POST the file as the request body, as a multipart form field named file, or as base64 in JSON."],
      ["Are my files stored?", "No. A file sent in a request is held in memory for that request only. It is not stored, cached or logged."],
      ["Is there a subscription?", "There is a monthly plan and there are one-off credit packs. Both give one API key; a plan adds credits each month and unused credits stay."],
    ],
    guides: [],
  },

  // Our own search indexes (14 Nov 2026, the beat-Exa plan). The figures come from
  // business/research-2026-11-14-biggest-earners/benchmark-eu-law-vs-exa-2026-11-14.md; rerun the benchmark before changing them.
  {
    slug: "eu-law-search-api",
    name: "LexGlyph: EU law search API",
    tagline: "Ask a compliance question in plain words, in any EU language; LexGlyph returns the exact EU articles that answer it, with act, article number, full text and the EUR-Lex link. GDPR, AI Act, DSA, DMA, NIS2, DORA, MiCA, VAT and more.",
    tool: "/law/search",
    also: ["/company/search", "/vat/validate"],
    points: [
      "185 EU acts article by article and recital by recital, in their latest consolidated English and Swedish text: the Treaties and Charter, data, AI, employment, competition, procurement, company, financial, IP, consumer, tax, trade and environmental law",
      "Every result cites the act and article, with its heading, full text, EUR-Lex link and the version it comes from; with answer=true every sentence quotes the provision it rests on, checked word for word, with a pinpoint citation such as Article 6(1)(f)",
      "Our own index (keyword and meaning search, reranked), hosted in the EU: no outside search engine in between",
      "On 102 held-out compliance questions the right article came first for 74 and was in our top 5 for 94; on 102 held-out questions across 15 practice areas (English and Swedish) it was in the top 5 for 92 (18 Nov 2026, 185 acts)",
    ],
    limits: [
      "Not legal advice: only the Official Journal text is authentic.",
      "EU acts only, in English and Swedish; national laws and case law are not indexed yet.",
    ],
    unit: "searches",
    faq: [
      ["Which acts are covered?", "185 acts: the Treaties (TEU, TFEU) and the Charter; GDPR, the AI Act, DSA, DMA, NIS2, DORA, MiCA and the Data Act; employment law (working time, transfers of undertakings, collective redundancies, equal treatment); competition and State aid (Regulation 1/2003, the Merger Regulation, the block exemptions); public procurement; company law, audit and anti-money-laundering; MiFID II, MAR, the Prospectus Regulation, CRR and EMIR; trade marks, designs, copyright and trade secrets; Rome I and II, Brussels Ia and consumer law; VAT and corporate tax directives; customs, export control and sanctions; REACH, waste and emissions trading."],
      ["How current is the text?", "Each act is the latest consolidated version in force when the index was built (monthly), and every result names that version. Recitals come from the text as published in the Official Journal."],
      ["How is it different from a web search?", "A web search returns pages about the law. This returns the provision itself: on 102 held-out questions the right article came first for 74 and was in the top 5 for 94."],
      ["Can I limit the search to one act?", "Yes: act=GDPR (or the full name, or the CELEX number). kind=article or kind=recital narrows further."],
      ["Is there a subscription?", "There is a monthly plan and there are one-off credit packs. Both give one API key; a plan adds credits each month and unused credits stay."],
    ],
    guides: [],
    more: [["/lexglyph", "Search LexGlyph free, no account"], ["/company-check-api", "Company check API"]],
  },
  {
    slug: "eu-sanctions-screening-api",
    name: "EU sanctions screening API",
    tagline: "Screen a person or company name against the EU consolidated financial sanctions list, the UN Security Council list, the UK Sanctions List and OFAC in one call; screen a crypto address against OFAC. Every match names its list, list ID and programme.",
    tool: "/sanctions/check",
    also: ["/pack/kyb-eu", "/company/search", "/lei/lookup", "/vat/validate"],
    points: [
      "Four official lists in one call: EU (about 6,300 entries), UN (about 1,000), UK (about 6,400) and OFAC SDN (about 18,000), with aliases",
      "Every match carries its list, the list's own reference (EU.7510.16, RUS0251, QDe.004…), the programme or regime and a match strength",
      "Every answer states each list's own date, so you can show which version you screened against",
      "Lists refreshed every six hours from the official files; choose lists=eu, un, uk or ofac to screen against only some",
      "Crypto addresses are checked against OFAC, the only one of the four that publishes them",
    ],
    limits: [
      "A screening aid, not legal advice: confirm any match against the official record before acting.",
      "Name matching is by words (every word of the query in a listed name or alias); it does not guess spelling variants.",
    ],
    unit: "checks",
    faq: [
      ["Which lists are checked?", "By default all four: the EU consolidated list of persons, groups and entities subject to EU financial sanctions, the UN Security Council Consolidated List, the UK Sanctions List published by the FCDO, and the US Treasury's OFAC SDN list. lists=eu,uk (any mix) narrows it."],
      ["How fresh are the lists?", "The official files are read every six hours. Each answer gives every list's own publication date; the EU file is regenerated only when the list changes, so its date can be weeks old and still current."],
      ["What does a match mean?", "verdict is block when a crypto address is on OFAC's list, review when a name matches (it may be a namesake), and pass when nothing matched. A person should review every review."],
      ["Can I screen a wallet address against EU sanctions?", "The EU, UN and UK lists publish no crypto addresses, so an address is checked against OFAC; give the owner's name to screen them against the other three."],
      ["Is there a subscription?", "There is a monthly plan and there are one-off credit packs. Both give one API key; a plan adds credits each month and unused credits stay."],
    ],
    guides: [],
    more: [["/eu-law-search-api", "EU law search API"], ["/company-check-api", "Company check API"]],
  },
  // Glyphcall Voice (14 Nov 2026, business/voice-plan-2026-11-14/plan.md). Rival figures stay off these pages: every
  // claim here is about our own tools. ElevenLabs' own page (14 Nov): Scribe $0.20/hour, Flash $0.04 per 1,000 characters.
  {
    slug: "speech-to-text-api",
    name: "Speech to text API",
    tagline: "Send an audio file, get the transcript, subtitles (SRT or VTT) and word timings back. Up to an hour of audio for $0.05. Works with the request formats most voice apps already use.",
    upload: true,
    tool: "/transcribe",
    also: ["/transcribe/long", "/ai/summarize-text", "/ai/translate"],
    points: [
      "Whisper large-v3-turbo in 90+ languages, language detected or named",
      "Subtitles as SRT or WebVTT, and timed segments and words, in the same call",
      "Short clips in any common format up to 5 MB for $0.01; up to 60 minutes of MP3 or WAV (25 MB) for $0.05 with transcribe/long",
      "Drop-in for existing code: POST /v1/audio/transcriptions (OpenAI shape) and POST /v1/speech-to-text (ElevenLabs shape)",
      "Uploaded audio is held in memory for the one request and not stored; a file that cannot be read is never charged",
    ],
    limits: [
      "One speaker track: no speaker labels (diarization) yet.",
      "Files over 5 MB must be MP3 or WAV; other formats (M4A, OGG, WebM) work up to 5 MB.",
      "Machine transcription: names and rare words can be wrong. Check what matters.",
    ],
    unit: "transcriptions",
    // The free in-browser tool (Glyphcall Voice, Cloudflare Pages). Linked, never embedded: Hugging Face refuses model
    // downloads to pages served from *.workers.dev (found 14 Nov 2026).
    more: [[VOICE_SITE + "/transcribe", "Try it free in your browser: transcribe audio without an account (the file stays on your device)"]],
    faq: [
      ["How long can a recording be?", "Up to 60 minutes and 25 MB of MP3 or WAV in one call to /transcribe/long ($0.05). The file is cut into parts and the timings are joined, so subtitles cover the whole recording. Clips up to 5 MB in any common format go to /transcribe ($0.01)."],
      ["Can I keep my OpenAI or ElevenLabs code?", "Yes. Point the client's base URL here: POST /v1/audio/transcriptions takes OpenAI's request (file, language, response_format json, text, srt, vtt or verbose_json), and POST /v1/speech-to-text takes ElevenLabs' (file or cloud_storage_url, language_code, diarize for speaker labels). A prepaid key goes in Authorization: Bearer, X-API-Key or xi-api-key."],
      ["Which languages?", "The 90+ languages Whisper large-v3-turbo knows, Swedish, German, Spanish and French among them. Send language=sv to skip detection."],
      ["Are my files stored?", "No. A file sent in a request is held in memory for that request only. It is not stored, cached or logged."],
      ["Is there a subscription?", "There is a monthly plan and there are one-off credit packs. Both give one API key; a plan adds credits each month and unused credits stay."],
    ],
    guides: [],
  },
  {
    slug: "text-to-speech-api",
    name: "Text to speech API",
    tagline: `Send text, get one audio file back: ${HOSTED_VOICE_COUNT} natural voices in ${HOSTED_LANGUAGE_COUNT} languages (${HOSTED_LANGUAGES_TEXT}), or a low-cost English voice at $0.02 per 1,000 characters. Works with the request formats most voice apps already use.`,
    tool: "/text-to-speech",
    also: ["/text-to-speech/lite", "/ai/speech"],
    points: [
      "Up to 2,000 characters as one MP3 in a single call; longer text in several calls",
      `Natural voices (Deepgram Aura-2): ${HOSTED_VOICE_COUNT} in ${HOSTED_LANGUAGES_TEXT}, pick by name. Chinese and Korean are retired with MeloTTS (20 Nov 2026) and refused with 422.`,
      "Low-cost English voices (Aura-1) with text-to-speech/lite: $0.04 for up to 2,000 characters",
      "Drop-in for existing code: POST /v1/text-to-speech/{voice_id} (ElevenLabs shape; premade voice IDs map to a similar voice) and POST /v1/audio/speech (OpenAI shape)",
    ],
    limits: [
      `${HOSTED_LANGUAGE_COUNT} languages: ${HOSTED_LANGUAGES_TEXT}. Chinese and Korean were retired with MeloTTS (20 Nov 2026). The low-cost voices are English only.`,
      "MP3 in every language, WAV and PCM too; no streaming in parts, no voice cloning.",
    ],
    unit: "requests",
    more: [[VOICE_SITE + "/text-to-speech", "Try it free in your browser: text to speech without an account, WAV or MP3 download"]],
    faq: [
      ["Can I keep my ElevenLabs or OpenAI code?", "Yes. POST /v1/text-to-speech/{voice_id} takes ElevenLabs' request (text, model_id, output_format mp3_*), and ElevenLabs' premade voice IDs and names map to one of our voices of the same kind; the X-Voice header names it. The voice list, model list and key check ElevenLabs apps read on setup (GET /v1/voices, /v1/models, /v1/user) answer too. POST /v1/audio/speech takes OpenAI's request and voice names. Answers are MP3 by default; WAV, raw PCM, 8 kHz mu-law or A-law for phone lines (Twilio), Opus and FLAC on request, and a pronunciations list ({\"Nginx\":\"engine x\"}) says how to read names."],
      ["What does it cost?", "Up to 300 characters with a natural voice: $0.01 (ai/speech). Up to 2,000: $0.08 (text-to-speech). Up to 2,000 with the low-cost voice: $0.04 (text-to-speech/lite). Failed calls are never charged."],
      ["Can I clone a voice?", "No. The voices are the models' own; no one's voice is copied."],
      ["Is there a subscription?", "There is a monthly plan and there are one-off credit packs. Both give one API key; a plan adds credits each month and unused credits stay."],
    ],
    guides: [],

  },
];

const BY_SLUG = new Map(PRODUCTS.map((p) => [p.slug, p]));
const BY_PATH = new Map(ENDPOINTS.map((e) => [e.path, e as Endpoint]));
export const productBySlug = (slug: string) => BY_SLUG.get(slug);
export const productPaths = () => PRODUCTS.map((p) => `/${p.slug}`);
/** The product page that sells a tool, for links from its tool page. */
export const PRODUCT_FOR_TOOL: ReadonlyMap<string, Product> = new Map(PRODUCTS.map((p) => [p.tool, p] as const));

/** What a prepaid key pays for a tool: its key price where one exists, otherwise the listed price. */
const keyPriceOf = (e: Endpoint) => keyPrice(e.path, e.price);

/** Plans first, then packs: each with how many of the product's unit it pays for at the key price.
 *  28 Nov 2026 (the first-sale pass): every offer names the tool it belongs to in its client_reference_id, so the
 *  claim page can offer to finish the request the buyer came for — the same loop the paywall's card button runs. */
export function productOffers(p: Product, cardReady = true): { label: string; calls: string; url: string; monthly: boolean }[] {
  if (!cardReady) return [];
  const e = BY_PATH.get(p.tool)!;
  const price = keyPriceOf(e);
  const buy = (url: string) => paymentLinkForTool(url, p.tool);
  return [
    ...WEB_PLANS.map((plan) => ({ label: `$${plan.usdCents / 100} a month`, calls: callsAt(plan.credits, price), url: buy(plan.url), monthly: true })),
    ...WEB_PACKS.map((pack) => ({ label: `$${pack.usdCents / 100} once`, calls: callsAt(pack.credits, price), url: buy(pack.url), monthly: false })),
  ];
}

function samples(e: Endpoint, origin: string) {
  const pairs = exampleParams(e).map(([name, p]) => [name, String(p.example ?? "")] as const);
  const query = pairs.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  const url = `${origin}${e.path}`;
  const pyParams = pairs.map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join("\n");
  const jsParams = pairs.map(([k, v]) => `  ${k}: ${JSON.stringify(v)},`).join("\n");
  return {
    curl: `curl -H "Authorization: Bearer $API_KEY" \\\n  "${url}?${query}"`,
    python: `import os, requests\n\nr = requests.get(\n    "${url}",\n    params={\n${pyParams}\n    },\n    headers={"Authorization": f"Bearer {os.environ['API_KEY']}"},\n    timeout=60,\n)\nr.raise_for_status()\nprint(r.json())`,
    node: `const params = new URLSearchParams({\n${jsParams}\n});\nconst r = await fetch(\`${url}?\${params}\`, {\n  headers: { Authorization: \`Bearer \${process.env.API_KEY}\` },\n});\nif (!r.ok) throw new Error(await r.text());\nconsole.log(await r.json());`,
  };
}

/** The "read a list" section of a batch product: what a thousand pages cost, the measured run, and pool code. */
function batchSection(e: Endpoint, origin: string, keyPrice: string): string {
  const per = Number(keyPrice.replace(/[^0-9.]/g, ""));
  const thousand = `$${(per * 1000).toFixed(2).replace(/\.00$/, "")}`;
  const url = `${origin}${e.path}`;
  const r = BULK_RUN;
  const python = `import os, requests\nfrom concurrent.futures import ThreadPoolExecutor\n\nKEY = os.environ["API_KEY"]\nurls = [line.strip() for line in open("urls.txt") if line.strip()]\n\ndef read(url):\n    r = requests.get("${url}", params={"url": url, "format": "markdown"},\n                     headers={"Authorization": f"Bearer {KEY}"}, timeout=60)\n    return url, (r.json().get("markdown") if r.ok else None), r.status_code\n\nwith ThreadPoolExecutor(max_workers=8) as pool:\n    for url, md, status in pool.map(read, urls):\n        print(status, url, len(md or ""))  # failed pages are not charged`;
  const node = `const urls = (await import("node:fs")).readFileSync("urls.txt", "utf8").split("\\n").filter(Boolean);\nconst read = async (url) => {\n  const q = new URLSearchParams({ url, format: "markdown" });\n  const r = await fetch(\`${url}?\${q}\`, { headers: { Authorization: \`Bearer \${process.env.API_KEY}\` } });\n  return { url, status: r.status, markdown: r.ok ? (await r.json()).markdown : null };\n};\nlet i = 0;\nconst results = [];\nawait Promise.all(Array.from({ length: 8 }, async () => { while (i < urls.length) results.push(await read(urls[i++])); }));\nconsole.log(results.filter((x) => x.markdown).length, "of", urls.length, "read");`;
  const sitemap = `curl -H "Authorization: Bearer $API_KEY" \\\n  "${origin}/sitemap?url=https://www.sitemaps.org/sitemap.xml&maxUrls=100"\n# then read each entries[].url as above`;
  return `<h2>Read a list of URLs</h2>
<p>${esc(keyPrice)} a page with a key: ${esc(thousand)} for 1,000 pages that read, nothing for pages that fail. Each page is one GET, so a worker pool is all the batching you need.</p>
<p class="small">Measured ${esc(r.date)}: ${r.urls} current Hacker News links, ${r.concurrency} at a time, read by the same code from a home PC (not from our servers): ${r.ok} read, all ${r.urls} done in ${r.wallSeconds} s, median ${r.p50Ms} ms a page (90th percentile ${r.p90Ms} ms). The ${r.urls - r.ok} that failed (${r.botBlocked} sites blocking bots, ${r.jsOnly} JavaScript-only pages, ${r.timeouts} timeouts, ${r.notFound} missing page) would not have been charged.</p>
<h3>Python, 8 at a time</h3>
<pre><code>${esc(python)}</code></pre>
<h3>Node.js, 8 at a time</h3>
<pre><code>${esc(node)}</code></pre>
<h3>A whole site from its sitemap</h3>
<pre><code>${esc(sitemap)}</code></pre>
`;
}

const STYLE = `:root{--bg:#fff;--fg:#16181d;--muted:#5b616b;--card:#f5f6f8;--line:#e2e5ea;--accent:#0b57d0;--accent-fg:#fff;--ok:#0b6e4f;--grad:linear-gradient(100deg,#4f46e5,#0f766e)}
@media (prefers-color-scheme:dark){:root{--bg:#111316;--fg:#e9ebee;--muted:#a2a8b0;--card:#1a1d22;--line:#2b3037;--accent:#8ab4f8;--accent-fg:#0b1a33;--ok:#5fd0a5}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 system-ui,-apple-system,Segoe UI,sans-serif}
main{max-width:820px;margin:0 auto;padding:28px 16px 56px}nav.crumbs{color:var(--muted);font-size:.9rem;margin-bottom:18px}@media (max-width:720px){nav.crumbs a,main p a,main li a{display:inline-block;padding:11px 0;min-height:44px;line-height:22px}}
h1{font-size:2.1rem;line-height:1.15;margin:0 0 10px;letter-spacing:-.01em}.tag{font-size:1.15rem;color:var(--muted);margin:0 0 18px}
h2{font-size:1.25rem;margin:38px 0 10px}h3{font-size:1rem;margin:18px 0 4px}p{margin:8px 0}a{color:var(--accent)}
ul.points{list-style:none;padding:0;margin:0 0 8px}ul.points li{padding:5px 0 5px 26px;position:relative}ul.points li::before{content:"\\2713";position:absolute;left:2px;color:var(--ok);font-weight:700}
.actions{display:flex;flex-wrap:wrap;gap:10px;margin:18px 0 6px}.btn{display:inline-block;padding:11px 18px;border-radius:8px;border:1px solid var(--line);color:var(--fg);text-decoration:none;font-weight:600}
.btn.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-fg)}
pre{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:14px;overflow:auto;font-size:.85rem;line-height:1.5;margin:6px 0 14px}code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.plans{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:12px 0}.plan{border:1px solid var(--line);border-radius:10px;padding:14px;background:var(--card)}
.plan.lead{border-color:var(--accent)}.plan b{display:block;font-size:1.15rem}.plan span{display:block;color:var(--muted);margin:2px 0 10px}.plan a{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 18px;border-radius:999px;border:1px solid var(--accent);font-weight:650;color:var(--fg);background:var(--card)}.plan.lead a{background:var(--grad);border:0;color:#fff}
.small{color:var(--muted);font-size:.9rem}table{border-collapse:collapse;width:100%;font-size:.93rem}td,th{border-bottom:1px solid var(--line);padding:8px 6px;text-align:left;vertical-align:top}.wrap{overflow-x:auto}
footer{margin-top:40px;color:var(--muted);font-size:.9rem}`;

/**
 * The page. `tryIt` is true when a browser may run the main tool free here (the HTTP trial, or the capped PDF try);
 * `tryLabel` names a capped try. `guideTitle` resolves a guide slug to its phrase (the guides module imports
 * nothing from here, so the route passes it in).
 */
export function productPage(p: Product, origin: string, tryIt: boolean, guideTitle: (slug: string) => string | undefined, tryLabel?: string, cardReady = true, brand: string = SERVICE_NAME, freeKey = false): string {
  const e = BY_PATH.get(p.tool)!;
  const url = `${origin}/${p.slug}`;
  const s = samples(e, origin);
  const offers = productOffers(p, cardReady);
  const lead = offers.find((o) => o.monthly) ?? offers[0];
  const keyPrice = keyPriceOf(e);
  const example = JSON.stringify(e.outputExample, null, 2);
  const shown = example.length > 2500 ? `${example.slice(0, 2500)}\n…` : example;
  const title = seoTitle([`${p.name}: ${lead ? `from ${lead.label.replace(" once", "")}` : `${keyPrice} per call`}`, p.name], brand);
  const description = metaDescription(`${p.tagline} ${lead ? `${lead.label}: ${lead.calls} ${p.unit}.` : ""} Failed calls are never charged.`.slice(0, 300));
  const also = p.also.map((path) => BY_PATH.get(path)).filter((o): o is Endpoint => Boolean(o));
  const guides = p.guides.map((g) => [g, guideTitle(g)] as const).filter((g): g is readonly [string, string] => Boolean(g[1]));
  const params = Object.entries(e.params).filter(([name]) => name !== "only");
  const ld = {
    "@context": "https://schema.org", "@type": "WebAPI", name: p.name, description: p.tagline, url, documentation: `${origin}/tools/${toolSlug(e.path)}`,
    provider: { "@type": "Organization", name: brand, url: origin },
    offers: offers.map((o) => ({ "@type": "Offer", price: o.label.replace(/[^0-9.]/g, ""), priceCurrency: "USD", description: `${o.label}: ${o.calls} ${p.unit}` })),
  };
  const faqLd = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: p.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) };
  // The voice tools are outside the HTTP trial (they cost per call), so these two pages had no free try at all while
  // the front page promised one. They get the free in-browser console instead (lib/voice-console.ts).
  const voiceTry = VOICE_CONSOLE_FIRST[p.tool];
  const consoleHtml = voiceTry ? `<div id="try"><h2>Try it free, right here</h2><p class="small">Runs in your browser with open models, free for short text, with nothing uploaded. The API below does the same job on our servers for your app.</p>${voiceConsole({ id: "try-vc", first: voiceTry, voiceSite: VOICE_SITE, className: "vc-light", upsellTts: `Want this in your own app? The paid API speaks your text in one call — see the request below or <a href="#pricing">plans</a>.`, upsellStt: `Need transcription at scale? The paid API transcribes in one call — see the request below or <a href="#pricing">plans</a>.` })}</div>` : "";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(origin)}/og.png">
<link rel="icon" href="/favicon.ico">
<script type="application/ld+json">${jsonLd(ld)}</script>
<script type="application/ld+json">${jsonLd(faqLd)}</script>
${webApplicationScript({ name: p.name, url, description, brand, offers: offers.length ? offers.map((o) => ({ label: o.label, note: `${o.calls} ${p.unit}` })) : [{ label: `${keyPrice} per successful call` }] })}
<style>${STYLE}${tryIt ? TRY_FORM_CSS : ""}${voiceTry ? `${VOICE_CONSOLE_CSS}\n.vc.vc-light{--vc-card:var(--card);--vc-card2:var(--bg);--vc-line:var(--line);--vc-fg:var(--fg);--vc-muted:var(--muted);--vc-accent:var(--accent);--vc-btn:var(--accent);--vc-btn-fg:var(--accent-fg);--vc-ok:var(--ok);--vc-err:#c5221f;margin:10px 0 6px}` : ""}</style></head><body><main>
<nav class="crumbs"><a href="/">${esc(brand)}</a>${freeKey ? ` · <a href="/keys/free">Get a free key</a>` : ""}</nav>
<h1>${esc(p.name)}</h1>
<p class="tag">${esc(p.tagline)}</p>
<ul class="points">${p.points.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
<div class="actions">
${freeKey ? `<a class="btn primary" href="/keys/free">Get a free API key</a>` : ""}
${tryIt || voiceTry ? `<a class="btn${freeKey ? "" : " primary"}" href="#try">${esc(voiceTry ? "Try it free, no account" : tryLabel ?? "Try it free")}</a>` : ""}
<a class="btn${tryIt || voiceTry || freeKey ? "" : " primary"}" href="#pricing">${lead ? `Plans from ${esc(lead.label.replace(" once", ""))}` : "Pricing"}</a>
<a class="btn" href="${esc(`${e.path}?${exampleParams(e).map(([k, v]) => `${k}=${encodeURIComponent(String(v.example ?? ""))}`).join("&")}&sample=1`)}">Sample answer (JSON)</a>
</div>
<p class="small">${freeKey ? `A free key makes ${FREE_KEY_CALLS} calls a month: leave an e-mail address, open the link, paste the key. ` : "No account to create. "}Failed calls are never charged.</p>
${consoleHtml}

<h2>One request</h2>
<pre><code>${esc(s.curl)}</code></pre>
<h3>Python</h3>
<pre><code>${esc(s.python)}</code></pre>
<h3>Node.js</h3>
<pre><code>${esc(s.node)}</code></pre>
${p.upload ? `<h3>Send a file instead of a URL</h3>
<pre><code>${esc(p.tool === "/transcribe" ? `curl -H "Authorization: Bearer $API_KEY" \\\n  -F "file=@recording.mp3" \\\n  "${origin}${e.path}"` : `curl -H "Authorization: Bearer $API_KEY" \\\n  -F "file=@report.pdf" -F "pages=5" \\\n  "${origin}${e.path}"`)}</code></pre>
<p class="small">${p.tool === "/transcribe" ? `Or the raw audio as the body: <code>--data-binary @recording.mp3 -H "Content-Type: audio/mpeg"</code>. MP3 or WAV up to 5 MB (longer files use /transcribe/long).` : `Or the raw file as the body: <code>--data-binary @report.pdf -H "Content-Type: application/pdf"</code>. Up to 10 MB.`} The file is read in memory for this one request and not stored.</p>` : ""}
${p.batch ? batchSection(e, origin, keyPrice) : ""}
<h2>The answer</h2>
<pre><code>${esc(shown)}</code></pre>
${tryIt ? `<div id="try">${p.upload ? `<form class="try" method="post" action="${esc(e.path)}?trial=1" enctype="multipart/form-data">
<h2>${esc(tryLabel ?? "Try it on your own PDF")}</h2>
<div class="field"><label for="try-file">A PDF from your computer</label><input id="try-file" name="file" type="file" accept="application/pdf,.pdf" required><small>Up to 10 MB. Read in memory for this one request and not stored.</small></div>
<button type="submit" class="btn primary">Read my PDF</button>
</form>
<p class="small">Or try it on a PDF that is on the web:</p>` : ""}${tryForm(e, undefined, p.upload ? "A PDF at a URL" : tryLabel ?? "Try it on your own input")}</div>` : ""}

<h2 id="pricing">Pricing</h2>
<p>One API key, paid by card through Stripe. ${esc(keyPrice)} per successful call with a key; failed calls cost nothing.</p>
${offers.length ? "" : `<p><a href="/credits">Credits and plans</a></p>`}
<div class="plans">${offers.map((o) => `<div class="plan${o === lead ? " lead" : ""}"><b>${esc(o.label)}</b><span>${esc(o.calls)} ${esc(p.unit)}${o.monthly ? " each month" : ""}</span><a href="${esc(o.url)}">${o.monthly ? "Start plan" : "Buy"}</a></div>`).join("")}</div>
<p class="small">A plan adds its credits each month when the payment succeeds; unused credits stay, and you can <a href="${esc(PLAN_PORTAL_URL)}">cancel at any time</a>. Packs never expire. After paying you get your key on the next page. The same key works on <a href="/tools">every tool in the catalog</a>. Details: <a href="/credits">credits and plans</a>.</p>

${params.length ? `<h2>Inputs</h2><div class="wrap"><table><tr><th>Name</th><th>Type</th><th>Description</th></tr>${params.map(([name, q]) => `<tr><td><code>${esc(name)}</code>${q.required ? " (required)" : ""}</td><td>${esc(q.type)}</td><td>${esc(q.description)}</td></tr>`).join("")}</table></div>` : ""}

<h2>What it does not do</h2>
<ul>${p.limits.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>

${p.slug === "pdf-to-text-api" ? `<h2>Comparing tender documents?</h2><p><a href="https://bid.glyphtools.com/?from=glyphtools">Compare two PDFs for free with GlyphBid</a> and see changed lines with page references. The <a href="https://bid.glyphtools.com/pilot?from=glyphtools">US$49/month Watchlist</a> emails you when public TED tenders change.</p>` : ""}

${also.length ? `<h2>Also on the same key</h2><ul>${also.map((o) => `<li><a href="/tools/${esc(toolSlug(o.path))}">${esc(o.summary)}</a> · ${esc(keyPriceOf(o))} a call</li>`).join("")}</ul>` : ""}

<h2>Questions</h2>
${p.faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join("")}

${guides.length || p.more?.length ? `<h2>Guides</h2><ul>${(p.more ?? []).map(([h, t]) => `<li><a href="${esc(h)}">${esc(t)}</a></li>`).join("")}${guides.map(([g, t]) => `<li><a href="/guides/${esc(g)}">${esc(t)}</a></li>`).join("")}</ul>` : ""}

<h2>For AI agents</h2>
<p>The same tool is on the MCP server <code>${esc(origin)}/mcp</code> (the first ${FREE_CALLS_PER_CALLER} successful calls are free), and an agent with a wallet can pay per call in USDC: the tool URL answers <code>402 Payment Required</code> with x402 and MPP terms. Reference: <a href="/tools/${esc(toolSlug(e.path))}">tool page</a> · <a href="/openapi.json">OpenAPI</a> · <a href="/llms.txt">docs for agents</a>.</p>
<footer>${PRODUCTS.filter((o) => o !== p).map((o) => `<a href="/${esc(o.slug)}">${esc(o.name)}</a>`).join(" · ")} · <a href="/tools">All ${TOOL_COUNT} tools</a> · ${COMPANY_FOOTER}</footer>
</main>${voiceTry ? voiceConsoleScript() : ""}</body></html>`;
}
