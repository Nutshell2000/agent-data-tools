// Every visible string of the installable app page (lib/voice-app.ts appPage), by language (26 Nov 2026).
// English is the source; the page fills in the brand, the voice and language counts and the model size.
// The console's own labels are reused from the front page's translation (lib/i18n/home-strings.ts), which is already
// written for all 13 languages and covered by tests/i18n.test.cjs — the app page passes them through.
//
// The owner's rules hold in every language, exactly as on the front page (tests/i18n.test.cjs scans for them):
// no rival names, no AI labels on our products, no speed claims, no refund or money-back promise, no commercial-use
// promise, no accounts; prices stay in US dollars when a page names one — this page names none.
//
// 26 Nov 2026: the free tier is unlimited on the device (the campaign coordinator's decision, live on the voice
// Pages and on www since the /pricing and front-page builds). This page therefore never states a monthly
// allowance — it says the tools are free on your own device, which is true either way — and the two allowance
// sentences are worded so a later policy change cannot make them false. The English block below is the live
// /app copy verbatim (re-synced when this branch was rebased onto the post-#680 main), so the English page does
// not change one word when this ships; the other 13 are the translation of it.
import { CONSOLE_LABELS_EN, type ConsoleLabels } from "../voice-console";
import type { Lang } from "./locales";
import { HOME_STRINGS } from "./home-strings";

/** What the app page may print. Counts and the model size arrive as arguments, never typed here. */
export interface AppStrings {
  /** SEO title candidates; seoTitle takes the first that fits 60 with the brand. */
  title: readonly string[];
  /** Meta description, with the brand and the voice and language counts (metaDescription clips at 160). */
  description: (brand: string, voices: number, languages: number) => string;
  h1: string;
  lede: (brand: string, voices: number, languages: number) => string;
  offline: string;
  /** The console's two upsell lines. {tts}/{stt} are this page's own link labels. */
  upsellTts: (tts: string) => string;
  upsellStt: (stt: string) => string;
  howH2: string;
  win: string; winBody: string;
  android: string; androidBody: string;
  ios: string; iosBody: string;
  /** The web-app note; {mb} is the model size the console prints. */
  note: (brand: string, mb: string) => string;
  apiH2: string;
  apiP: string;
  apiTts: string; apiStt: string; docs: string;
  faqH2: string;
  faq: readonly (readonly [string, string])[];
  /** The footer's link labels (#685 rebuilt the footer; only these four words are translated here). */
  pricing: string;
  howTo: string;
  contact: string;
  terms: string;
  privacy: string;
  install: string;
  signIn: string;
  /** Words that must never appear on this language's page. */
  banned: readonly RegExp[];
  console: ConsoleLabels;
}

/** The console's own labels in this language. The English front page keeps the console's own English copy
 * (HOME_STRINGS.en has no console block), so English falls back to it; the other 13 are written. */
const consoleOf = (lang: Lang): ConsoleLabels => HOME_STRINGS[lang].console ?? CONSOLE_LABELS_EN;

const EN: AppStrings = {
  title: ["{brand} Voice app: free text to speech and transcription, offline", "{brand} Voice: free text to speech app, works offline", "{brand} Voice: free text to speech app"],
  description: (b, v, l) => `Install ${b} Voice on Windows, Mac, Linux, Android or iPhone. ${v} natural voices and speech to text that run on your own device: no account required, no monthly cap, works offline after setup.`,
  h1: "Your voice studio, on your own device.",
  lede: (b, v, l) => `Text to speech in ${v} voices (${l} languages) and browser transcription, free on your device with no monthly cap. Nothing is uploaded and there is no account.`,
  offline: "You are offline. The app still works once its voice and listening models have been fetched on this device.",
  // The link labels inside these two sentences stay lowercase, exactly as the live English copy has them; the card
  // below names the same links with their capitalised names (apiTts / apiStt). English ignores the argument on
  // purpose; the other languages use their own translated label.
  upsellTts: () => `Want this in your own app? Our <a href="/text-to-speech-api">text to speech API</a> speaks your text on our servers.`,
  upsellStt: () => `Need transcription in your app? See the <a href="/speech-to-text-api">speech to text API</a>.`,
  howH2: "Install it like any app",
  win: "Windows, Mac, Linux (Chrome, Edge, Brave):",
  winBody: "press <em>Install app</em> above, or the install icon in the address bar. It gets its own window and a desktop or Start menu icon.",
  android: "Android:",
  androidBody: "open this page in Chrome, menu, <em>Install app</em>.",
  ios: "iPhone and iPad:",
  iosBody: "in Safari press Share, then <em>Add to Home Screen</em>.",
  note: (b, mb) => `It is a web app, so there is no installer file to trust and nothing for antivirus to flag. Updates arrive on their own, and you can remove it from your system's app list at any time. The first time you press Play the voice model (about ${mb}) is saved on your device; after that it works with no connection.`,
  apiH2: "Building it into your own app?",
  apiP: "Voice generation and transcription run on our servers through an API, priced per call with a key.",
  apiTts: "Text to speech API", apiStt: "Speech to text API", docs: "Docs",
  faqH2: "Questions",
  faq: [
    ["Can I install it on Windows, Mac, Android or iPhone?", "Yes: Windows, Mac and Linux in Chrome, Edge or Brave; on Android from the browser menu; on iPhone with Share, then Add to Home Screen."],
    ["Is it free, and does it work offline?", "Yes. Text to speech and transcription run on your own device with no monthly cap and no account required. They work offline once the models are saved on your device."],
    ["How do I use voice in my own app?", "Voice generation and transcription run on our servers through an API, priced per call with a key."],
  ],
  pricing: "Pricing", howTo: "How-to guides", contact: "Contact", terms: "Terms", privacy: "Privacy", install: "Install app", signIn: "Sign in",
  banned: [/elevenlabs/i, /\bAI\b/, /refund/i, /money.back/i, /10,?000 (characters|speech)/i, /30 minutes/i, /\bsign up\b/i],
  console: consoleOf("en"),
};

