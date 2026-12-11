/** Homepage-only composition. Shared product, checkout and locale contracts stay in home-page.ts. */
import type { Lang } from "./i18n/locales";

export const TRANSCRIPT_COST: Record<Lang, string> = {
  en: "Short transcripts free · Subtitle exports from $1",
  sv: "Korta transkript gratis · Exportera undertexter från $1",
  de: "Kurze Transkripte kostenlos · Untertitel-Export ab $1",
  es: "Transcripciones cortas gratis · Exportar subtítulos desde $1",
  fr: "Transcriptions courtes gratuites · Export de sous-titres dès $1",
  nl: "Korte transcripties gratis · Ondertitels exporteren vanaf $1",
  lt: "Trumpi nuorašai nemokamai · Subtitrų eksportas nuo $1",
  th: "ถอดเสียงสั้นฟรี · ส่งออกคำบรรยายเริ่มต้น $1",
  pt: "Transcrições curtas grátis · Exportar legendas a partir de $1",
  ru: "Короткие расшифровки бесплатно · Экспорт субтитров от $1",
  zh: "短音频转文字免费 · 字幕导出 $1 起",
  uk: "Короткі розшифровки безкоштовно · Експорт субтитрів від $1",
  hi: "छोटे ट्रांसक्रिप्ट मुफ़्त · सबटाइटल एक्सपोर्ट $1 से",
  id: "Transkrip singkat gratis · Ekspor subtitel mulai $1",
};

/** Matching visual treatment for the two decision pages in the creator journey. */
export const JOURNEY_LAYOUT = `
.pricing-page,.start-page{--line:#deded9;--muted:#555861;background:#fbfaf7}
.pricing-page .wrap,.start-page .wrap{max-width:1240px;padding-inline:32px}
.pricing-page header.nav,.start-page header.nav{background:rgba(251,250,247,.96);border-bottom:1px solid var(--line)}
.pricing-page header.nav .wrap,.start-page header.nav .wrap{height:80px}
.pricing-page .btn,.start-page .btn{border-radius:10px;min-height:48px}
.pricing-page .btn.primary,.start-page .btn.primary{background:#4f46e5;box-shadow:none}
.pricing-page .glow,.pricing-page .grid-bg{display:none}
.pricing-page .hero,.start-page .hero-s{padding:64px 0 32px}
.pricing-page .hero h1,.start-page .hero-s h1{font-size:clamp(2.4rem,4.4vw,4rem);line-height:1.1;letter-spacing:-.05em;font-weight:750}
.pricing-page .gt{background:none;color:#4f46e5}
.pricing-page .lede{max-width:64ch;font-size:1.125rem;line-height:1.7}
.pricing-page .sec{padding-top:56px}
.pricing-page h2{font-size:clamp(1.7rem,3vw,2.4rem);letter-spacing:-.035em}
.pricing-page .ladder.two{max-width:1000px;gap:24px}
.pricing-page .tier{border-radius:14px;padding:28px;box-shadow:none;border:1px solid var(--line)}
.pricing-page .ladder.two .tier:last-child{border:2px solid #4f46e5;background:#fff}
.pricing-page .tier h3{font-size:1.2rem;letter-spacing:-.025em}
.pricing-page .tier .p{font-size:3rem;letter-spacing:-.05em}
.pricing-page .tier ul{font-size:.95rem;line-height:1.7}
.pricing-page #monthly{background:#eeedf6;margin-top:64px;padding:56px 0;border-block:1px solid #dfdce9}
.pricing-page #monthly .ladder{gap:16px}
.pricing-page .cmp{border-radius:12px;overflow:hidden;font-size:.95rem}
.pricing-page .pricing-check-in{border-radius:14px;background:#f0edfc;border-color:#dad5ed}
.start-page .grid{grid-template-columns:repeat(6,minmax(0,1fr));gap:20px;margin-top:32px}
.start-page .choice{grid-column:span 2;padding:26px;border-radius:14px;gap:14px}
.start-page .choice:nth-child(-n+2){grid-column:span 3}
.start-page .choice .art{width:88px;height:66px;object-fit:cover;border-radius:10px}
.start-page .choice h2{font-size:1.5rem;letter-spacing:-.03em}
.start-page .choice p,.start-page .choice ol{font-size:.95rem;line-height:1.6}
.start-page .choice .cost{color:#514490;background:#f1eefb;padding:10px 12px;border-radius:8px;font-size:.875rem}
.start-page .choice .btn{width:100%;margin-top:auto}
@media(max-width:900px){.pricing-page .wrap,.start-page .wrap{padding-inline:20px}.start-page .grid{grid-template-columns:1fr 1fr}.start-page .choice,.start-page .choice:nth-child(-n+2){grid-column:auto}.start-page .choice:last-child{grid-column:1/-1}}
@media(max-width:620px){.pricing-page .hero,.start-page .hero-s{padding:36px 0 20px}.pricing-page header.nav .wrap,.start-page header.nav .wrap{height:auto;min-height:68px}.pricing-page .sec{padding-top:36px}.pricing-page #monthly{margin-top:36px;padding:36px 0}.start-page .grid{grid-template-columns:1fr}.pricing-page .tier,.start-page .choice{padding:24px}.start-page .choice:last-child{grid-column:auto}}
`;

