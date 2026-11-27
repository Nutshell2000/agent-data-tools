// The strings of the homepage blocks added on 27 Nov 2026 (menus, the drawn Studio view, the offer cards, the language
// and privacy questions), in every language. English is the source. They sit apart from home-body.ts so the two
// stay independently reviewable; the same rules hold (no rival names, no "AI" labels, no speed claims, no refund or
// money-back promise, nothing "unlimited": the free work has "no monthly cap"). Prices stay in US dollars.
import type { Lang } from "./locales";

export interface HomeExtra {
  products: string;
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
  compare: string;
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
  products: "Products",
  useCases: "Use cases",
  heroH1: "Voiceovers, audiobooks and transcripts.",
  heroAccent: "Free, on your device.",
  shotAlt: "Illustration of the Studio text to speech view",
  shotText: "Welcome back. Your audiobook, voiced and ready to export.",
  shotCaption: "Illustration of Studio. The real one opens free, no account.",
  chipDevice: "Runs on your device",
  offerTitle: "Free to start. Pay only for our servers.",
  freeP: "Text to speech, transcription and audio clean-up that run on your device. No monthly cap, no account, nothing uploaded.",
  starterP: (top) => `Server-side voices and transcription for occasional jobs. Bigger plans up to ${top}.`,
  perMonth: " a month",
  payOnceH: "Pay once",
  payOnceP: "A one-time pack for a single job. No subscription.",
  compare: "Compare every plan",
  factPlans: (name, dollars) => `${name} $${dollars} a month or $1 once · `,
  faqLangQ: "Which languages does it support?",
  faqLangA: (v, l, t) => `Text to speech has ${v} voices in ${l} languages: English (US and UK), Spanish, French, Italian, Brazilian Portuguese, Hindi, Japanese and Mandarin Chinese. Transcription in your browser covers ${t} languages, and our servers transcribe more than 90 with a paid plan.`,
  faqUploadQ: "Is my text or audio uploaded?",
  faqUploadA: "Not in the free tools. They run on your own device, so your text and recordings are not uploaded. Server jobs send the file to us only for that job, and we do not keep it.",
};

const DE: HomeExtra = {
  freeH: "Kostenlos",
  products: "Produkte", useCases: "Anwendungen",
  heroH1: "Sprachaufnahmen, Hörbücher und Transkripte.", heroAccent: "Kostenlos, auf deinem Gerät.",
  shotAlt: "Abbildung der Text-zu-Sprache-Ansicht im Studio",
  shotText: "Willkommen zurück. Dein Hörbuch, vertont und bereit zum Export.",
  shotCaption: "Abbildung des Studios. Das echte öffnet kostenlos, ohne Konto.",
  chipDevice: "Läuft auf deinem Gerät",
  offerTitle: "Kostenlos starten. Du zahlst nur für unsere Server.",
  freeP: "Text zu Sprache, Transkription und Audio-Bereinigung laufen auf deinem Gerät. Keine Monatsgrenze, kein Konto, nichts wird hochgeladen.",
  starterP: (top) => `Stimmen und Transkription auf unseren Servern für gelegentliche Aufträge. Größere Pläne bis ${top}.`,
  perMonth: " im Monat", payOnceH: "Einmalig zahlen", payOnceP: "Ein einmaliges Paket für einen einzelnen Auftrag. Kein Abo.",
  compare: "Alle Pläne vergleichen",
  factPlans: (name, d) => `${name} ${d} $ im Monat oder einmalig 1 $ · `,
  faqLangQ: "Welche Sprachen werden unterstützt?",
  faqLangA: (v, l, t) => `Text zu Sprache bietet ${v} Stimmen in ${l} Sprachen: Englisch (US und UK), Spanisch, Französisch, Italienisch, brasilianisches Portugiesisch, Hindi, Japanisch und Mandarin. Die Transkription in deinem Browser deckt ${t} Sprachen ab, unsere Server transkribieren mit einem Bezahlplan mehr als 90.`,
  faqUploadQ: "Werden mein Text oder mein Audio hochgeladen?",
  faqUploadA: "Nicht in den kostenlosen Werkzeugen. Sie laufen auf deinem eigenen Gerät, deshalb werden Text und Aufnahmen nicht hochgeladen. Serveraufträge senden uns die Datei nur für diesen Auftrag, und wir behalten sie nicht.",
};