const ES: AppStrings = {
  title: ["Aplicación Voz: texto a voz y transcripción gratis, sin conexión", "Voz: aplicación gratis de texto a voz, funciona sin conexión", "Voz: aplicación gratis de texto a voz"],
  description: (b, v, l) => `Instala ${b} Voz en Windows, Mac, Linux, Android o iPhone. ${v} voces naturales y voz a texto que funcionan en tu propio dispositivo: sin cuenta y sin conexión tras la instalación.`,
  h1: "Tu estudio de voz, en tu propio dispositivo.",
  lede: (b, v, l) => `Texto a voz en ${v} voces (${l} idiomas) y transcripción en el navegador, gratis en tu dispositivo y sin límite mensual. Nada se sube y no hace falta cuenta.`,
  offline: "Estás sin conexión. La aplicación sigue funcionando cuando los modelos de voz y de escucha se han descargado en este dispositivo.",
  upsellTts: (tts) => `¿Quieres esto en tu propia aplicación? Nuestra <a href="/text-to-speech-api">${tts}</a> dice tu texto en nuestros servidores.`,
  upsellStt: (stt) => `¿Necesitas transcripción en tu aplicación? Mira la <a href="/speech-to-text-api">${stt}</a>.`,
  howH2: "Instálala como cualquier aplicación",
  win: "Windows, Mac, Linux (Chrome, Edge, Brave):",
  winBody: "pulsa Instalar aplicación arriba, o el icono de instalación de la barra de direcciones. Tendrá su propia ventana y un icono en el escritorio o en el menú Inicio.",
  android: "Android:",
  androidBody: "abre esta página en Chrome, menú, Instalar aplicación.",
  ios: "iPhone y iPad:",
  iosBody: "en Safari pulsa Compartir y luego Añadir a pantalla de inicio.",
  note: (b, mb) => `Es una aplicación web, así que no hay ningún archivo de instalación en el que confiar ni nada que el antivirus pueda marcar. Las actualizaciones llegan solas y puedes quitarla de la lista de aplicaciones de tu sistema cuando quieras. La primera vez que pulses Play, el modelo de voz (unos ${mb}) se guarda en tu dispositivo; después funciona sin conexión.`,
  apiH2: "¿La integras en tu propia aplicación?",
  apiP: "La generación de voz y la transcripción se ejecutan en nuestros servidores mediante una API, con precio por llamada y con una clave.",
  apiTts: "API de texto a voz", apiStt: "API de voz a texto", docs: "Documentación",
  faqH2: "Preguntas",
  faq: [
    ["¿Puedo instalarla en Windows, Mac, Android o iPhone?", "Sí: Windows, Mac y Linux en Chrome, Edge o Brave; en Android desde el menú del navegador; en iPhone con Compartir y luego Añadir a pantalla de inicio."],
    ["¿Es gratis y funciona sin conexión?", "Sí. El texto a voz y la transcripción se ejecutan en tu propio dispositivo, sin cuenta y sin límite mensual, y siguen funcionando sin conexión cuando los modelos están guardados en tu dispositivo."],
    ["¿Cómo uso la voz en mi propia aplicación?", "La generación de voz y la transcripción se ejecutan en nuestros servidores mediante una API, con precio por llamada y con una clave."],
  ],
  pricing: "Precios", howTo: "Guías prácticas", contact: "Contacto", terms: "Condiciones", privacy: "Privacidad", install: "Instalar aplicación", signIn: "Iniciar sesión",
  banned: [/elevenlabs/i, /\bIA\b/, /reembolso/i, /money.back/i, /10\.000 (caracteres|de voz)/i, /30 minutos/i, /registrarse/i],
  console: consoleOf("es"),
};

const DE: AppStrings = {
  title: ["{brand}-Voice-App: Sprache zu Text und Text zu Sprache offline", "{brand} Voice: kostenlose Text-zu-Speech-App, offline", "{brand} Voice: kostenlose Text-zu-Speech-App"],
  description: (b, v, l) => `Installiere ${b} Voice unter Windows, Mac, Linux, Android oder iPhone. ${v} natürliche Stimmen und Spracherkennung auf deinem eigenen Gerät: ohne Konto und nach dem Einrichten offline.`,
  h1: "Dein Sprachstudio, auf deinem eigenen Gerät.",
  lede: (b, v, l) => `Text zu Sprache in ${v} Stimmen (${l} Sprachen) und Transkription im Browser, kostenlos auf deinem Gerät und ohne Monatslimit. Nichts wird hochgeladen und es braucht kein Konto.`,
  offline: "Du bist offline. Die App funktioniert weiter, sobald ihre Sprach- und Hör-Modelle auf diesem Gerät geladen sind.",
  upsellTts: (tts) => `Du willst das in deiner eigenen App? Unsere <a href="/text-to-speech-api">${tts}</a> spricht deinen Text auf unseren Servern.`,
  upsellStt: (stt) => `Du brauchst Transkription in deiner App? Sieh dir die <a href="/speech-to-text-api">${stt}</a> an.`,
  howH2: "Installieren wie jede andere App",
  win: "Windows, Mac, Linux (Chrome, Edge, Brave):",
  winBody: "drücke oben App installieren oder das Installieren-Symbol in der Adressleiste. Sie bekommt ein eigenes Fenster und ein Symbol auf dem Desktop oder im Startmenü.",
  android: "Android:",
  androidBody: "öffne diese Seite in Chrome, Menü, App installieren.",
  ios: "iPhone und iPad:",
  iosBody: "in Safari auf Teilen tippen, dann Zum Home-Bildschirm.",
  note: (b, mb) => `Es ist eine Web-App, es gibt also keine Installationsdatei, der man vertrauen müsste, und nichts, was ein Virenscanner melden könnte. Updates kommen von selbst, und du kannst die App jederzeit aus der App-Liste deines Systems entfernen. Beim ersten Druck auf Play wird das Sprachmodell (etwa ${mb}) auf deinem Gerät gespeichert; danach läuft sie ohne Verbindung.`,
  apiH2: "Du baust es in deine eigene App ein?",
  apiP: "Spracherzeugung und Transkription laufen auf unseren Servern über eine API, pro Aufruf abgerechnet und mit einem Schlüssel.",
  apiTts: "Text-zu-Sprache-API", apiStt: "Sprache-zu-Text-API", docs: "Doku",
  faqH2: "Fragen",
  faq: [
    ["Kann ich sie unter Windows, Mac, Android oder iPhone installieren?", "Ja: Windows, Mac und Linux in Chrome, Edge oder Brave; unter Android über das Browser-Menü; am iPhone über Teilen und dann Zum Home-Bildschirm."],
    ["Ist sie kostenlos und funktioniert sie offline?", "Ja. Text zu Sprache und Transkription laufen auf deinem eigenen Gerät, ohne Konto und ohne Monatslimit, und sie arbeiten offline weiter, sobald die Modelle auf deinem Gerät gespeichert sind."],
    ["Wie nutze ich Sprache in meiner eigenen App?", "Spracherzeugung und Transkription laufen auf unseren Servern über eine API, pro Aufruf abgerechnet und mit einem Schlüssel."],
  ],
  pricing: "Preise", howTo: "Anleitungen", contact: "Kontakt", terms: "Bedingungen", privacy: "Datenschutz", install: "App installieren", signIn: "Anmelden",
  banned: [/elevenlabs/i, /\bKI\b/, /rückerstattung/i, /money.back/i, /10\.000 (Zeichen|Sprachezeichen)/i, /30 Minuten/i, /anmeldung/i],
  console: consoleOf("de"),
};

