// The strings of the homepage blocks added on 27 Nov 2026 (menus, the drawn Studio view, the offer cards, the language
// and privacy questions), in every language. English is the source. They sit apart from home-body.ts so the two
// stay independently reviewable; the same rules hold (no rival names, no "AI" labels, no speed claims, no refund or
// money-back promise, nothing "unlimited": the free work has "no monthly cap"). Prices stay in US dollars.
import type { Lang } from "./locales";

export interface HomeExtra {
  products: string;
  /** The hero button: it leads to the start page. */
  start: string;
  freeH: string;
  useCases: string;
  /** The hero's two lines (they replace the older slogan in home-body.ts). */
  heroH1: string;
  heroAccent: string;
  shotAlt: string;
  shotText: string;
  shotCaption: string;
  chipDevice: string;
  offerTitle: string;
  freeP: string;
  /** "Starter" card text; `top` is the name of the biggest plan. */
  starterP: (top: string) => string;
  perMonth: string;
  payOnceH: string;
  payOnceP: string;
  /** The button that starts the entry plan; `name` is the plan's own name. */
  starterCta: (name: string) => string;
  /** The button that buys the one-off $1 pack. */
  packCta: string;
  compare: string;
  /** The hero's primary button: straight into Studio (29 Nov 2026, the owner: the studio must be easy to reach). */
  openStudio: string;
  /** The hero's secondary button, for a visitor who is not sure where to start; it leads to /start. */
  startQ: string;
  /** The badge on the free Studio tools. */
  freeBadge: string;
  /** The badge on tools included with a paid plan or the $1 pack. */
  paidBadge: string;
  /** The badge on the tool that has a paid tier. */
  proBadge: string;
  /** One line of what a monthly plan's balance buys, from the constants. */
  allowance: (chars: string, hours: string) => string;
  /** The payment promise, named where a buyer decides. */
  payPromise: string;
  /** The hero fact about plans: "Starter $3 a month or $1 once". */
  factPlans: (name: string, dollars: number) => string;
  faqLangQ: string;
  /** Voice, language and browser-transcription counts arrive as arguments. */
  faqLangA: (voices: number, languages: number, transcribe: number) => string;
  faqUploadQ: string;
  faqUploadA: string;
}

const EN: HomeExtra = {
  freeH: "Free",
  start: "Get started",
  products: "Products",
  useCases: "Use cases",
  heroH1: "Voiceovers, audiobooks and transcripts.",
  heroAccent: "Start with free voice tools.",
  shotAlt: "Illustration of the Studio text to speech view",
  shotText: "Welcome back. Your audiobook, voiced and ready to export.",
  shotCaption: "Illustration of Studio. The real one opens free, no account.",
  chipDevice: "Runs on your device",
  offerTitle: "Free to start. Upgrade when you need more.",
  freeP: "Short text to speech and short transcripts. No account.",
  starterP: () => "More voices and longer projects.",
  perMonth: " a month",
  starterCta: (name) => `Start ${name}`,
  packCta: "Get the $1 pack",
  payOnceH: "Pay once",
  payOnceP: "One payment, no subscription. The balance never expires.",
  compare: "Compare every plan",
  factPlans: (name, dollars) => `${name} $${dollars} a month or $1 once · `,
  faqLangQ: "Which languages does it support?",
  faqLangA: (v, l, t) => `Text to speech has ${v} voices in ${l} languages: English (US and UK), Spanish, French, Italian, Brazilian Portuguese, Hindi, Japanese and Mandarin Chinese. Transcription in your browser covers ${t} languages, and our servers transcribe more than 90 with a paid plan.`,
  faqUploadQ: "Is my text or audio uploaded?",
  faqUploadA: "Not in the free tools. They run on your own device, so your text and recordings are not uploaded. Server jobs send the file to us only for that job, and we do not keep it.",
    openStudio: "Open Studio free",
    startQ: "Not sure where to start?",
    freeBadge: "Free on your device",
    paidBadge: "Paid plan or $1 pack",
    proBadge: "Longer recordings with Pro",
  allowance: (c, h) => `about ${c} characters of hosted voices, or about ${h} hours of transcription`,
  payPromise: "Card, Apple Pay, Google Pay or Link, through Stripe. No account, nothing renews, and the key is on the very next page.",
};