const ES: HomeExtra = {
  freeH: "Gratis",
  products: "Productos", useCases: "Casos de uso",
  heroH1: "Locuciones, audiolibros y transcripciones.", heroAccent: "Gratis, en tu dispositivo.",
  shotAlt: "Ilustración de la vista de texto a voz del Studio",
  shotText: "Bienvenido de nuevo. Tu audiolibro, narrado y listo para exportar.",
  shotCaption: "Ilustración del Studio. El real se abre gratis, sin cuenta.",
  chipDevice: "Funciona en tu dispositivo",
  offerTitle: "Empieza gratis. Paga solo por nuestros servidores.",
  freeP: "Texto a voz, transcripción y limpieza de audio que funcionan en tu dispositivo. Sin límite mensual, sin cuenta, nada se sube.",
  starterP: (top) => `Voces y transcripción en nuestros servidores para trabajos ocasionales. Planes mayores hasta ${top}.`,
  perMonth: " al mes", payOnceH: "Pago único", payOnceP: "Un paquete único para un solo trabajo. Sin suscripción.",
  compare: "Comparar todos los planes",
  factPlans: (name, d) => `${name} ${d} $ al mes o 1 $ una vez · `,
  faqLangQ: "¿Qué idiomas admite?",
  faqLangA: (v, l, t) => `El texto a voz tiene ${v} voces en ${l} idiomas: inglés (EE. UU. y Reino Unido), español, francés, italiano, portugués de Brasil, hindi, japonés y chino mandarín. La transcripción en tu navegador cubre ${t} idiomas, y nuestros servidores transcriben más de 90 con un plan de pago.`,
  faqUploadQ: "¿Se suben mi texto o mi audio?",
  faqUploadA: "No en las herramientas gratuitas. Funcionan en tu propio dispositivo, así que tu texto y tus grabaciones no se suben. Los trabajos en servidor nos envían el archivo solo para ese trabajo, y no lo conservamos.",
};

const FR: HomeExtra = {
  freeH: "Gratuit",
  products: "Produits", useCases: "Cas d’usage",
  heroH1: "Voix off, livres audio et transcriptions.", heroAccent: "Gratuit, sur votre appareil.",
  shotAlt: "Illustration de la vue synthèse vocale du Studio",
  shotText: "Bon retour. Votre livre audio, narré et prêt à exporter.",
  shotCaption: "Illustration du Studio. Le vrai s’ouvre gratuitement, sans compte.",
  chipDevice: "Fonctionne sur votre appareil",
  offerTitle: "Gratuit pour commencer. Vous ne payez que nos serveurs.",
  freeP: "Synthèse vocale, transcription et nettoyage audio qui fonctionnent sur votre appareil. Sans plafond mensuel, sans compte, rien n’est envoyé.",
  starterP: (top) => `Voix et transcription sur nos serveurs pour des travaux occasionnels. Formules plus grandes jusqu’à ${top}.`,
  perMonth: " par mois", payOnceH: "Paiement unique", payOnceP: "Un pack unique pour un seul travail. Sans abonnement.",
  compare: "Comparer toutes les formules",
  factPlans: (name, d) => `${name} ${d} $ par mois ou 1 $ une fois · `,
  faqLangQ: "Quelles langues sont prises en charge ?",
  faqLangA: (v, l, t) => `La synthèse vocale propose ${v} voix en ${l} langues : anglais (États-Unis et Royaume-Uni), espagnol, français, italien, portugais du Brésil, hindi, japonais et mandarin. La transcription dans votre navigateur couvre ${t} langues, et nos serveurs en transcrivent plus de 90 avec une formule payante.`,
  faqUploadQ: "Mon texte ou mon audio est-il envoyé ?",
  faqUploadA: "Pas dans les outils gratuits. Ils fonctionnent sur votre appareil, donc votre texte et vos enregistrements ne sont pas envoyés. Les travaux sur serveur nous envoient le fichier uniquement pour ce travail, et nous ne le conservons pas.",
};