const FR: AppStrings = {
  title: ["Application {brand} Voice : texte en parole et transcription hors ligne", "{brand} Voice : application gratuite de synthèse vocale, hors ligne", "{brand} Voice : application gratuite de synthèse vocale"],
  description: (b, v, l) => `Installez ${b} Voice sur Windows, Mac, Linux, Android ou iPhone. ${v} voix naturelles et la reconnaissance vocale tournent sur votre appareil : sans compte, et hors ligne après l'installation.`,
  h1: "Votre studio vocal, sur votre propre appareil.",
  lede: (b, v, l) => `Synthèse vocale en ${v} voix (${l} langues) et transcription dans le navigateur, gratuites sur votre appareil et sans limite mensuelle. Rien n'est envoyé et il ne faut aucun compte.`,
  offline: "Vous êtes hors ligne. L'application continue de fonctionner dès que ses modèles de voix et d'écoute ont été chargés sur cet appareil.",
  upsellTts: (tts) => `Vous voulez cela dans votre application ? Notre <a href="/text-to-speech-api">${tts}</a> dit votre texte sur nos serveurs.`,
  upsellStt: (stt) => `Il vous faut la transcription dans votre application ? Voyez la <a href="/speech-to-text-api">${stt}</a>.`,
  howH2: "Installez-la comme n'importe quelle application",
  win: "Windows, Mac, Linux (Chrome, Edge, Brave) :",
  winBody: "appuyez sur Installer l'application ci-dessus, ou sur l'icône d'installation de la barre d'adresse. Elle aura sa propre fenêtre et une icône sur le bureau ou dans le menu Démarrer.",
  android: "Android :",
  androidBody: "ouvrez cette page dans Chrome, menu, Installer l'application.",
  ios: "iPhone et iPad :",
  iosBody: "dans Safari, appuyez sur Partager puis Sur l'écran d'accueil.",
  note: (b, mb) => `C'est une application web : aucun fichier d'installation à laquelle il faut se fier, et rien qu'un antivirus pourrait signaler. Les mises à jour arrivent d'elles-mêmes et vous pouvez la retirer de la liste des applications de votre système quand vous voulez. La première fois que vous appuyez sur Lire, le modèle de voix (environ ${mb}) est enregistré sur votre appareil ; ensuite tout fonctionne sans connexion.`,
  apiH2: "Vous l'intégrez à votre propre application ?",
  apiP: "La synthèse vocale et la transcription tournent sur nos serveurs via une API, facturée par appel et avec une clé.",
  apiTts: "API de synthèse vocale", apiStt: "API de reconnaissance vocale", docs: "Docs",
  faqH2: "Questions",
  faq: [
    ["Puis-je l'installer sur Windows, Mac, Android ou iPhone ?", "Oui : Windows, Mac et Linux dans Chrome, Edge ou Brave ; sur Android depuis le menu du navigateur ; sur iPhone avec Partager puis Sur l'écran d'accueil."],
    ["Est-ce gratuit, et cela fonctionne-t-il hors ligne ?", "Oui. La synthèse vocale et la transcription tournent sur votre propre appareil, sans compte et sans limite mensuelle, et elles continuent hors ligne une fois les modèles enregistrés sur votre appareil."],
    ["Comment utiliser la voix dans ma propre application ?", "La synthèse vocale et la transcription tournent sur nos serveurs via une API, facturée par appel et avec une clé."],
  ],
  pricing: "Tarifs", howTo: "Guides pratiques", contact: "Contact", terms: "Conditions", privacy: "Confidentialité", install: "Installer l'application", signIn: "Se connecter",
  banned: [/elevenlabs/i, /\bIA\b/, /remboursement/i, /money.back/i, /10\.000 (caractères|de parole)/i, /30 minutes/i, /créer un compte/i],
  console: consoleOf("fr"),
};

const SV: AppStrings = {
  title: ["{brand} Voice-app: tal till text och text till tal, offline", "{brand} Voice: gratis app för text till tal, fungerar offline", "{brand} Voice: gratis app för text till tal"],
  description: (b, v, l) => `Installera ${b} Voice på Windows, Mac, Linux, Android eller iPhone. ${v} naturliga röster och tal till text som körs på din egen enhet: inget konto, och offline efter installationen.`,
  h1: "Din röststudio, på din egen enhet.",
  lede: (b, v, l) => `Text till tal i ${v} röster (${l} språk) och transkribering i webbläsaren, gratis på din enhet och utan månadsgräns. Inget laddas upp och du behöver inget konto.`,
  offline: "Du är offline. Appen fortsätter att fungera när dess röst- och lyssnarmodeller har hämtats till den här enheten.",
  upsellTts: (tts) => `Vill du ha detta i din egen app? Vår <a href="/text-to-speech-api">${tts}</a> läser din text på våra servrar.`,
  upsellStt: (stt) => `Behöver du transkribering i din app? Se <a href="/speech-to-text-api">${stt}</a>.`,
  howH2: "Installera den som vilken app som helst",
  win: "Windows, Mac, Linux (Chrome, Edge, Brave):",
  winBody: "tryck på Installera app ovan, eller installationsikonen i adressfältet. Den får ett eget fönster och en ikon på skrivbordet eller i startmenyn.",
  android: "Android:",
  androidBody: "öppna den här sidan i Chrome, menyn, Installera app.",
  ios: "iPhone och iPad:",
  iosBody: "i Safari trycker du på Dela och sedan Lägg till på hemskärmen.",
  note: (b, mb) => `Det är en webbapp, så det finns ingen installationsfil att lita på och inget som antivirusprogramet kan flagga. Uppdateringar kommer av sig själva, och du kan ta bort appen från systemets applista när du vill. Första gången du trycker på Play sparas röstmodellen (ungefär ${mb}) på din enhet; därefter fungerar den utan anslutning.`,
  apiH2: "Bygger du in det i din egen app?",
  apiP: "Röstgenerering och transkribering körs på våra servrar via ett API, prissatt per anrop och med en nyckel.",
  apiTts: "API för text till tal", apiStt: "API för tal till text", docs: "Dokumentation",
  faqH2: "Frågor",
  faq: [
    ["Kan jag installera den på Windows, Mac, Android eller iPhone?", "Ja: Windows, Mac och Linux i Chrome, Edge eller Brave; på Android från webbläsarens meny; på iPhone med Dela och sedan Lägg till på hemskärmen."],
    ["Är den gratis och fungerar den offline?", "Ja. Text till tal och transkribering körs på din egen enhet, utan konto och utan månadsgräns, och de fortsätter offline när modellerna har sparats på enheten."],
    ["Hur använder jag röst i min egen app?", "Röstgenerering och transkribering körs på våra servrar via ett API, prissatt per anrop och med en nyckel."],
  ],
  pricing: "Priser", howTo: "Guider", contact: "Kontakt", terms: "Villkor", privacy: "Integritet", install: "Installera app", signIn: "Logga in",
  banned: [/elevenlabs/i, /\bAI\b/, /återbetalning/i, /money.back/i, /10\.000 (tecken|taltecken)/i, /30 minuter/i, /skapa konto/i],
  console: consoleOf("sv"),
};