const DE: HomeExtra = {
  freeH: "Kostenlos",
  start: "Loslegen",
  products: "Produkte", useCases: "Anwendungen",
  heroH1: "Sprachaufnahmen, Hörbücher und Transkripte.", heroAccent: "Kostenlos, auf deinem Gerät.",
  shotAlt: "Abbildung der Text-zu-Sprache-Ansicht im Studio",
  shotText: "Willkommen zurück. Dein Hörbuch, vertont und bereit zum Export.",
  shotCaption: "Abbildung des Studios. Das echte öffnet kostenlos, ohne Konto.",
  chipDevice: "Läuft auf deinem Gerät",
  offerTitle: "Kostenlos starten. Upgrade, wenn du mehr brauchst.",
  freeP: "Kurze Sprachausgabe und kurze Transkripte. Ohne Konto.",
  starterP: () => "Mehr Stimmen und längere Projekte.",
  perMonth: " im Monat", payOnceH: "Einmalig zahlen",
  starterCta: (name) => `${name} starten`,
  packCta: "$1-Paket holen", payOnceP: "Eine Zahlung, kein Abo. Das Guthaben läuft nie ab.",
  compare: "Alle Pläne vergleichen",
  factPlans: (name, d) => `${name} ${d} $ im Monat oder einmalig 1 $ · `,
  faqLangQ: "Welche Sprachen werden unterstützt?",
  faqLangA: (v, l, t) => `Text zu Sprache bietet ${v} Stimmen in ${l} Sprachen: Englisch (US und UK), Spanisch, Französisch, Italienisch, brasilianisches Portugiesisch, Hindi, Japanisch und Mandarin. Die Transkription in deinem Browser deckt ${t} Sprachen ab, unsere Server transkribieren mit einem Bezahlplan mehr als 90.`,
  faqUploadQ: "Werden mein Text oder mein Audio hochgeladen?",
  faqUploadA: "Nicht in den kostenlosen Werkzeugen. Sie laufen auf deinem eigenen Gerät, deshalb werden Text und Aufnahmen nicht hochgeladen. Serveraufträge senden uns die Datei nur für diesen Auftrag, und wir behalten sie nicht.",
    openStudio: "Studio kostenlos öffnen",
    startQ: "Noch nicht sicher, wo du anfangen willst?",
    freeBadge: "Kostenlos auf deinem Gerät",
    paidBadge: "Bezahlplan oder $1-Paket",
    proBadge: "Längere Aufnahmen mit Pro",
  allowance: (c, h) => `etwa ${c} Zeichen gehostete Stimmen oder etwa ${h} Stunden Transkription`,
  payPromise: "Karte, Apple Pay, Google Pay oder Link über Stripe. Kein Konto, nichts verlängert sich, und der Schlüssel ist auf der nächsten Seite.",
};

const ES: HomeExtra = {
  freeH: "Gratis",
  start: "Empezar",
  products: "Productos", useCases: "Casos de uso",
  heroH1: "Locuciones, audiolibros y transcripciones.", heroAccent: "Gratis, en tu dispositivo.",
  shotAlt: "Ilustración de la vista de texto a voz del Studio",
  shotText: "Bienvenido de nuevo. Tu audiolibro, narrado y listo para exportar.",
  shotCaption: "Ilustración del Studio. El real se abre gratis, sin cuenta.",
  chipDevice: "Funciona en tu dispositivo",
  offerTitle: "Empieza gratis. Mejora cuando necesites más.",
  freeP: "Texto a voz corto y transcripciones cortas. Sin cuenta.",
  starterP: () => "Más voces y proyectos más largos.",
  perMonth: " al mes", payOnceH: "Pago único",
  starterCta: (name) => `Empezar ${name}`,
  packCta: "Conseguir el paquete de $1", payOnceP: "Un solo pago, sin suscripción. El saldo nunca caduca.",
  compare: "Comparar todos los planes",
  factPlans: (name, d) => `${name} ${d} $ al mes o 1 $ una vez · `,
  faqLangQ: "¿Qué idiomas admite?",
  faqLangA: (v, l, t) => `El texto a voz tiene ${v} voces en ${l} idiomas: inglés (EE. UU. y Reino Unido), español, francés, italiano, portugués de Brasil, hindi, japonés y chino mandarín. La transcripción en tu navegador cubre ${t} idiomas, y nuestros servidores transcriben más de 90 con un plan de pago.`,
  faqUploadQ: "¿Se suben mi texto o mi audio?",
  faqUploadA: "No en las herramientas gratuitas. Funcionan en tu propio dispositivo, así que tu texto y tus grabaciones no se suben. Los trabajos en servidor nos envían el archivo solo para ese trabajo, y no lo conservamos.",
    openStudio: "Abrir Studio gratis",
    startQ: "¿No sabes por dónde empezar?",
    freeBadge: "Gratis en tu dispositivo",
    paidBadge: "Plan de pago o paquete de $1",
    proBadge: "Grabaciones más largas con Pro",
  allowance: (c, h) => `unos ${c} caracteres de voces alojadas o unas ${h} horas de transcripción`,
  payPromise: "Tarjeta, Apple Pay, Google Pay o Link, con Stripe. Sin cuenta, no se renueva nada y la clave está en la página siguiente.",
};