const SV: HomeExtra = {
  freeH: "Gratis",
  products: "Produkter", useCases: "Användningsområden",
  heroH1: "Berättarröster, ljudböcker och transkriptioner.", heroAccent: "Gratis, på din egen enhet.",
  shotAlt: "Illustration av Studios vy för text till tal",
  shotText: "Välkommen tillbaka. Din ljudbok, inläst och redo att exportera.",
  shotCaption: "Illustration av Studio. Det riktiga öppnas gratis, utan konto.",
  chipDevice: "Körs på din enhet",
  offerTitle: "Gratis att börja med. Du betalar bara för våra servrar.",
  freeP: "Text till tal, transkription och ljudrengöring som körs på din enhet. Ingen månadsgräns, inget konto, inget laddas upp.",
  starterP: (top) => `Röster och transkription på våra servrar för enstaka jobb. Större planer upp till ${top}.`,
  perMonth: " i månaden", payOnceH: "Betala en gång", payOnceP: "Ett engångspaket för ett enskilt jobb. Ingen prenumeration.",
  compare: "Jämför alla planer",
  factPlans: (name, d) => `${name} ${d} USD i månaden eller 1 USD en gång · `,
  faqLangQ: "Vilka språk stöds?",
  faqLangA: (v, l, t) => `Text till tal har ${v} röster på ${l} språk: engelska (USA och Storbritannien), spanska, franska, italienska, brasiliansk portugisiska, hindi, japanska och mandarin. Transkription i din webbläsare täcker ${t} språk, och våra servrar transkriberar över 90 med en betalplan.`,
  faqUploadQ: "Laddas min text eller mitt ljud upp?",
  faqUploadA: "Inte i de gratis verktygen. De körs på din egen enhet, så din text och dina inspelningar laddas inte upp. Serverjobb skickar filen till oss bara för just det jobbet, och vi sparar den inte.",
};

const NL: HomeExtra = {
  freeH: "Gratis",
  products: "Producten", useCases: "Toepassingen",
  heroH1: "Voice-overs, luisterboeken en transcripties.", heroAccent: "Gratis, op je eigen apparaat.",
  shotAlt: "Illustratie van de tekst-naar-spraakweergave in Studio",
  shotText: "Welkom terug. Je luisterboek, ingesproken en klaar om te exporteren.",
  shotCaption: "Illustratie van Studio. De echte opent gratis, zonder account.",
  chipDevice: "Draait op je apparaat",
  offerTitle: "Gratis starten. Je betaalt alleen voor onze servers.",
  freeP: "Tekst-naar-spraak, transcriptie en audio opschonen draaien op je apparaat. Geen maandlimiet, geen account, er wordt niets geüpload.",
  starterP: (top) => `Stemmen en transcriptie op onze servers voor losse klussen. Grotere abonnementen tot ${top}.`,
  perMonth: " per maand", payOnceH: "Eenmalig betalen", payOnceP: "Een eenmalig pakket voor één klus. Geen abonnement.",
  compare: "Vergelijk alle abonnementen",
  factPlans: (name, d) => `${name} $${d} per maand of eenmalig $1 · `,
  faqLangQ: "Welke talen worden ondersteund?",
  faqLangA: (v, l, t) => `Tekst-naar-spraak heeft ${v} stemmen in ${l} talen: Engels (VS en VK), Spaans, Frans, Italiaans, Braziliaans Portugees, Hindi, Japans en Mandarijn. Transcriptie in je browser dekt ${t} talen, en onze servers transcriberen er meer dan 90 met een betaald abonnement.`,
  faqUploadQ: "Worden mijn tekst of audio geüpload?",
  faqUploadA: "Niet in de gratis tools. Ze draaien op je eigen apparaat, dus je tekst en opnamen worden niet geüpload. Serverklussen sturen ons het bestand alleen voor die klus, en we bewaren het niet.",
};