const NL: AppStrings = {
  title: ["{brand} Voice-app: spraak naar tekst en tekst naar spraak, offline", "{brand} Voice: gratis app voor tekst naar spraak, werkt offline", "{brand} Voice: gratis app voor tekst naar spraak"],
  description: (b, v, l) => `Installeer ${b} Voice op Windows, Mac, Linux, Android of iPhone. ${v} natuurlijke stemmen en spraak naar tekst draaien op je eigen apparaat: geen account, en offline na installatie.`,
  h1: "Jouw stemstudio, op je eigen apparaat.",
  lede: (b, v, l) => `Tekst naar spraak in ${v} stemmen (${l} talen) en transcriptie in de browser, gratis op je apparaat en zonder maandelijkse grens. Er wordt niets geüpload en je hebt geen account nodig.`,
  offline: "Je bent offline. De app blijft werken zodra de stem- en luistermodellen op dit apparaat zijn opgehaald.",
  upsellTts: (tts) => `Wil je dit in je eigen app? Onze <a href="/text-to-speech-api">${tts}</a> spreekt je tekst op onze servers.`,
  upsellStt: (stt) => `Heb je transcriptie nodig in je app? Bekijk de <a href="/speech-to-text-api">${stt}</a>.`,
  howH2: "Installeer het zoals elke app",
  win: "Windows, Mac, Linux (Chrome, Edge, Brave):",
  winBody: "druk hierboven op App installeren, of op het installatiepictogram in de adresbalk. Het krijgt een eigen venster en een pictogram op het bureaublad of in het startmenu.",
  android: "Android:",
  androidBody: "open deze pagina in Chrome, menu, App installeren.",
  ios: "iPhone en iPad:",
  iosBody: "tik in Safari op Delen en daarna op Zet op beginscherm.",
  note: (b, mb) => `Het is een webapp, dus er is geen installatiebestand om te vertrouwen en niets waar antivirussoftware om kan waarschuwen. Updates komen vanzelf en je kunt de app op elk moment uit de applijst van je systeem verwijderen. De eerste keer dat je op Afspelen drukt, wordt het stemmodel (ongeveer ${mb}) op je apparaat opgeslagen; daarna werkt het zonder verbinding.`,
  apiH2: "Bouw je het in je eigen app?",
  apiP: "Stemgeneratie en transcriptie draaien op onze servers via een API, per aanroep geprijsd en met een sleutel.",
  apiTts: "Tekst-naar-spraak-API", apiStt: "Spraak-naar-tekst-API", docs: "Documentatie",
  faqH2: "Vragen",
  faq: [
    ["Kan ik het op Windows, Mac, Android of iPhone installeren?", "Ja: Windows, Mac en Linux in Chrome, Edge of Brave; op Android via het browsermenu; op iPhone via Delen en daarna Zet op beginscherm."],
    ["Is het gratis en werkt het offline?", "Ja. Tekst naar spraak en transcriptie draaien op je eigen apparaat, zonder account en zonder maandelijkse grens, en ze werken offline door zodra de modellen op je apparaat zijn opgeslagen."],
    ["Hoe gebruik ik spraak in mijn eigen app?", "Stemgeneratie en transcriptie draaien op onze servers via een API, per aanroep geprijsd en met een sleutel."],
  ],
  pricing: "Prijzen", howTo: "Handleidingen", contact: "Contact", terms: "Voorwaarden", privacy: "Privacy", install: "App installeren", signIn: "Inloggen",
  banned: [/elevenlabs/i, /\bAI\b/, /terugbetaling/i, /money.back/i, /10\.000 (tekens|spraaktekens)/i, /30 minuten/i, /account aanmaken/i],
  console: consoleOf("nl"),
};

const PT: AppStrings = {
  title: ["App {brand} Voice: texto para voz e transcrição, offline", "{brand} Voice: app gratuito de texto para voz, funciona offline", "{brand} Voice: app gratuito de texto para voz"],
  description: (b, v, l) => `Instale o ${b} Voice no Windows, Mac, Linux, Android ou iPhone. ${v} vozes naturais e voz para texto rodam no seu próprio aparelho: sem conta e offline depois da instalação.`,
  h1: "Seu estúdio de voz, no seu próprio aparelho.",
  lede: (b, v, l) => `Texto para voz em ${v} vozes (${l} idiomas) e transcrição no navegador, de graça no seu aparelho e sem limite mensal. Nada é enviado e não precisa de conta.`,
  offline: "Você está offline. O app continua funcionando quando os modelos de voz e de escuta já tiverem sido baixados neste aparelho.",
  upsellTts: (tts) => `Quer isso no seu próprio app? Nossa <a href="/text-to-speech-api">${tts}</a> fala o seu texto nos nossos servidores.`,
  upsellStt: (stt) => `Precisa de transcrição no seu app? Veja a <a href="/speech-to-text-api">${stt}</a>.`,
  howH2: "Instale como qualquer app",
  win: "Windows, Mac, Linux (Chrome, Edge, Brave):",
  winBody: "aperte Instalar app acima, ou o ícone de instalação na barra de endereço. Ele ganha uma janela própria e um ícone na área de trabalho ou no menu Iniciar.",
  android: "Android:",
  androidBody: "abra esta página no Chrome, menu, Instalar app.",
  ios: "iPhone e iPad:",
  iosBody: "no Safari toque em Compartilhar e depois em Adicionar à Tela de Início.",
  note: (b, mb) => `É um app web, então não existe arquivo de instalação para confiar e nada para o antivírus marcar. As atualizações chegam sozinhas e você pode removê-lo da lista de apps do sistema quando quiser. Na primeira vez que você apertar Play, o modelo de voz (cerca de ${mb}) é salvo no seu aparelho; depois disso funciona sem conexão.`,
  apiH2: "Vai embutir no seu próprio app?",
  apiP: "A geração de voz e a transcrição rodam nos nossos servidores por uma API, com preço por chamada e com uma chave.",
  apiTts: "API de texto para voz", apiStt: "API de voz para texto", docs: "Documentação",
  faqH2: "Perguntas",
  faq: [
    ["Posso instalar no Windows, Mac, Android ou iPhone?", "Sim: Windows, Mac e Linux no Chrome, Edge ou Brave; no Android pelo menu do navegador; no iPhone com Compartilhar e depois Adicionar à Tela de Início."],
    ["É gratuito e funciona offline?", "Sim. O texto para voz e a transcrição rodam no seu próprio aparelho, sem conta e sem limite mensal, e continuam offline quando os modelos estiverem salvos no aparelho."],
    ["Como uso voz no meu próprio app?", "A geração de voz e a transcrição rodam nos nossos servidores por uma API, com preço por chamada e com uma chave."],
  ],
  pricing: "Preços", howTo: "Guias práticos", contact: "Contato", terms: "Termos", privacy: "Privacidade", install: "Instalar app", signIn: "Entrar",
  banned: [/elevenlabs/i, /\bIA\b/, /reembolso/i, /money.back/i, /10\.000 (caracteres|de fala)/i, /30 minutos/i, /criar conta/i],
  console: consoleOf("pt"),
};