const FR: HomeExtra = {
  freeH: "Gratuit",
  start: "Commencer",
  products: "Produits", useCases: "Cas d’usage",
  heroH1: "Voix off, livres audio et transcriptions.", heroAccent: "Gratuit, sur votre appareil.",
  shotAlt: "Illustration de la vue synthèse vocale du Studio",
  shotText: "Bon retour. Votre livre audio, narré et prêt à exporter.",
  shotCaption: "Illustration du Studio. Le vrai s’ouvre gratuitement, sans compte.",
  chipDevice: "Fonctionne sur votre appareil",
  offerTitle: "Gratuit pour commencer. Passez à plus quand il le faut.",
  freeP: "Synthèse vocale courte et transcriptions courtes. Sans compte.",
  starterP: () => "Plus de voix et des projets plus longs.",
  perMonth: " par mois", payOnceH: "Paiement unique",
  starterCta: (name) => `Démarrer ${name}`,
  packCta: "Prendre le pack à $1", payOnceP: "Un seul paiement, sans abonnement. Le solde n'expire jamais.",
  compare: "Comparer toutes les formules",
  factPlans: (name, d) => `${name} ${d} $ par mois ou 1 $ une fois · `,
  faqLangQ: "Quelles langues sont prises en charge ?",
  faqLangA: (v, l, t) => `La synthèse vocale propose ${v} voix en ${l} langues : anglais (États-Unis et Royaume-Uni), espagnol, français, italien, portugais du Brésil, hindi, japonais et mandarin. La transcription dans votre navigateur couvre ${t} langues, et nos serveurs en transcrivent plus de 90 avec une formule payante.`,
  faqUploadQ: "Mon texte ou mon audio est-il envoyé ?",
  faqUploadA: "Pas dans les outils gratuits. Ils fonctionnent sur votre appareil, donc votre texte et vos enregistrements ne sont pas envoyés. Les travaux sur serveur nous envoient le fichier uniquement pour ce travail, et nous ne le conservons pas.",
    openStudio: "Ouvrir Studio gratuitement",
    startQ: "Vous ne savez pas par où commencer ?",
    freeBadge: "Gratuit sur votre appareil",
    paidBadge: "Formule payante ou pack à $1",
    proBadge: "Enregistrements plus longs avec Pro",
  allowance: (c, h) => `environ ${c} caractères de voix hébergées ou environ ${h} heures de transcription`,
  payPromise: "Carte, Apple Pay, Google Pay ou Link, via Stripe. Sans compte, rien ne se renouvelle et la clé est sur la page suivante.",
};

const SV: HomeExtra = {
  freeH: "Gratis",
  start: "Kom igång",
  products: "Produkter", useCases: "Användningsområden",
  heroH1: "Berättarröster, ljudböcker och transkriptioner.", heroAccent: "Gratis, på din egen enhet.",
  shotAlt: "Illustration av Studios vy för text till tal",
  shotText: "Välkommen tillbaka. Din ljudbok, inläst och redo att exportera.",
  shotCaption: "Illustration av Studio. Det riktiga öppnas gratis, utan konto.",
  chipDevice: "Körs på din enhet",
  offerTitle: "Gratis att börja med. Uppgradera när du behöver mer.",
  freeP: "Kort text till tal och korta transkriptioner. Utan konto.",
  starterP: () => "Fler röster och längre projekt.",
  perMonth: " i månaden", payOnceH: "En betalning",
  starterCta: (name) => `Starta ${name}`,
  packCta: "Skaffa $1-paketet", payOnceP: "En betalning, ingen prenumeration. Saldoet upphör aldrig.",
  compare: "Jämför alla planer",
  factPlans: (name, d) => `${name} ${d} $ i månaden eller 1 $ en gång · `,
  faqLangQ: "Vilka språk stöds?",
  faqLangA: (v, l, t) => `Text till tal har ${v} röster på ${l} språk: engelska (USA och Storbritannien), spanska, franska, italienska, brasiliansk portugisiska, hindi, japanska och mandarin. Transkription i din webbläsare täcker ${t} språk, och våra servrar transkriberar över 90 med en betalplan.`,
  faqUploadQ: "Laddas min text eller mitt ljud upp?",
  faqUploadA: "Inte i de gratis verktygen. De körs på din egen enhet, så din text och dina inspelningar laddas inte upp. Serverjobb skickar filen till oss bara för just det jobbet, och vi sparar den inte.",
    openStudio: "Öppna Studio gratis",
    startQ: "Osäker på var du ska börja?",
    freeBadge: "Gratis på din enhet",
    paidBadge: "Betalplan eller $1-paket",
    proBadge: "Längre inspelningar med Pro",
  allowance: (c, h) => `cirka ${c} tecken med värdröster eller cirka ${h} timmars transkribering`,
  payPromise: "Kort, Apple Pay, Google Pay eller Link via Stripe. Inget konto, inget förnyas och nyckeln är på nästa sida.",
};