const LT: HomeExtra = {
  freeH: "Nemokamai",
  products: "Produktai", useCases: "Naudojimo atvejai",
  heroH1: "Įgarsinimai, audioknygos ir transkripcijos.", heroAccent: "Nemokamai, jūsų įrenginyje.",
  shotAlt: "Studijos teksto į kalbą rodinio iliustracija",
  shotText: "Sveiki sugrįžę. Jūsų audioknyga įgarsinta ir paruošta eksportuoti.",
  shotCaption: "Studijos iliustracija. Tikroji atsidaro nemokamai, be paskyros.",
  chipDevice: "Veikia jūsų įrenginyje",
  offerTitle: "Pradėkite nemokamai. Mokate tik už mūsų serverius.",
  freeP: "Tekstas į kalbą, transkripcija ir garso valymas veikia jūsų įrenginyje. Be mėnesio ribos, be paskyros, niekas nekeliama.",
  starterP: (top) => `Balsai ir transkripcija mūsų serveriuose retkarčiais atliekamiems darbams. Didesni planai iki ${top}.`,
  perMonth: " per mėnesį", payOnceH: "Mokėti vieną kartą", payOnceP: "Vienkartinis paketas vienam darbui. Be prenumeratos.",
  compare: "Palyginti visus planus",
  factPlans: (name, d) => `${name} ${d} USD per mėnesį arba 1 USD vieną kartą · `,
  faqLangQ: "Kokias kalbas palaiko?",
  faqLangA: (v, l, t) => `Teksto į kalbą paslauga turi ${v} balsų ${l} kalbomis: anglų (JAV ir JK), ispanų, prancūzų, italų, Brazilijos portugalų, hindi, japonų ir mandarinų. Transkripcija jūsų naršyklėje apima ${t} kalbų, o mūsų serveriai su mokamu planu transkribuoja daugiau nei 90.`,
  faqUploadQ: "Ar mano tekstas ar garsas keliamas į serverį?",
  faqUploadA: "Ne nemokamuose įrankiuose. Jie veikia jūsų įrenginyje, todėl tekstas ir įrašai nekeliami. Serverio darbai mums siunčia failą tik tam darbui, ir mes jo nesaugome.",
};

const TH: HomeExtra = {
  freeH: "ฟรี",
  products: "ผลิตภัณฑ์", useCases: "กรณีการใช้งาน",
  heroH1: "เสียงพากย์ หนังสือเสียง และบทถอดเสียง", heroAccent: "ฟรี ทำงานบนอุปกรณ์ของคุณ",
  shotAlt: "ภาพประกอบหน้าจอแปลงข้อความเป็นเสียงใน Studio",
  shotText: "ยินดีต้อนรับกลับ หนังสือเสียงของคุณอ่านเสร็จและพร้อมส่งออก",
  shotCaption: "ภาพประกอบของ Studio ตัวจริงเปิดใช้ฟรี ไม่ต้องมีบัญชี",
  chipDevice: "ทำงานบนอุปกรณ์ของคุณ",
  offerTitle: "เริ่มต้นฟรี จ่ายเฉพาะค่าเซิร์ฟเวอร์ของเรา",
  freeP: "แปลงข้อความเป็นเสียง ถอดเสียง และลดเสียงรบกวนที่ทำงานบนอุปกรณ์ของคุณ ไม่มีเพดานรายเดือน ไม่ต้องมีบัญชี ไม่มีการอัปโหลด",
  starterP: (top) => `เสียงและการถอดเสียงบนเซิร์ฟเวอร์ของเราสำหรับงานเป็นครั้งคราว แผนที่ใหญ่กว่าถึง ${top}`,
  perMonth: " ต่อเดือน", payOnceH: "จ่ายครั้งเดียว", payOnceP: "แพ็กครั้งเดียวสำหรับงานเดียว ไม่มีการสมัครสมาชิก",
  compare: "เปรียบเทียบทุกแผน",
  factPlans: (name, d) => `${name} ${d} ดอลลาร์ต่อเดือน หรือ 1 ดอลลาร์ครั้งเดียว · `,
  faqLangQ: "รองรับภาษาอะไรบ้าง",
  faqLangA: (v, l, t) => `การแปลงข้อความเป็นเสียงมี ${v} เสียงใน ${l} ภาษา ได้แก่ อังกฤษ (สหรัฐฯ และสหราชอาณาจักร) สเปน ฝรั่งเศส อิตาลี โปรตุเกสบราซิล ฮินดี ญี่ปุ่น และจีนกลาง การถอดเสียงในเบราว์เซอร์ของคุณครอบคลุม ${t} ภาษา และเซิร์ฟเวอร์ของเราถอดเสียงได้มากกว่า 90 ภาษาด้วยแผนแบบชำระเงิน`,
  faqUploadQ: "ข้อความหรือเสียงของฉันถูกอัปโหลดไหม",
  faqUploadA: "ไม่ใช่ในเครื่องมือฟรี เครื่องมือเหล่านี้ทำงานบนอุปกรณ์ของคุณเอง ข้อความและเสียงบันทึกจึงไม่ถูกอัปโหลด งานบนเซิร์ฟเวอร์จะส่งไฟล์ให้เราเฉพาะสำหรับงานนั้น และเราไม่เก็บไว้",
};