export const HOME_LAYOUT = `
.studio-home{--bg:#fbfaf7;--card2:#f3f2ef;--line:#deded9;--muted:#555861;--c:#0f766e;background:var(--bg)}
.studio-home .wrap{max-width:1240px;padding-inline:32px}
.studio-home header.nav{background:rgba(251,250,247,.96);border-bottom:1px solid var(--line);backdrop-filter:blur(16px)}
.studio-home header.nav .wrap{height:80px}
.studio-home a.brand{font-size:1.3rem;letter-spacing:-.05em}
.studio-home .logo{width:34px;height:34px}
.studio-home .btn{border-radius:10px;min-height:48px;padding:12px 20px;font-weight:650}
.studio-home .btn.primary{background:#4f46e5;box-shadow:none}
.studio-home .btn.primary:hover{background:#3930bc}
.studio-home .hero{padding:80px 0 64px;text-align:left;overflow:hidden}
.studio-home .glow,.studio-home .grid-bg{display:none}
.studio-home .hero-grid{grid-template-columns:minmax(0,1.08fr) minmax(0,1fr);gap:64px;align-items:center}
.studio-home .hero h1{font-size:clamp(2.6rem,4.7vw,4.5rem);line-height:1.06;font-weight:750;letter-spacing:-.055em;max-width:14ch;margin:0 0 24px;text-wrap:balance;overflow-wrap:normal}
.studio-home .gt{background:none;color:#4f46e5}
.studio-home .hero .sub{font-size:1.125rem;line-height:1.65;max-width:45ch;text-align:left;margin:0 0 26px}
.studio-home .hero .ctas{justify-content:flex-start;gap:12px}
.studio-home .hero .after{font-size:.875rem;text-align:left;margin:16px 0 0;max-width:44ch}
.studio-home .hero .facts{justify-content:flex-start;gap:8px 18px;font-size:.875rem;margin:20px 0 0}
.studio-home .hero .facts li:last-child{flex-basis:100%}
.studio-home .hero .facts a{min-height:28px}
.studio-home .hero-kicker{display:flex;align-items:center;gap:10px;color:#0f766e;font-size:.875rem;font-weight:650;margin:0 0 20px}
.studio-home .hero-kicker:before{content:'';width:24px;height:2px;background:currentColor}
.studio-home .hear{padding:0;border:1px solid #d5d3e2;border-radius:20px;background:#fff;box-shadow:0 22px 60px -35px #39324b;overflow:hidden}
.studio-home .sample-stage{background:#242536;color:#fff;padding:26px 28px 22px;position:relative}
.studio-home .sample-stage>span{display:block;font-size:.875rem;color:#d4d2f3;margin-bottom:12px}
.studio-home .sample-stage h2{color:#fff;font-size:1.75rem;letter-spacing:-.035em;margin:0}
.studio-home .sample-wave{height:80px;display:flex;align-items:center;gap:4px;margin:12px 0 0;overflow:hidden}
.studio-home .sample-wave i{display:block;background:#b8b2ff;flex:1;min-width:3px;border-radius:3px}
.studio-home .sample-wave i:nth-child(3n){background:#79c8bb}
.studio-home .sample-content{padding:24px 28px}
.studio-home .sample-content>p{font-size:.875rem;color:var(--muted);margin:0 0 16px}
.studio-home .voices{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.studio-home .voices li{min-width:0}
.studio-home .voices button{border-radius:8px;width:100%;padding:10px;min-height:48px;font-size:.875rem;flex-wrap:wrap;justify-content:flex-start;gap:5px 8px}
.studio-home .voices small{font-size:.75rem}
.studio-home .voices button[aria-pressed=true]{background:#4f46e5;border-color:#4f46e5;color:#fff}
.studio-home .sample-studio{font-size:.875rem;margin-top:16px;min-height:44px}
.studio-home .studio-work{padding-top:48px;padding-bottom:72px;border-top:1px solid var(--line)}
.studio-home .section-heading{display:flex;align-items:end;justify-content:space-between;gap:24px;margin-bottom:28px}
.studio-home .section-heading h2{font-size:clamp(1.8rem,3vw,2.7rem);max-width:22ch;margin:0;letter-spacing:-.04em}
.studio-home .section-heading>a{font-size:.95rem;flex-shrink:0;min-height:44px;display:inline-flex;align-items:center;text-decoration:underline;text-underline-offset:4px}
.studio-home .studio-work .tiles.picks{grid-template-columns:repeat(6,minmax(0,1fr));gap:16px}
.studio-home .tiles.picks .tile{grid-column:span 2;display:flex;flex-direction:column;padding:24px;background:#fff;border:1px solid var(--line);border-radius:14px;min-width:0;transition:border-color .15s,transform .15s}
.studio-home .tiles.picks .tile:nth-child(-n+2){grid-column:span 3}
.studio-home .tiles.picks .tile:hover{border-color:#8f88d9;transform:translateY(-3px)}
.studio-home .tiles.picks .art{width:76px;height:58px;object-fit:cover;border-radius:10px;margin-bottom:20px}
.studio-home .tiles.picks .tile h3{font-size:1.3rem;letter-spacing:-.025em;margin:0 0 8px}
.studio-home .tiles.picks .tile p{font-size:.95rem;line-height:1.6;margin:0 0 14px}
.studio-home .tiles.picks .tile .tile-badge{align-self:flex-start;border-radius:5px;padding:3px 8px;background:#edf5f2;color:#176557;font-size:.8rem;margin:0 0 16px}
.studio-home .tiles.picks .tile[data-paid=true] .tile-badge{background:#f0edff;color:#51449b}
.studio-home .tiles.picks .tile .go{font-size:.875rem;margin-top:auto;padding-top:12px;border-top:1px solid var(--line);width:100%;color:#4f46e5}
.studio-home .offer{max-width:none;padding:64px max(32px,calc((100vw - 1176px)/2)) 64px;background:#eeedf6;border-block:1px solid #dfdce9}
.studio-home .offer h2{font-size:clamp(1.8rem,3vw,2.7rem);max-width:22ch;margin:0 auto 32px;letter-spacing:-.04em}
.studio-home .cards3{gap:20px;margin-top:0}
.studio-home .card3{padding:28px;border-radius:14px;gap:12px;background:#fff;min-width:0}
.studio-home .card3.hot{border:2px solid #4f46e5;box-shadow:0 12px 24px -24px #4f46e5}
.studio-home .card3 h3{font-size:1rem;margin:0}
.studio-home .card3 .price{font-size:3rem;letter-spacing:-.05em;margin:0;line-height:1.2}
.studio-home .card3 .price small{letter-spacing:0;font-size:.875rem;display:block;margin-top:6px}
.studio-home .card3>p:not(.price){font-size:.95rem;margin:0}
.studio-home .card3 .allowance{padding-block:14px;border-top:1px solid var(--line);line-height:1.6}
.studio-home .card3 .card-btn{margin-top:auto}
.studio-home .offer-link{margin:24px 0 0}
.studio-home .home-faq{display:grid;grid-template-columns:.8fr 1.2fr;column-gap:64px;padding-top:72px;padding-bottom:72px}
.studio-home .home-faq h2{grid-column:1;grid-row:1 / span 6;font-size:2.5rem;letter-spacing:-.045em}
.studio-home .home-faq details{grid-column:2;width:100%;max-width:none;border:0;border-bottom:1px solid var(--line);border-radius:0;background:transparent;padding:16px 0;margin:0}
.studio-home .home-faq details summary{font-weight:600;line-height:1.5}
.studio-home .home-faq .studio-work-cta{grid-column:2;justify-content:flex-start}
.studio-home footer{border-top:1px solid var(--line);padding:24px 0 32px;background:#fff}
@media(max-width:1000px){.studio-home .hero-grid{gap:32px}.studio-home .wrap{padding-inline:24px}.studio-home header.nav nav{margin-left:0}.studio-home header.nav nav>a:last-child{display:none}.studio-home .sample-content,.studio-home .sample-stage{padding:22px}.studio-home .hero h1{font-size:3.2rem}}
@media(max-width:760px){.studio-home .hero{padding:40px 0}.studio-home .hero-grid{grid-template-columns:1fr;gap:32px}.studio-home .hero h1{font-size:clamp(2.6rem,9vw,4rem);max-width:18ch}.studio-home .hero .sub{max-width:50ch}.studio-home header.nav .wrap{height:68px}.studio-home .wrap{padding-inline:20px}.studio-home .studio-work{padding-top:36px;padding-bottom:40px}.studio-home .section-heading{align-items:flex-start;flex-direction:column;gap:8px}.studio-home .studio-work .tiles.picks{grid-template-columns:1fr 1fr}.studio-home .tiles.picks .tile,.studio-home .tiles.picks .tile:nth-child(-n+2){grid-column:auto;padding:20px}.studio-home .tiles.picks .tile:last-child{grid-column:1/-1}.studio-home .offer{padding:40px 20px}.studio-home .cards3{grid-template-columns:1fr}.studio-home .card3{gap:16px}.studio-home .home-faq{display:block;padding-block:40px}.studio-home .home-faq h2{font-size:2rem;margin-bottom:20px}}
@media(max-width:440px){.studio-home .hero .ctas{flex-direction:column;align-items:stretch}.studio-home .hero .ctas .btn{width:100%}.studio-home .studio-work .tiles.picks{grid-template-columns:1fr}.studio-home .tiles.picks .tile:last-child{grid-column:auto}.studio-home .tiles.picks .tile{display:grid;grid-template-columns:56px minmax(0,1fr);gap:0 16px}.studio-home .tiles.picks .art{width:56px;height:48px;grid-column:1;grid-row:1 / span 4;margin:0}.studio-home .tiles.picks .tile h3,.studio-home .tiles.picks .tile p,.studio-home .tiles.picks .tile .go{grid-column:2}.studio-home .tiles.picks .tile .tile-badge{justify-self:start;margin-bottom:12px}.studio-home .voices{grid-template-columns:1fr 1fr}.studio-home .voices button{align-content:center}.studio-home .voices small{flex-basis:100%;margin-left:17px}.studio-home .nav-cta .btn{padding-inline:14px}}
@media(prefers-reduced-motion:reduce){.studio-home *{scroll-behavior:auto!important;transition:none!important}}
`;