const NL: HomeExtra = {
  freeH: "Gratis",
  start: "Aan de slag",
  products: "Producten", useCases: "Toepassingen",
  heroH1: "Voice-overs, luisterboeken en transcripties.", heroAccent: "Gratis, op je eigen apparaat.",
  shotAlt: "Illustratie van de tekst-naar-spraakweergave in Studio",
  shotText: "Welkom terug. Je luisterboek, ingesproken en klaar om te exporteren.",
  shotCaption: "Illustratie van Studio. De echte opent gratis, zonder account.",
  chipDevice: "Draait op je apparaat",
  offerTitle: "Gratis starten. Upgrade als je meer nodig hebt.",
  freeP: "Korte tekst-naar-spraak en korte transcripties. Zonder account.",
  starterP: () => "Meer stemmen en langere projecten.",
  perMonth: " per maand", payOnceH: "Eenmalig betalen",
  starterCta: (name) => `Start ${name}`,
  packCta: "Haal het $1-pakket", payOnceP: "Eén betaling, geen abonnement. Het saldo verloopt nooit.",
  compare: "Vergelijk alle abonnementen",
  factPlans: (name, d) => `${name} $${d} per maand of eenmalig $1 · `,
  faqLangQ: "Welke talen worden ondersteund?",
  faqLangA: (v, l, t) => `Tekst-naar-spraak heeft ${v} stemmen in ${l} talen: Engels (VS en VK), Spaans, Frans, Italiaans, Braziliaans Portugees, Hindi, Japans en Mandarijn. Transcriptie in je browser dekt ${t} talen, en onze servers transcriberen er meer dan 90 met een betaald abonnement.`,
  faqUploadQ: "Worden mijn tekst of audio geüpload?",
  faqUploadA: "Niet in de gratis tools. Ze draaien op je eigen apparaat, dus je tekst en opnamen worden niet geüpload. Serverklussen sturen ons het bestand alleen voor die klus, en we bewaren het niet.",
    openStudio: "Open Studio gratis",
    startQ: "Weet je niet waar je moet beginnen?",
    freeBadge: "Gratis op je apparaat",
    paidBadge: "Betaald abonnement of pakket van $1",
    proBadge: "Langere opnames met Pro",
  allowance: (c, h) => `ongeveer ${c} tekens aan gehoste stemmen of ongeveer ${h} uur transcriptie`,
  payPromise: "Kaart, Apple Pay, Google Pay of Link via Stripe. Geen account, niets vernieuwt zich en de sleutel staat op de volgende pagina.",
};

const LT: HomeExtra = {
  freeH: "Nemokamai",
  start: "Pradėti",
  products: "Produktai", useCases: "Naudojimo atvejai",
  heroH1: "Įgarsinimai, audioknygos ir transkripcijos.", heroAccent: "Nemokamai, jūsų įrenginyje.",
  shotAlt: "Studijos teksto į kalbą rodinio iliustracija",
  shotText: "Sveiki sugrįžę. Jūsų audioknyga įgarsinta ir paruošta eksportuoti.",
  shotCaption: "Studijos iliustracija. Tikroji atsidaro nemokamai, be paskyros.",
  chipDevice: "Veikia jūsų įrenginyje",
  offerTitle: "Pradėkite nemokamai. Pasirinkite daugiau, kai prireiks.",
  freeP: "Trumpas tekstas į kalbą ir trumpos transkripcijos. Be paskyros.",
  starterP: () => "Daugiau balsų ir ilgesni projektai.",
  perMonth: " per mėnesį", payOnceH: "Mokėti vieną kartą",
  starterCta: (name) => `Pradėti „${name}“`,
  packCta: "Gauti $1 paketą", payOnceP: "Vienas mokėjimas, jokios prenumeratos. Likutis niekada nesibaigia.",
  compare: "Palyginti visus planus",
  factPlans: (name, d) => `${name} ${d} $ per mėnesį arba 1 $ vieną kartą · `,
  faqLangQ: "Kokias kalbas palaiko?",
  faqLangA: (v, l, t) => `Teksto į kalbą paslauga turi ${v} balsų ${l} kalbomis: anglų (JAV ir JK), ispanų, prancūzų, italų, Brazilijos portugalų, hindi, japonų ir mandarinų. Transkripcija jūsų naršyklėje apima ${t} kalbų, o mūsų serveriai su mokamu planu transkribuoja daugiau nei 90.`,
  faqUploadQ: "Ar mano tekstas ar garsas keliamas į serverį?",
  faqUploadA: "Ne nemokamuose įrankiuose. Jie veikia jūsų įrenginyje, todėl tekstas ir įrašai nekeliami. Serverio darbai mums siunčia failą tik tam darbui, ir mes jo nesaugome.",
    openStudio: "Atidaryti Studio nemokamai",
    startQ: "Nežinote, nuo ko pradėti?",
    freeBadge: "Nemokamai jūsų įrenginyje",
    paidBadge: "Mokamas planas arba $1 paketas",
    proBadge: "Ilgesni įrašai su Pro",
  allowance: (c, h) => `apie ${c} simbolių talpinamų balsų arba apie ${h} valandų transkripcijos`,
  payPromise: "Kortele, Apple Pay, Google Pay arba Link per Stripe. Be paskyros, niekas nesinaujina ir raktas rasite kitame puslapyje.",
};