const PT: HomeExtra = {
  freeH: "Grátis",
  products: "Produtos", useCases: "Casos de uso",
  heroH1: "Locuções, audiolivros e transcrições.", heroAccent: "Grátis, no seu dispositivo.",
  shotAlt: "Ilustração da visualização de texto para fala do Studio",
  shotText: "Bem-vindo de volta. Seu audiolivro, narrado e pronto para exportar.",
  shotCaption: "Ilustração do Studio. O verdadeiro abre grátis, sem conta.",
  chipDevice: "Funciona no seu dispositivo",
  offerTitle: "Comece grátis. Pague só pelos nossos servidores.",
  freeP: "Texto para fala, transcrição e limpeza de áudio que funcionam no seu dispositivo. Sem limite mensal, sem conta, nada é enviado.",
  starterP: (top) => `Vozes e transcrição em nossos servidores para trabalhos ocasionais. Planos maiores até ${top}.`,
  perMonth: " por mês", payOnceH: "Pagamento único", payOnceP: "Um pacote único para um só trabalho. Sem assinatura.",
  compare: "Comparar todos os planos",
  factPlans: (name, d) => `${name} US$ ${d} por mês ou US$ 1 uma vez · `,
  faqLangQ: "Quais idiomas são aceitos?",
  faqLangA: (v, l, t) => `O texto para fala tem ${v} vozes em ${l} idiomas: inglês (EUA e Reino Unido), espanhol, francês, italiano, português do Brasil, hindi, japonês e mandarim. A transcrição no seu navegador cobre ${t} idiomas, e nossos servidores transcrevem mais de 90 com um plano pago.`,
  faqUploadQ: "Meu texto ou áudio é enviado?",
  faqUploadA: "Não nas ferramentas gratuitas. Elas funcionam no seu próprio dispositivo, então seu texto e suas gravações não são enviados. Os trabalhos em servidor nos enviam o arquivo apenas para aquele trabalho, e não o guardamos.",
};

const RU: HomeExtra = {
  freeH: "Бесплатно",
  products: "Продукты", useCases: "Сценарии",
  heroH1: "Озвучка, аудиокниги и расшифровки.", heroAccent: "Бесплатно, на вашем устройстве.",
  shotAlt: "Иллюстрация экрана преобразования текста в речь в Studio",
  shotText: "С возвращением. Ваша аудиокнига озвучена и готова к экспорту.",
  shotCaption: "Иллюстрация Studio. Настоящая открывается бесплатно, без аккаунта.",
  chipDevice: "Работает на вашем устройстве",
  offerTitle: "Начните бесплатно. Платите только за наши серверы.",
  freeP: "Преобразование текста в речь, расшифровка и очистка звука работают на вашем устройстве. Без месячного лимита, без аккаунта, ничего не загружается.",
  starterP: (top) => `Голоса и расшифровка на наших серверах для разовых задач. Тарифы побольше, вплоть до ${top}.`,
  perMonth: " в месяц", payOnceH: "Разовая оплата", payOnceP: "Разовый пакет для одной задачи. Без подписки.",
  compare: "Сравнить все тарифы",
  factPlans: (name, d) => `${name} ${d} $ в месяц или 1 $ один раз · `,
  faqLangQ: "Какие языки поддерживаются?",
  faqLangA: (v, l, t) => `В преобразовании текста в речь ${v} голосов на ${l} языках: английский (США и Великобритания), испанский, французский, итальянский, бразильский португальский, хинди, японский и китайский (мандаринский). Расшифровка в вашем браузере охватывает ${t} языков, а наши серверы с платным тарифом расшифровывают более 90.`,
  faqUploadQ: "Загружаются ли мой текст или аудио?",
  faqUploadA: "В бесплатных инструментах нет. Они работают на вашем устройстве, поэтому текст и записи не загружаются. Серверные задачи отправляют нам файл только для этой задачи, и мы его не храним.",
};