const LT: AppStrings = {
  title: ["{brand} Voice programėlė: tekstas į kalbą ir transkripcija, darbas neprijungus", "{brand} Voice: nemokama teksto į kalbą programėlė, veikia neprijungus", "{brand} Voice: nemokama teksto į kalbą programėlė"],
  description: (b, v, l) => `Įdiekite ${b} Voice į Windows, Mac, Linux, Android ar iPhone. ${v} natūralūs balsai ir kalbos atpažinimas veikia jūsų įrenginyje: be paskyros ir po diegimo — neprijungus.`,
  h1: "Jūsų balso studija, jūsų įrenginyje.",
  lede: (b, v, l) => `Tekstas į kalbą su ${v} balsų (${l} kalbų) ir transkripcija naršyklėje, nemokamai jūsų įrenginyje ir be mėnesinės ribos. Niekas neišsiunčiama ir paskyros nereikia.`,
  offline: "Esate neprijungę. Programėlė veiks, kai balso ir klausymo modeliai bus atsiųsti į šį įrenginį.",
  upsellTts: (tts) => `Norite to savo programėlėje? Mūsų <a href="/text-to-speech-api">${tts}</a> ištaria jūsų tekstą mūsų serveriuose.`,
  upsellStt: (stt) => `Reikia transkripcijos programėlėje? Žiūrėkite <a href="/speech-to-text-api">${stt}</a>.`,
  howH2: "Įdiekite kaip bet kurią programėlę",
  win: "Windows, Mac, Linux (Chrome, Edge, Brave):",
  winBody: "paspauskite „Įdiegti programėlę“ viršuje arba diegimo piktogramą adreso juostoje. Ji gaus atskirą langą ir piktogramą darbalaukyje ar pradžios meniu.",
  android: "Android:",
  androidBody: "atidarykite šį puslapį Chrome, meniu, Įdiegti programėlę.",
  ios: "iPhone ir iPad:",
  iosBody: "Safari paspauskite „Bendrinti“, tada „Pridėti prie pagrindinio ekrano“.",
  note: (b, mb) => `Tai yra žiniatinklio programėlė, tad nėra diegimo failo, kuriuo reikėtų pasitikėti, ir nėra nieko, ką antivirusinė galėtų pažymėti. Atnaujinimai ateina patys, o pašalinti programėlę iš sistemos programų sąrašo galite bet kada. Pirmą kartą paspaudę „Groti“ išsaugosite balso modelį (apie ${mb}) savo įrenginyje; po to jis veiks be ryšio.`,
  apiH2: "Įdiegiate savo programėlėje?",
  apiP: "Balso generavimas ir transkripcija veikia mūsų serveriuose per API, kaina už skambutį ir su raktu.",
  apiTts: "Teksto į kalbą API", apiStt: "Kalbos į tekstą API", docs: "Dokumentacija",
  faqH2: "Klausimai",
  faq: [
    ["Ar galiu įdiegti Windows, Mac, Android ar iPhone?", "Taip: Windows, Mac ir Linux — Chrome, Edge ar Brave; Android — iš naršyklės meniu; iPhone — per „Bendrinti“ ir „Pridėti prie pagrindinio ekrano“."],
    ["Ar tai nemokama ir veikia neprijungus?", "Taip. Tekstas į kalbą ir transkripcija veikia jūsų įrenginyje, be paskyros ir be mėnesinės ribos, ir toliau veikia neprijungus, kai modeliai išsaugoti įrenginyje."],
    ["Kaip naudoti balsą savo programėlėje?", "Balso generavimas ir transkripcija veikia mūsų serveriuose per API, kaina už skambutį ir su raktu."],
  ],
  pricing: "Kainos", howTo: "Gidai", contact: "Kontaktai", terms: "Sąlygos", privacy: "Privatumas", install: "Įdiegti programėlę", signIn: "Prisijungti",
  banned: [/elevenlabs/i, /\bDI\b/, /grąžinimas/i, /money.back/i, /10\.000 (simbolių|kalbos)/i, /30 minučių/i, /registruotis/i],
  console: consoleOf("lt"),
};

const TH: AppStrings = {
  title: ["แอป{brand} Voice: ข้อความเป็นคำพูดและถอดเสียง ทำงานออฟไลน์", "{brand} Voice: แอปเปลี่ยนข้อความเป็นคำพูดฟรี ใช้ได้ออฟไลน์", "{brand} Voice: แอปเปลี่ยนข้อความเป็นคำพูดฟรี"],
  description: (b, v, l) => `ติดตั้ง ${b} Voice บน Windows, Mac, Linux, Android หรือ iPhone มีเสียงเพียง ${v} เส้นและการแปลงเสียงเป็นข้อความที่ทำงานบนอุปกรณ์ของคุณเอง ไม่ต้องใช้บัญชี และใช้งานได้ออฟไลน์หลังติดตั้ง`,
  h1: "สตูดิโอเสียงบนอุปกรณ์ของคุณเอง",
  lede: (b, v, l) => `เปลี่ยนข้อความเป็นคำพูดด้วยเสียง ${v} เส้น (${l} ภาษา) และถอดเสียงในเบราว์เซอร์ ใช้ฟรีบนอุปกรณ์ของคุณโดยไม่มีลิมิตรายเดือน ไม่มีการอัปโหลดใดๆ และไม่ต้องมีบัญชี`,
  offline: "คุณออฟไลน์ แอปยังทำงานต่อได้เมื่อโหลดโมเดลเสียงและการฟังลงในอุปกรณ์นี้แล้ว",
  upsellTts: (tts) => `อยากใช้ในแอปของคุณใช่ไหม <a href="/text-to-speech-api">${tts}</a> ของเราอ่านข้อความของคุณบนเซิร์ฟเวอร์ของเรา`,
  upsellStt: (stt) => `ต้องการถอดเสียงในแอปใช่ไหม ดูได้ที่ <a href="/speech-to-text-api">${stt}</a>`,
  howH2: "ติดตั้งเหมือนแอปทั่วไป",
  win: "Windows, Mac, Linux (Chrome, Edge, Brave):",
  winBody: "กด „ติดตั้งแอป“ ด้านบน หรือไอคอนติดตั้งในแถบที่อยู่ แอปจะมีหน้าต่างของตัวเองและไอคอนบนเดสก์ท็อปหรือเมนูเริ่ม",
  android: "Android:",
  androidBody: "เปิดหน้านี้ใน Chrome เมนู ติดตั้งแอป",
  ios: "iPhone และ iPad:",
  iosBody: "ใน Safari กด แชร์ แล้วเลือก „เพิ่มไปยังหน้าจอโฮม“",
  note: (b, mb) => `นี่คือเว็บแอป จึงไม่มีไฟล์ติดตั้งที่ต้องวางใจและไม่มีอะไรที่โปรแกรมป้องกันไวรัสจะทำเครื่องหมาย การอัปเดตมาถึงเอง และคุณสามารถลบแอปออกจากรายการแอปของระบบได้ทุกเมื่อ ครั้งแรกที่กดเล่น โมเดลเสียง (ประมาณ ${mb}) จะถูกบันทึกลงในอุปกรณ์ของคุณ หลังจากนั้นใช้ได้โดยไม่ต้องเชื่อมต่อ`,
  apiH2: "กำลังนำไปใช้ในแอปตัวเองใช่ไหม",
  apiP: "การสร้างเสียงและการถอดเสียงทำงานบนเซิร์ฟเวอร์ของเราผ่าน API คิดค่าบริการต่อการเรียก และใช้คีย์",
  apiTts: "API เปลี่ยนข้อความเป็นคำพูด", apiStt: "API เปลี่ยนเสียงเป็นข้อความ", docs: "เอกสารประกอบ",
  faqH2: "คำถามที่พบบ่อย",
  faq: [
    ["ติดตั้งบน Windows, Mac, Android หรือ iPhone ได้ไหม", "ได้: Windows, Mac และ Linux ใน Chrome, Edge หรือ Brave; Android จากเมนูของเบราว์เซอร์; iPhone ผ่านแชร์แล้วเพิ่มไปยังหน้าจอโฮม"],
    ["ใช้ฟรีไหม และใช้ได้ออฟไลน์ไหม", "ได้ การเปลี่ยนข้อความเป็นคำพูดและการถอดเสียงทำงานบนอุปกรณ์ของคุณเอง ไม่ต้องใช้บัญชี ไม่มีลิมิตรายเดือน และใช้งานต่อได้ออฟไลน์เมื่อโมเดลถูกบันทึกลงในอุปกรณ์แล้ว"],
    ["จะใช้เสียงในแอปตัวเองได้อย่างไร", "การสร้างเสียงและการถอดเสียงทำงานบนเซิร์ฟเวอร์ของเราผ่าน API คิดค่าบริการต่อการเรียก และใช้คีย์"],
  ],
  pricing: "ราคา", howTo: "คู่มือ", contact: "ติดต่อ", terms: "ข้อกำหนด", privacy: "ความเป็นส่วนตัว", install: "ติดตั้งแอป", signIn: "เข้าสู่ระบบ",
  banned: [/elevenlabs/i, /\bAI\b/, /คืนเงิน/i, /money.back/i, /10,000 (ตัวอักษร|เสียง)/i, /30 นาที/i, /สมัครบัญชี/i],
  console: consoleOf("th"),
};