const TH: HomeExtra = {
  freeH: "ฟรี",
  start: "เริ่มต้นใช้งาน",
  products: "ผลิตภัณฑ์", useCases: "กรณีการใช้งาน",
  heroH1: "เสียงพากย์ หนังสือเสียง และบทถอดเสียง", heroAccent: "ฟรี ทำงานบนอุปกรณ์ของคุณ",
  shotAlt: "ภาพประกอบหน้าจอแปลงข้อความเป็นเสียงใน Studio",
  shotText: "ยินดีต้อนรับกลับ หนังสือเสียงของคุณอ่านเสร็จและพร้อมส่งออก",
  shotCaption: "ภาพประกอบของ Studio ตัวจริงเปิดใช้ฟรี ไม่ต้องมีบัญชี",
  chipDevice: "ทำงานบนอุปกรณ์ของคุณ",
  offerTitle: "เริ่มต้นฟรี อัปเกรดเมื่อต้องการมากขึ้น",
  freeP: "แปลงข้อความเป็นเสียงแบบสั้นและบทถอดเสียงสั้น ไม่ต้องมีบัญชี",
  starterP: () => "เสียงมากขึ้นและโปรเจกต์ที่ยาวขึ้น",
  perMonth: " ต่อเดือน", payOnceH: "จ่ายครั้งเดียว",
  starterCta: (name) => `เริ่ม ${name}`,
  packCta: "ซื้อแพ็ก $1", payOnceP: "ชำระครั้งเดียว ไม่มีการสมัครสมาชิก วงเงินไม่หมดอายุ",
  compare: "เปรียบเทียบทุกแผน",
  factPlans: (name, d) => `${name} $${d} ต่อเดือน หรือ $1 ครั้งเดียว · `,
  faqLangQ: "รองรับภาษาอะไรบ้าง",
  faqLangA: (v, l, t) => `การแปลงข้อความเป็นเสียงมี ${v} เสียงใน ${l} ภาษา ได้แก่ อังกฤษ (สหรัฐฯ และสหราชอาณาจักร) สเปน ฝรั่งเศส อิตาลี โปรตุเกสบราซิล ฮินดี ญี่ปุ่น และจีนกลาง การถอดเสียงในเบราว์เซอร์ของคุณครอบคลุม ${t} ภาษา และเซิร์ฟเวอร์ของเราถอดเสียงได้มากกว่า 90 ภาษาด้วยแผนแบบชำระเงิน`,
  faqUploadQ: "ข้อความหรือเสียงของฉันถูกอัปโหลดไหม",
  faqUploadA: "ไม่ใช่ในเครื่องมือฟรี เครื่องมือเหล่านี้ทำงานบนอุปกรณ์ของคุณเอง ข้อความและเสียงบันทึกจึงไม่ถูกอัปโหลด งานบนเซิร์ฟเวอร์จะส่งไฟล์ให้เราเฉพาะสำหรับงานนั้น และเราไม่เก็บไว้",
    openStudio: "เปิด Studio ฟรี",
    startQ: "ไม่แน่ใจว่าจะเริ่มจากไหน?",
    freeBadge: "ฟรีบนอุปกรณ์ของคุณ",
    paidBadge: "แพ็กเกจแบบชำระเงินหรือแพ็ก $1",
    proBadge: "ไฟล์เสียงที่ยาวกว่านั้นใช้ Pro",
  allowance: (c, h) => `ประมาณ ${c} ตัวอักษรของเสียงโฮสต์ หรือประมาณ ${h} ชั่วโมงของการถอดเสียง`,
  payPromise: "จ่ายด้วยบัตร Apple Pay Google Pay หรือ Link ผ่าน Stripe ไม่ต้องมีบัญชี ไม่มีการต่ออายุ และโค้ดของคุณอยู่หน้าถัดไป",
};

const PT: HomeExtra = {
  freeH: "Grátis",
  start: "Começar",
  products: "Produtos", useCases: "Casos de uso",
  heroH1: "Locuções, audiolivros e transcrições.", heroAccent: "Grátis, no seu dispositivo.",
  shotAlt: "Ilustração da visualização de texto para fala do Studio",
  shotText: "Bem-vindo de volta. Seu audiolivro, narrado e pronto para exportar.",
  shotCaption: "Ilustração do Studio. O verdadeiro abre grátis, sem conta.",
  chipDevice: "Funciona no seu dispositivo",
  offerTitle: "Comece grátis. Faça upgrade quando precisar de mais.",
  freeP: "Texto para fala curto e transcrições curtas. Sem conta.",
  starterP: () => "Mais vozes e projetos mais longos.",
  perMonth: " por mês", payOnceH: "Pagamento único",
  starterCta: (name) => `Começar ${name}`,
  packCta: "Comprar o pacote de $1", payOnceP: "Um só pagamento, sem assinatura. O saldo nunca expira.",
  compare: "Comparar todos os planos",
  factPlans: (name, d) => `${name} $${d} por mês ou $1 uma vez · `,
  faqLangQ: "Quais idiomas são aceitos?",
  faqLangA: (v, l, t) => `O texto para fala tem ${v} vozes em ${l} idiomas: inglês (EUA e Reino Unido), espanhol, francês, italiano, português do Brasil, hindi, japonês e mandarim. A transcrição no seu navegador cobre ${t} idiomas, e nossos servidores transcrevem mais de 90 com um plano pago.`,
  faqUploadQ: "Meu texto ou áudio é enviado?",
  faqUploadA: "Não nas ferramentas gratuitas. Elas funcionam no seu próprio dispositivo, então seu texto e suas gravações não são enviados. Os trabalhos em servidor nos enviam o arquivo apenas para aquele trabalho, e não o guardamos.",
    openStudio: "Abrir o Studio grátis",
    startQ: "Não sabe por onde começar?",
    freeBadge: "Grátis no seu dispositivo",
    paidBadge: "Plano pago ou pacote de $1",
    proBadge: "Gravações mais longas com o Pro",
  allowance: (c, h) => `cerca de ${c} caracteres de vozes hospedadas ou cerca de ${h} horas de transcrição`,
  payPromise: "Cartão, Apple Pay, Google Pay ou Link, pelo Stripe. Sem conta, nada se renova e a chave está na página seguinte.",
};