const ZH: HomeExtra = {
  freeH: "免费",
  products: "产品", useCases: "使用场景",
  heroH1: "配音、有声书和转写。", heroAccent: "免费，在你的设备上运行。",
  shotAlt: "Studio 文字转语音界面示意图",
  shotText: "欢迎回来。你的有声书已配音，可以导出。",
  shotCaption: "Studio 示意图。真正的 Studio 免费打开，无需账户。",
  chipDevice: "在你的设备上运行",
  offerTitle: "免费开始。只为我们的服务器付费。",
  freeP: "文字转语音、转写和音频降噪都在你的设备上运行。没有每月上限，无需账户，不上传任何内容。",
  starterP: (top) => `在我们的服务器上提供语音和转写，适合偶尔的任务。更大的套餐最高到 ${top}。`,
  perMonth: " / 月", payOnceH: "一次性付费", payOnceP: "用于单个任务的一次性套餐。无需订阅。",
  compare: "比较所有套餐",
  factPlans: (name, d) => `${name} 每月 ${d} 美元，或一次性 1 美元 · `,
  faqLangQ: "支持哪些语言？",
  faqLangA: (v, l, t) => `文字转语音提供 ${v} 种声音，覆盖 ${l} 种语言：英语（美国和英国）、西班牙语、法语、意大利语、巴西葡萄牙语、印地语、日语和普通话。浏览器中的转写涵盖 ${t} 种语言，付费套餐下我们的服务器可转写 90 多种语言。`,
  faqUploadQ: "我的文字或音频会被上传吗？",
  faqUploadA: "免费工具不会。它们在你自己的设备上运行，所以你的文字和录音不会被上传。服务器任务只为该任务把文件发给我们，我们不会保留。",
};

const UK: HomeExtra = {
  freeH: "Безкоштовно",
  products: "Продукти", useCases: "Сценарії використання",
  heroH1: "Озвучення, аудіокниги та розшифрування.", heroAccent: "Безкоштовно, на вашому пристрої.",
  shotAlt: "Ілюстрація екрана перетворення тексту на мовлення в Studio",
  shotText: "З поверненням. Вашу аудіокнигу озвучено, і вона готова до експорту.",
  shotCaption: "Ілюстрація Studio. Справжня відкривається безкоштовно, без облікового запису.",
  chipDevice: "Працює на вашому пристрої",
  offerTitle: "Починайте безкоштовно. Платіть лише за наші сервери.",
  freeP: "Перетворення тексту на мовлення, розшифрування та очищення звуку працюють на вашому пристрої. Без місячного ліміту, без облікового запису, нічого не завантажується.",
  starterP: (top) => `Голоси та розшифрування на наших серверах для разових завдань. Більші плани до ${top}.`,
  perMonth: " на місяць", payOnceH: "Разова оплата", payOnceP: "Разовий пакет для одного завдання. Без підписки.",
  compare: "Порівняти всі плани",
  factPlans: (name, d) => `${name} ${d} $ на місяць або 1 $ одноразово · `,
  faqLangQ: "Які мови підтримуються?",
  faqLangA: (v, l, t) => `Перетворення тексту на мовлення має ${v} голосів ${l} мовами: англійська (США та Велика Британія), іспанська, французька, італійська, бразильська португальська, гінді, японська та китайська (путунхуа). Розшифрування у вашому браузері охоплює ${t} мов, а наші сервери з платним планом розшифровують понад 90.`,
  faqUploadQ: "Чи завантажуються мій текст або аудіо?",
  faqUploadA: "У безкоштовних інструментах ні. Вони працюють на вашому пристрої, тому текст і записи не завантажуються. Серверні завдання надсилають нам файл лише для цього завдання, і ми його не зберігаємо.",
};