const RU: AppStrings = {
  title: ["Приложение {brand} Voice: текст в речь и расшифровка, офлайн", "{brand} Voice: бесплатное приложение синтеза речи, работает офлайн", "{brand} Voice: бесплатное приложение синтеза речи"],
  description: (b, v, l) => `Установите ${b} Voice на Windows, Mac, Linux, Android или iPhone. ${v} естественных голоса и распознавание речи работают на вашем устройстве: без аккаунта и офлайн после настройки.`,
  h1: "Ваша голосовая студия — на вашем устройстве.",
  lede: (b, v, l) => `Синтез речи с ${v} голосами (${l} языков) и расшифровка в браузере — бесплатно на вашем устройстве и без месячного лимита. Ничего не загружается и аккаунт не нужен.`,
  offline: "Вы офлайн. Приложение продолжит работать, когда модели голоса и распознавания будут загружены на это устройство.",
  upsellTts: (tts) => `Хотите это в своём приложении? Наш <a href="/text-to-speech-api">${tts}</a> озвучивает ваш текст на наших серверах.`,
  upsellStt: (stt) => `Нужна расшифровка в приложении? Смотрите <a href="/speech-to-text-api">${stt}</a>.`,
  howH2: "Установите как обычное приложение",
  win: "Windows, Mac, Linux (Chrome, Edge, Brave):",
  winBody: "нажмите «Установить приложение» выше или значок установки в адресной строке. У него будет своё окно и значок на рабочем столе или в меню «Пуск».",
  android: "Android:",
  androidBody: "откройте эту страницу в Chrome, меню, Установить приложение.",
  ios: "iPhone и iPad:",
  iosBody: "в Safari нажмите «Поделиться», затем «На экран «Домой»».",
  note: (b, mb) => `Это веб-приложение, поэтому нет файла установки, которому надо доверять, и ничего, что может отметить антивирус. Обновления приходят сами, а удалить приложение из списка приложений системы можно в любой момент. При первом нажатии на Play модель голоса (около ${mb}) сохраняется на вашем устройстве; после этого всё работает без подключения.`,
  apiH2: "Встраиваете в своё приложение?",
  apiP: "Синтез речи и расшифровка работают на наших серверах через API, тариф за вызов и с ключом.",
  apiTts: "API синтеза речи", apiStt: "API распознавания речи", docs: "Документация",
  faqH2: "Вопросы",
  faq: [
    ["Можно установить на Windows, Mac, Android или iPhone?", "Да: Windows, Mac и Linux — в Chrome, Edge или Brave; Android — из меню браузера; iPhone — через «Поделиться» и «На экран «Домой»»."],
    ["Это бесплатно и работает офлайн?", "Да. Синтез речи и расшифровка работают на вашем устройстве, без аккаунта и без месячного лимита, и продолжают работать офлайн, когда модели сохранены на устройстве."],
    ["Как использовать речь в своём приложении?", "Синтез речи и расшифровка работают на наших серверах через API, тариф за вызов и с ключом."],
  ],
  pricing: "Цены", howTo: "Руководства", contact: "Контакты", terms: "Условия", privacy: "Конфиденциальность", install: "Установить приложение", signIn: "Войти",
  banned: [/elevenlabs/i, /\bИИ\b/, /возврат/i, /money.back/i, /10\.000 (символов|речи)/i, /30 минут/i, /зарегистрироваться/i],
  console: consoleOf("ru"),
};

const ZH: AppStrings = {
  title: ["{brand} Voice 应用：文字转语音与转写，可离线使用", "{brand} Voice：免费文字转语音应用，可离线使用", "{brand} Voice：免费文字转语音应用"],
  description: (b, v, l) => `在 Windows、Mac、Linux、Android 或 iPhone 上安装 ${b} Voice。${v} 个自然语音和语音转文字都在你自己的设备上运行：无需账户，设置后可离线使用。`,
  h1: "属于你自己的语音工作室。",
  lede: (b, v, l) => `在浏览器里用 ${v} 个语音（${l} 种语言）做文字转语音和转写，免费在自己的设备上使用，没有每月上限。不上传任何内容，也无需账户。`,
  offline: "你已离线。当语音和识别模型已经下载到本设备后，应用仍可继续使用。",
  upsellTts: (tts) => `想在自己的应用里使用？我们的<a href="/text-to-speech-api">${tts}</a>在我们的服务器上读出你的文字。`,
  upsellStt: (stt) => `应用里需要转写？请看<a href="/speech-to-text-api">${stt}</a>。`,
  howH2: "像普通应用一样安装",
  win: "Windows、Mac、Linux（Chrome、Edge、Brave）：",
  winBody: "点击上方的“安装应用”，或地址栏中的安装图标。它会拥有独立窗口，以及桌面或开始菜单中的图标。",
  android: "Android：",
  androidBody: "在 Chrome 中打开本页面，菜单，安装应用。",
  ios: "iPhone 与 iPad：",
  iosBody: "在 Safari 中点击“分享”，然后选择“添加到主屏幕”。",
  note: (b, mb) => `它是网页应用，因此没有需要信任的安装文件，也没有杀毒软件会标记的内容。更新会自动到达，你也可以随时从系统的应用列表中移除它。第一次点击播放时，语音模型（约 ${mb}）会保存到你的设备；之后无需联网即可使用。`,
  apiH2: "要集成到自己的应用？",
  apiP: "语音生成和转写在我们的服务器上通过 API 完成，按次计费，并使用密钥。",
  apiTts: "文字转语音 API", apiStt: "语音转文字 API", docs: "文档",
  faqH2: "常见问题",
  faq: [
    ["可以在 Windows、Mac、Android 或 iPhone 上安装吗？", "可以：Windows、Mac 和 Linux 使用 Chrome、Edge 或 Brave；Android 在浏览器菜单中；iPhone 通过“分享”后“添加到主屏幕”。"],
    ["免费吗？可以离线使用吗？", "可以。文字转语音和转写都在你自己的设备上运行，无需账户，没有每月上限；模型保存到设备后即可离线继续使用。"],
    ["如何在自己的应用中使用语音？", "语音生成和转写在我们的服务器上通过 API 完成，按次计费，并使用密钥。"],
  ],
  pricing: "价格", howTo: "使用指南", contact: "联系", terms: "条款", privacy: "隐私", install: "安装应用", signIn: "登录",
  banned: [/elevenlabs/i, /\bAI\b/, /退款/i, /money.back/i, /10,?000 (个字符|语音字符)/i, /30 ?分钟/i, /注册账户/i],
  console: consoleOf("zh"),
};