const RU: HomeExtra = {
  freeH: "Бесплатно",
  start: "Начать",
  products: "Продукты", useCases: "Сценарии использования",
  heroH1: "Озвучка, аудиокниги и расшифровки.", heroAccent: "Бесплатно, на вашем устройстве.",
  shotAlt: "Иллюстрация экрана преобразования текста в речь в Studio",
  shotText: "С возвращением. Ваша аудиокнига озвучена и готова к экспорту.",
  shotCaption: "Иллюстрация Studio. Настоящая открывается бесплатно, без аккаунта.",
  chipDevice: "Работает на вашем устройстве",
  offerTitle: "Начните бесплатно. Переходите на больше, когда понадобится.",
  freeP: "Короткое преобразование текста в речь и короткие расшифровки. Без аккаунта.",
  starterP: () => "Больше голосов и более длинные проекты.",
  perMonth: " в месяц", payOnceH: "Разовая оплата",
  starterCta: (name) => `Начать ${name}`,
  packCta: "Купить пакет за $1", payOnceP: "Один платёж, без подписки. Баланс не сгорает.",
  compare: "Сравнить все тарифы",
  factPlans: (name, d) => `${name} ${d} $ в месяц или 1 $ один раз · `,
  faqLangQ: "Какие языки поддерживаются?",
  faqLangA: (v, l, t) => `В преобразовании текста в речь ${v} голосов на ${l} языках: английский (США и Великобритания), испанский, французский, итальянский, бразильский португальский, хинди, японский и китайский (мандаринский). Расшифровка в вашем браузере охватывает ${t} языков, а наши серверы с платным тарифом расшифровывают более 90.`,
  faqUploadQ: "Загружаются ли мой текст или аудио?",
  faqUploadA: "В бесплатных инструментах нет. Они работают на вашем устройстве, поэтому текст и записи не загружаются. Серверные задачи отправляют нам файл только для этой задачи, и мы его не храним.",
    openStudio: "Открыть Studio бесплатно",
    startQ: "Не знаете, с чего начать?",
    freeBadge: "Бесплатно на вашем устройстве",
    paidBadge: "Платный план или пакет за $1",
    proBadge: "Более длинные записи с Pro",
  allowance: (c, h) => `около ${c} символов размещённых голосов или около ${h} часов расшифровки`,
  payPromise: "Карта, Apple Pay, Google Pay или Link через Stripe. Без аккаунта, без продлений, и ключ будет на следующей странице.",
};

const ZH: HomeExtra = {
  freeH: "免费",
  start: "开始使用",
  products: "产品", useCases: "使用场景",
  heroH1: "配音、有声书和转写。", heroAccent: "免费，在你的设备上运行。",
  shotAlt: "Studio 文字转语音界面示意图",
  shotText: "欢迎回来。你的有声书已配音，可以导出。",
  shotCaption: "Studio 示意图。真正的 Studio 免费打开，无需账户。",
  chipDevice: "在你的设备上运行",
  offerTitle: "免费开始。需要更多时再升级。",
  freeP: "短文本转语音和短转写。无需账户。",
  starterP: () => "更多声音，更长的项目。",
  perMonth: " / 月", payOnceH: "一次性付费",
  starterCta: (name) => `开始 ${name}`,
  packCta: "获取 $1 套餐", payOnceP: "一次付款，无需订阅。余额永不过期。",
  compare: "比较所有套餐",
  factPlans: (name, d) => `${name} 每月 ${d} 美元，或一次性 1 美元 · `,
  faqLangQ: "支持哪些语言？",
  faqLangA: (v, l, t) => `文字转语音提供 ${v} 种声音，覆盖 ${l} 种语言：英语（美国和英国）、西班牙语、法语、意大利语、巴西葡萄牙语、印地语、日语和普通话。浏览器中的转写涵盖 ${t} 种语言，付费套餐下我们的服务器可转写 90 多种语言。`,
  faqUploadQ: "我的文字或音频会被上传吗？",
  faqUploadA: "免费工具不会。它们在你自己的设备上运行，所以你的文字和录音不会被上传。服务器任务只为该任务把文件发给我们，我们不会保留。",
    openStudio: "免费打开 Studio",
    startQ: "不知道从哪里开始？",
    freeBadge: "免费，在你的设备上",
    paidBadge: "付费计划或 1 美元套餐",
    proBadge: "更长的录音用 Pro",
  allowance: (c, h) => `约 ${c} 个托管语音字符，或约 ${h} 小时转录`,
  payPromise: "银行卡、Apple Pay、Google Pay 或 Link，通过 Stripe 支付。无需账户，不会自动续订，密钥就在下一页。",
};