const HI: HomeExtra = {
  freeH: "मुफ़्त",
  products: "उत्पाद", useCases: "उपयोग के मामले",
  heroH1: "वॉइसओवर, ऑडियोबुक और ट्रांसक्रिप्ट।", heroAccent: "मुफ़्त, आपके अपने डिवाइस पर।",
  shotAlt: "Studio के टेक्स्ट-टू-स्पीच दृश्य का चित्र",
  shotText: "वापसी पर स्वागत है। आपकी ऑडियोबुक तैयार है और एक्सपोर्ट के लिए पूरी है।",
  shotCaption: "Studio का चित्र। असली Studio मुफ़्त खुलता है, बिना खाते के।",
  chipDevice: "आपके डिवाइस पर चलता है",
  offerTitle: "मुफ़्त में शुरू करें। केवल हमारे सर्वर के लिए भुगतान करें।",
  freeP: "टेक्स्ट-टू-स्पीच, ट्रांसक्रिप्शन और ऑडियो की सफ़ाई आपके डिवाइस पर चलती है। कोई मासिक सीमा नहीं, कोई खाता नहीं, कुछ अपलोड नहीं होता।",
  starterP: (top) => `कभी-कभार के कामों के लिए हमारे सर्वर पर आवाज़ें और ट्रांसक्रिप्शन। ${top} तक बड़े प्लान।`,
  perMonth: " प्रति माह", payOnceH: "एक बार भुगतान", payOnceP: "एक काम के लिए एक बार का पैक। कोई सदस्यता नहीं।",
  compare: "सभी प्लान की तुलना करें",
  factPlans: (name, d) => `${name} ${d} डॉलर प्रति माह या एक बार 1 डॉलर · `,
  faqLangQ: "यह कौन-सी भाषाओं का समर्थन करता है?",
  faqLangA: (v, l, t) => `टेक्स्ट-टू-स्पीच में ${l} भाषाओं में ${v} आवाज़ें हैं: अंग्रेज़ी (अमेरिका और ब्रिटेन), स्पेनिश, फ़्रेंच, इतालवी, ब्राज़ीली पुर्तगाली, हिन्दी, जापानी और मंदारिन चीनी। आपके ब्राउज़र में ट्रांसक्रिप्शन ${t} भाषाओं को कवर करता है, और भुगतान वाले प्लान के साथ हमारे सर्वर 90 से अधिक भाषाओं में ट्रांसक्राइब करते हैं।`,
  faqUploadQ: "क्या मेरा टेक्स्ट या ऑडियो अपलोड होता है?",
  faqUploadA: "मुफ़्त टूल में नहीं। वे आपके अपने डिवाइस पर चलते हैं, इसलिए आपका टेक्स्ट और रिकॉर्डिंग अपलोड नहीं होती। सर्वर वाले काम केवल उसी काम के लिए फ़ाइल हमें भेजते हैं, और हम उसे रखते नहीं।",
};

const ID: HomeExtra = {
  freeH: "Gratis",
  products: "Produk", useCases: "Kasus penggunaan",
  heroH1: "Sulih suara, buku audio, dan transkrip.", heroAccent: "Gratis, di perangkat Anda.",
  shotAlt: "Ilustrasi tampilan teks ke suara di Studio",
  shotText: "Selamat datang kembali. Buku audio Anda sudah dibacakan dan siap diekspor.",
  shotCaption: "Ilustrasi Studio. Yang asli terbuka gratis, tanpa akun.",
  chipDevice: "Berjalan di perangkat Anda",
  offerTitle: "Mulai gratis. Bayar hanya untuk server kami.",
  freeP: "Teks ke suara, transkripsi, dan pembersihan audio berjalan di perangkat Anda. Tanpa batas bulanan, tanpa akun, tidak ada yang diunggah.",
  starterP: (top) => `Suara dan transkripsi di server kami untuk pekerjaan sesekali. Paket lebih besar hingga ${top}.`,
  perMonth: " per bulan", payOnceH: "Bayar sekali", payOnceP: "Paket sekali bayar untuk satu pekerjaan. Tanpa langganan.",
  compare: "Bandingkan semua paket",
  factPlans: (name, d) => `${name} $${d} per bulan atau $1 sekali bayar · `,
  faqLangQ: "Bahasa apa saja yang didukung?",
  faqLangA: (v, l, t) => `Teks ke suara memiliki ${v} suara dalam ${l} bahasa: Inggris (AS dan Inggris Raya), Spanyol, Prancis, Italia, Portugis Brasil, Hindi, Jepang, dan Mandarin. Transkripsi di browser Anda mencakup ${t} bahasa, dan server kami mentranskripsi lebih dari 90 dengan paket berbayar.`,
  faqUploadQ: "Apakah teks atau audio saya diunggah?",
  faqUploadA: "Tidak di alat gratis. Alat itu berjalan di perangkat Anda sendiri, sehingga teks dan rekaman Anda tidak diunggah. Pekerjaan di server mengirim berkas kepada kami hanya untuk pekerjaan itu, dan kami tidak menyimpannya.",
};

/** The added homepage blocks in every language. A language missing here falls back to English in home-page.ts. */
export const HOME_EXTRA: Record<Lang, HomeExtra> = {
  en: EN, de: DE, es: ES, fr: FR, sv: SV, nl: NL, lt: LT, th: TH, pt: PT, ru: RU, zh: ZH, uk: UK, hi: HI, id: ID,
};