const UK: AppStrings = {
  title: ["Застосунок {brand} Voice: текст у мову та розпізнавання, офлайн", "{brand} Voice: безкоштовний застосунок синтезу мовлення, працює офлайн", "{brand} Voice: безкоштовний застосунок синтезу мовлення"],
  description: (b, v, l) => `Установіть ${b} Voice на Windows, Mac, Linux, Android або iPhone. ${v} природних голосів і розпізнавання мовлення працюють на вашому пристрої: без акаунта та офлайн після налаштування.`,
  h1: "Ваша голосова студія — на вашому пристрої.",
  lede: (b, v, l) => `Синтез мовлення з ${v} голосами (${l} мов) і розпізнавання в браузері безкоштовно на вашому пристрої та без місячного ліміту. Нічого не завантажується й акаунт не потрібен.`,
  offline: "Ви офлайн. Застосунок працюватиме далі, коли моделі голосу та розпізнавання вже завантажені на цей пристрій.",
  upsellTts: (tts) => `Хочете це у своєму застосунку? Наш <a href="/text-to-speech-api">${tts}</a> озвучує ваш текст на наших серверах.`,
  upsellStt: (stt) => `Потрібне розпізнавання в застосунку? Дивіться <a href="/speech-to-text-api">${stt}</a>.`,
  howH2: "Встановіть як звичайний застосунок",
  win: "Windows, Mac, Linux (Chrome, Edge, Brave):",
  winBody: "натисніть «Встановити застосунок» вище або значок встановлення в адресному рядку. Він матиме власне вікно та значок на робочому столі чи в меню «Пуск».",
  android: "Android:",
  androidBody: "відкрийте цю сторінку в Chrome, меню, Встановити застосунок.",
  ios: "iPhone та iPad:",
  iosBody: "у Safari натисніть «Поділитися», потім «На початковий екран».",
  note: (b, mb) => `Це вебзастосунок, тому немає файлу встановлення, якому треба довіряти, і нічого, що може позначити антивірус. Оновлення приходять самі, а прибрати застосунок зі списку системи можна будь-коли. Під час першого натискання на Play модель голосу (близько ${mb}) зберігається на вашому пристрої; після цього все працює без підключення.`,
  apiH2: "Вбудовуєте у власний застосунок?",
  apiP: "Синтез мовлення та розпізнавання працюють на наших серверах через API, тариф за виклик і з ключем.",
  apiTts: "API синтезу мовлення", apiStt: "API розпізнавання мовлення", docs: "Документація",
  faqH2: "Запитання",
  faq: [
    ["Чи можна встановити на Windows, Mac, Android або iPhone?", "Так: Windows, Mac і Linux — у Chrome, Edge або Brave; Android — з меню браузера; iPhone — через «Поділитися» та «На початковий екран»."],
    ["Це безкоштовно і працює офлайн?", "Так. Синтез мовлення та розпізнавання працюють на вашому пристрої, без акаунта та без місячного ліміту, і продовжують працювати офлайн, коли моделі збережені на пристрої."],
    ["Як використовувати мовлення у власному застосунку?", "Синтез мовлення та розпізнавання працюють на наших серверах через API, тариф за виклик і з ключем."],
  ],
  pricing: "Ціни", howTo: "Посібники", contact: "Контакти", terms: "Умови", privacy: "Приватність", install: "Встановити застосунок", signIn: "Увійти",
  banned: [/elevenlabs/i, /ШІ\b/, /повернення/i, /money.back/i, /10\.000 (символів|мовлення)/i, /30 хвилин/i, /зареєструватися/i],
  console: consoleOf("uk"),
};