const UK: HomeExtra = {
  freeH: "Безкоштовно",
  start: "Почати",
  products: "Продукти", useCases: "Сценарії використання",
  heroH1: "Озвучення, аудіокниги та розшифрування.", heroAccent: "Безкоштовно, на вашому пристрої.",
  shotAlt: "Ілюстрація екрана перетворення тексту на мовлення в Studio",
  shotText: "З поверненням. Вашу аудіокнигу озвучено, і вона готова до експорту.",
  shotCaption: "Ілюстрація Studio. Справжня відкривається безкоштовно, без облікового запису.",
  chipDevice: "Працює на вашому пристрої",
  offerTitle: "Починайте безкоштовно. Переходьте на більше, коли знадобиться.",
  freeP: "Коротке перетворення тексту на мовлення та короткі розшифрування. Без облікового запису.",
  starterP: () => "Більше голосів і довші проєкти.",
  perMonth: " на місяць", payOnceH: "Разова оплата",
  starterCta: (name) => `Почати ${name}`,
  packCta: "Придбати пакет за $1", payOnceP: "Один платёж, без підписки. Баланс не згорає.",
  compare: "Порівняти всі плани",
  factPlans: (name, d) => `${name} ${d} $ на місяць або 1 $ одноразово · `,
  faqLangQ: "Які мови підтримуються?",
  faqLangA: (v, l, t) => `Перетворення тексту на мовлення має ${v} голосів ${l} мовами: англійська (США та Велика Британія), іспанська, французька, італійська, бразильська португальська, гінді, японська та китайська (путунхуа). Розшифрування у вашому браузері охоплює ${t} мов, а наші сервери з платним планом розшифровують понад 90.`,
  faqUploadQ: "Чи завантажуються мій текст або аудіо?",
  faqUploadA: "У безкоштовних інструментах ні. Вони працюють на вашому пристрої, тому текст і записи не завантажуються. Серверні завдання надсилають нам файл лише для цього завдання, і ми його не зберігаємо.",
    openStudio: "Відкрити Studio безкоштовно",
    startQ: "Не знаєте, з чого почати?",
    freeBadge: "Безкоштовно на вашому пристрої",
    paidBadge: "Платний план або пакет за $1",
    proBadge: "Довші записи з Pro",
  allowance: (c, h) => `близько ${c} символів розміщених голосів або близько ${h} годин транскрибування`,
  payPromise: "Картка, Apple Pay, Google Pay або Link через Stripe. Без акаунта, без поновлень, і ключ буде на наступній сторінці.",
};

const HI: HomeExtra = {
  freeH: "मुफ़्त",
  start: "शुरू करें",
  products: "उत्पाद", useCases: "उपयोग के मामले",
  heroH1: "वॉइसओवर, ऑडियोबुक और ट्रांसक्रिप्ट।", heroAccent: "मुफ़्त, आपके अपने डिवाइस पर।",
  shotAlt: "Studio के टेक्स्ट-टू-स्पीच दृश्य का चित्र",
  shotText: "वापसी पर स्वागत है। आपकी ऑडियोबुक तैयार है और एक्सपोर्ट के लिए पूरी है।",
  shotCaption: "Studio का चित्र। असली Studio मुफ़्त खुलता है, बिना खाते के।",
  chipDevice: "आपके डिवाइस पर चलता है",
  offerTitle: "मुफ़्त में शुरू करें। ज़्यादा की ज़रूरत हो तो अपग्रेड करें।",
  freeP: "छोटा टेक्स्ट-टू-स्पीच और छोटे ट्रांसक्रिप्ट। बिना खाते के।",
  starterP: () => "ज़्यादा आवाज़ें और लंबे प्रोजेक्ट।",
  perMonth: " प्रति माह", payOnceH: "एक बार भुगतान",
  starterCta: (name) => `${name} शुरू करें`,
  packCta: "$1 पैक लें", payOnceP: "एक बार का भुगतान, कोई सदस्यता नहीं। शेष राशि कभी समाप्त नहीं होती।",
  compare: "सभी प्लान की तुलना करें",
  factPlans: (name, d) => `${name} ${d} डॉलर प्रति माह या एक बार 1 डॉलर · `,
  faqLangQ: "यह कौन-सी भाषाओं का समर्थन करता है?",
  faqLangA: (v, l, t) => `टेक्स्ट-टू-स्पीच में ${l} भाषाओं में ${v} आवाज़ें हैं: अंग्रेज़ी (अमेरिका और ब्रिटेन), स्पेनिश, फ़्रेंच, इतालवी, ब्राज़ीली पुर्तगाली, हिन्दी, जापानी और मंदारिन चीनी। आपके ब्राउज़र में ट्रांसक्रिप्शन ${t} भाषाओं को कवर करता है, और भुगतान वाले प्लान के साथ हमारे सर्वर 90 से अधिक भाषाओं में ट्रांसक्राइब करते हैं।`,
  faqUploadQ: "क्या मेरा टेक्स्ट या ऑडियो अपलोड होता है?",
  faqUploadA: "मुफ़्त टूल में नहीं। वे आपके अपने डिवाइस पर चलते हैं, इसलिए आपका टेक्स्ट और रिकॉर्डिंग अपलोड नहीं होती। सर्वर वाले काम केवल उसी काम के लिए फ़ाइल हमें भेजते हैं, और हम उसे रखते नहीं।",
    openStudio: "Studio मुफ़्त खोलें",
    startQ: "पता नहीं कहाँ से शुरू करें?",
    freeBadge: "आपके डिवाइस पर मुफ़्त",
    paidBadge: "सशुल्क प्लान या $1 पैक",
    proBadge: "लंबी रिकॉर्डिंग Pro से",
  allowance: (c, h) => `लगभग ${c} होस्टेड आवाज़ों के अक्षर या लगभग ${h} घंटे का ट्रांसक्रिप्शन`,
  payPromise: "कार्ड, Apple Pay, Google Pay या Link, Stripe के ज़रिए। कोई खाता नहीं, कुछ भी नवीनीकृत नहीं होता, और कुंजी अगले पृष्ठ पर है।",
};

const ID: HomeExtra = {
  freeH: "Gratis",
  start: "Mulai",
  products: "Produk", useCases: "Kasus penggunaan",
  heroH1: "Sulih suara, buku audio, dan transkrip.", heroAccent: "Gratis, di perangkat Anda.",
  shotAlt: "Ilustrasi tampilan teks ke suara di Studio",
  shotText: "Selamat datang kembali. Buku audio Anda sudah dibacakan dan siap diekspor.",
  shotCaption: "Ilustrasi Studio. Yang asli terbuka gratis, tanpa akun.",
  chipDevice: "Berjalan di perangkat Anda",
  offerTitle: "Mulai gratis. Tingkatkan saat butuh lebih.",
  freeP: "Teks ke suara singkat dan transkrip singkat. Tanpa akun.",
  starterP: () => "Lebih banyak suara dan proyek lebih panjang.",
  perMonth: " per bulan", payOnceH: "Bayar sekali",
  starterCta: (name) => `Mulai ${name}`,
  packCta: "Ambil paket $1", payOnceP: "Satu pembayaran, tanpa langganan. Saldo tidak pernah kedaluwarsa.",
  compare: "Bandingkan semua paket",
  factPlans: (name, d) => `${name} $${d} per bulan atau $1 sekali bayar · `,
  faqLangQ: "Bahasa apa saja yang didukung?",
  faqLangA: (v, l, t) => `Teks ke suara memiliki ${v} suara dalam ${l} bahasa: Inggris (AS dan Inggris Raya), Spanyol, Prancis, Italia, Portugis Brasil, Hindi, Jepang, dan Mandarin. Transkripsi di browser Anda mencakup ${t} bahasa, dan server kami mentranskripsi lebih dari 90 dengan paket berbayar.`,
  faqUploadQ: "Apakah teks atau audio saya diunggah?",
  faqUploadA: "Tidak di alat gratis. Alat itu berjalan di perangkat Anda sendiri, sehingga teks dan rekaman Anda tidak diunggah. Pekerjaan di server mengirim berkas kepada kami hanya untuk pekerjaan itu, dan kami tidak menyimpannya.",
    openStudio: "Buka Studio gratis",
    startQ: "Tidak yakin mau mulai dari mana?",
    freeBadge: "Gratis di perangkat Anda",
    paidBadge: "Paket berbayar atau paket $1",
    proBadge: "Rekaman lebih panjang dengan Pro",
  allowance: (c, h) => `sekitar ${c} karakter suara terhosting atau sekitar ${h} jam transkripsi`,
  payPromise: "Kartu, Apple Pay, Google Pay atau Link melalui Stripe. Tanpa akun, tidak ada perpanjangan, dan kunci Anda ada di halaman berikutnya.",
};

/** The added homepage blocks in every language. A language missing here falls back to English in home-page.ts. */
export const HOME_EXTRA: Record<Lang, HomeExtra> = {
  en: EN, de: DE, es: ES, fr: FR, sv: SV, nl: NL, lt: LT, th: TH, pt: PT, ru: RU, zh: ZH, uk: UK, hi: HI, id: ID,
};