const HI: AppStrings = {
  title: ["{brand} Voice ऐप: टेक्स्ट से आवाज़ और लिखित रूपांतरण, ऑफ़लाइन", "{brand} Voice: मुफ़्त टेक्स्ट-टू-स्पीच ऐप, ऑफ़लाइन चलता है", "{brand} Voice: मुफ़्त टेक्स्ट-टू-स्पीच ऐप"],
  description: (b, v, l) => `${b} Voice को Windows, Mac, Linux, Android या iPhone पर इंस्टॉल करें। ${v} प्राकृतिक आवाज़ें और बोली-से-टेक्स्ट आपके ही डिवाइस पर चलते हैं: कोई खाता नहीं, और सेटअप के बाद ऑफ़लाइन।`,
  h1: "आपकी आवाज़ की स्टूडियो, आपके ही डिवाइस पर।",
  lede: (b, v, l) => `${v} आवाज़ों (${l} भाषाएँ) में टेक्स्ट से आवाज़ और ब्राउज़र में लिखित रूपांतरण — आपके डिवाइस पर मुफ़्त, कोई मासिक सीमा नहीं। कुछ भी अपलोड नहीं होता और कोई खाता नहीं चाहिए।`,
  offline: "आप ऑफ़लाइन हैं। जब आवाज़ और सुनने के मॉडल इस डिवाइस पर आ जाएँ, तो ऐप काम करता रहेगा।",
  upsellTts: (tts) => `अपने ऐप में यही चाहिए? हमारी <a href="/text-to-speech-api">${tts}</a> आपके टेक्स्ट को हमारे सर्वर पर बोलती है।`,
  upsellStt: (stt) => `अपने ऐप में लिखित रूपांतरण चाहिए? <a href="/speech-to-text-api">${stt}</a> देखें।`,
  howH2: "किसी भी ऐप की तरह इंस्टॉल करें",
  win: "Windows, Mac, Linux (Chrome, Edge, Brave):",
  winBody: "ऊपर „ऐप इंस्टॉल करें“ दबाएँ, या एड्रेस बार में इंस्टॉल आइकन पर। इसकी अपनी विंडो और डेस्कटॉप या स्टार्ट मेन्यू में आइकन मिलेगा।",
  android: "Android:",
  androidBody: "इस पेज को Chrome में खोलें, मेन्यू, ऐप इंस्टॉल करें।",
  ios: "iPhone और iPad:",
  iosBody: "Safari में „शेयर“ दबाएँ, फिर „होम स्क्रीन पर जोड़ें“।",
  note: (b, mb) => `यह एक वेब ऐप है, इसलिए कोई इंस्टॉल फ़ाइल नहीं जिस पर भरोसा करना हो, और कुछ भी नहीं जिसे एंटीवायरस चिह्नित करे। अपडेट अपने आप आते हैं और ऐप को सिस्टम की ऐप सूची से कभी भी हटाया जा सकता है। पहली बार Play दबाने पर आवाज़ का मॉडल (लगभग ${mb}) आपके डिवाइस पर सेव हो जाता है; उसके बाद यह बिना कनेक्शन के काम करता है।`,
  apiH2: "इसे अपने ऐप में जोड़ रहे हैं?",
  apiP: "आवाज़ बनना और लिखित रूपांतरण हमारे सर्वर पर एक API से होता है, प्रति कॉल कीमत और एक कुंजी के साथ।",
  apiTts: "टेक्स्ट-टू-स्पीच API", apiStt: "स्पीच-टू-टेक्स्ट API", docs: "दस्तावेज़",
  faqH2: "सवाल",
  faq: [
    ["क्या मैं इसे Windows, Mac, Android या iPhone पर इंस्टॉल कर सकता हूँ?", "हाँ: Windows, Mac और Linux पर Chrome, Edge या Brave; Android पर ब्राउज़र मेन्यू से; iPhone पर „शेयर“ और „होम स्क्रीन पर जोड़ें“ से।"],
    ["क्या यह मुफ़्त है और ऑफ़लाइन चलता है?", "हाँ। टेक्स्ट से आवाज़ और लिखित रूपांतरण आपके ही डिवाइस पर चलते हैं, बिना खाते और बिना मासिक सीमा के, और मॉडल सेव होने के बाद बिना कनेक्शन के काम करते रहते हैं।"],
    ["अपने ऐप में आवाज़ का उपयोग कैसे करूँ?", "आवाज़ बनना और लिखित रूपांतरण हमारे सर्वर पर एक API से होता है, प्रति कॉल कीमत और एक कुंजी के साथ।"],
  ],
  pricing: "कीमत", howTo: "गाइड", contact: "संपर्क", terms: "शर्तें", privacy: "निजता", install: "ऐप इंस्टॉल करें", signIn: "साइन इन",
  banned: [/elevenlabs/i, /\bAI\b/, /रिफ़ंड/i, /money.back/i, /10,000 (अक्षर|आवाज़)/i, /30 मिनट/i, /खाता बनाएँ/i],
  console: consoleOf("hi"),
};

const ID: AppStrings = {
  title: ["Aplikasi {brand} Voice: teks jadi suara dan transkripsi, offline", "{brand} Voice: aplikasi teks jadi suara gratis, jalan offline", "{brand} Voice: aplikasi teks jadi suara gratis"],
  description: (b, v, l) => `Pasang ${b} Voice di Windows, Mac, Linux, Android, atau iPhone. ${v} suara natural dan ucapan jadi teks berjalan di perangkat Anda sendiri: tanpa akun, dan jalan offline setelah dipasang.`,
  h1: "Studio suara Anda, di perangkat Anda sendiri.",
  lede: (b, v, l) => `Teks jadi suara dengan ${v} suara (${l} bahasa) dan transkripsi di browser, gratis di perangkat Anda dan tanpa batas bulanan. Tidak ada yang diunggah dan tidak perlu akun.`,
  offline: "Anda sedang offline. Aplikasi tetap jalan setelah model suara dan mendengar telah diunduh ke perangkat ini.",
  upsellTts: (tts) => `Mau ini di aplikasi Anda? <a href="/text-to-speech-api">${tts}</a> kami membaca teks Anda di server kami.`,
  upsellStt: (stt) => `Butuh transkripsi di aplikasi Anda? Lihat <a href="/speech-to-text-api">${stt}</a>.`,
  howH2: "Pasang seperti aplikasi biasa",
  win: "Windows, Mac, Linux (Chrome, Edge, Brave):",
  winBody: "tekan Pasang aplikasi di atas, atau ikon pasang di bar alamat. Aplikasi ini punya jendela sendiri dan ikon di desktop atau menu Start.",
  android: "Android:",
  androidBody: "buka halaman ini di Chrome, menu, Pasang aplikasi.",
  ios: "iPhone dan iPad:",
  iosBody: "di Safari tekan Bagikan lalu Tambah ke Layar Utama.",
  note: (b, mb) => `Ini aplikasi web, jadi tidak ada berkas instalasi yang harus dipercaya dan tidak ada yang bisa ditandai antivirus. Pembaruan datang sendiri, dan Anda bisa menghapusnya dari daftar aplikasi sistem kapan saja. Saat pertama kali menekan Play, model suara (sekitar ${mb}) disimpan di perangkat Anda; setelahnya jalan tanpa koneksi.`,
  apiH2: "Menyisipkannya ke aplikasi sendiri?",
  apiP: "Pembuatan suara dan transkripsi berjalan di server kami lewat API, dengan harga per panggilan dan sebuah kunci.",
  apiTts: "API teks jadi suara", apiStt: "API ucapan jadi teks", docs: "Dokumentasi",
  faqH2: "Pertanyaan",
  faq: [
    ["Bisakah saya memasangnya di Windows, Mac, Android, atau iPhone?", "Bisa: Windows, Mac dan Linux di Chrome, Edge, atau Brave; Android dari menu browser; iPhone lewat Bagikan lalu Tambah ke Layar Utama."],
    ["Apakah gratis dan jalan offline?", "Ya. Teks jadi suara dan transkripsi berjalan di perangkat Anda sendiri, tanpa akun dan tanpa batas bulanan, serta tetap jalan offline setelah model tersimpan di perangkat."],
    ["Bagaimana memakai suara di aplikasi saya sendiri?", "Pembuatan suara dan transkripsi berjalan di server kami lewat API, dengan harga per panggilan dan sebuah kunci."],
  ],
  pricing: "Harga", howTo: "Panduan", contact: "Kontak", terms: "Ketentuan", privacy: "Privasi", install: "Pasang aplikasi", signIn: "Masuk",
  banned: [/elevenlabs/i, /\bAI\b/, /pengembalian/i, /money.back/i, /10\.000 (karakter|suara)/i, /30 menit/i, /membuat akun/i],
  console: consoleOf("id"),
};

export const APP_STRINGS: Record<Lang, AppStrings> = { en: EN, es: ES, de: DE, fr: FR, sv: SV, nl: NL, pt: PT, lt: LT, th: TH, ru: RU, zh: ZH, uk: UK, hi: HI, id: ID };

export default APP_STRINGS;