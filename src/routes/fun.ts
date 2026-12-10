// Small "fun" endpoints. All randomness comes from crypto.getRandomValues; nothing is presented as fact.
import { entry, need, num, opt, type Entry } from "../family";
import { HttpError } from "../lib/env";

/** Unbiased random integer in [0, n). */
export function randInt(n: number): number {
  if (n <= 0) return 0;
  const limit = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf); while (buf[0] >= limit);
  return buf[0] % n;
}
const list = (raw: string) => raw.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);

const EIGHT_BALL = [
  "It is certain.", "It is decidedly so.", "Without a doubt.", "Yes, definitely.", "You may rely on it.", "As I see it, yes.", "Most likely.", "Outlook good.", "Yes.", "Signs point to yes.",
  "Reply hazy, try again.", "Ask again later.", "Better not tell you now.", "Cannot predict now.", "Concentrate and ask again.",
  "Don't count on it.", "My reply is no.", "My sources say no.", "Outlook not so good.", "Very doubtful.",
];
const F = ["fun", "random"];
/** Short fortune-cookie sayings. For fun only; the answer is random, not a prediction. */
const FORTUNES = [
  "A pleasant surprise is waiting for you.", "Good news will come to you by mail.", "You will find luck in unexpected places.",
  "Your hard work is about to pay off.", "A new friendship will bring you joy.", "Now is the time to try something new.",
  "Your patience will be rewarded.", "An opportunity you did not expect is near.", "You will make the right decision.",
  "Someone is thinking of you fondly.", "Your creativity leads to something good.", "A journey brings you fresh ideas.",
  "Help someone today and they will help you tomorrow.", "Your cheerful nature attracts good fortune.", "Take the chance; the timing is right.",
  "The answer you seek comes when you stop looking.", "Small steps today lead somewhere worthwhile.", "You will soon hear a welcome word.",
  "Trust your instinct in the days ahead.", "Better days are just around the corner.",
];

// ---------- 8 Dec 2026: the "agent treats" doors (Bazaar walk 7 Dec: 523 fun rows / 270,830 calls l30d, led by
// fortune-cookie + lucky-numbers and excuse/compliment at $0.001 on the agent-treats host, jokes live at $0.01) -
// but every door here is a LOCAL_PATHS tool, and those keep the $0.002 public floor (tests/key-prices.test.cjs:
// a prepaid key call costs $0.001 and CDP charges $0.001 a settlement above 1,000 a month, so $0.001 nets nothing).
// All content below is static, family-friendly and clearly labelled as fun, never fact. ----------
const luckyNumbers = () => Array.from({ length: 6 }, () => 1 + randInt(99));

const JOKES: { category: string; joke: string }[] = [
  { category: "dad", joke: "Why don't scientists trust atoms? Because they make up everything." },
  { category: "dad", joke: "I used to be a banker, but I lost interest." },
  { category: "dad", joke: "Why did the scarecrow win an award? He was outstanding in his field." },
  { category: "dad", joke: "I'm reading a book about anti-gravity. It's impossible to put down." },
  { category: "dad", joke: "What do you call a fake noodle? An impasta." },
  { category: "pun", joke: "Time flies like an arrow; fruit flies like a banana." },
  { category: "pun", joke: "I used to be a baker, but I couldn't make enough dough." },
  { category: "pun", joke: "The rotation of the Earth really makes my day." },
  { category: "pun", joke: "I would tell you a construction joke, but I'm still working on it." },
  { category: "tech", joke: "Why do programmers prefer dark mode? Because light attracts bugs." },
  { category: "tech", joke: "There are 10 kinds of people: those who understand binary and those who don't." },
  { category: "tech", joke: "A SQL query walks into a bar, sees two tables and asks: can I join you?" },
  { category: "tech", joke: "Why did the developer go broke? He used up all his cache." },
  { category: "animal", joke: "What do you call a bear with no teeth? A gummy bear." },
  { category: "animal", joke: "Why do cows have hooves instead of feet? Because they lactose." },
  { category: "animal", joke: "What do you call a sleeping dinosaur? A dino-snore." },
  { category: "animal", joke: "Why did the chicken join a band? Because it had the drumsticks." },
];
const JOKE_CATEGORIES = ["dad", "pun", "tech", "animal"];

const EXCUSES = [
  "My pet goldfish needed emotional support.",
  "I got stuck in a very slow elevator of time.",
  "A squirrel challenged me to a staring contest and I lost count.",
  "My Wi-Fi was buffering in real life.",
  "I was helping an elderly pigeon cross the road.",
  "My keyboard's spacebar got stuck on 'nap'.",
  "I misread ASAP as 'whenever'.",
  "A goose looked at me and I froze out of respect.",
  "I was busy not being late, and it took longer than expected.",
  "My alarm clock and I are in couples therapy.",
  "I took the scenic route through the parking lot.",
  "A cloud looked like my ex and I had to process it.",
  "I was waiting for my coffee to finish loading.",
  "My invisible dog ate my homework, then my keys.",
];

const COMPLIMENTS = [
  "You make complicated things look simple.",
  "Your curiosity is a superpower.",
  "You have great taste in questions.",
  "Working with you is a genuine pleasure.",
  "You turn 'I'll try' into 'done'.",
  "Your attention to detail is honestly impressive.",
  "You explain things so clearly it feels like cheating.",
  "You bring calm to chaotic rooms.",
  "You listen like you mean it.",
  "You debug problems other people just complain about.",
  "Your enthusiasm is contagious in the best way.",
  "You ask the questions everyone else was thinking.",
  "You make hard work look effortless.",
  "Your kindness shows up in small, important ways.",
  "You are the reason 'it works on my machine' becomes 'it works, period'.",
];

const RIDDLES = [
  { q: "I speak without a mouth and hear without ears. What am I?", a: "An echo." },
  { q: "What has keys but can't open a lock?", a: "A piano." },
  { q: "What gets wetter the more it dries?", a: "A towel." },
  { q: "I have cities but no houses, forests but no trees, water but no fish. What am I?", a: "A map." },
  { q: "What can travel around the world while staying in a corner?", a: "A stamp." },
  { q: "What has a neck but no head?", a: "A bottle." },
  { q: "The more you take, the more you leave behind. What are they?", a: "Footsteps." },
  { q: "What has hands but can't clap?", a: "A clock." },
  { q: "What runs but never walks, has a mouth but never talks?", a: "A river." },
  { q: "What has one eye but can't see?", a: "A needle." },
  { q: "I'm light as a feather, but the strongest person can't hold me for long. What am I?", a: "Breath." },
  { q: "What belongs to you, but others use it more?", a: "Your name." },
];

const TRIVIA = [
  { q: "What is the only planet that spins on its side?", a: "Uranus." },
  { q: "How many bones does an adult human have?", a: "206." },
  { q: "What is the smallest country in the world?", a: "Vatican City." },
  { q: "Which element has the chemical symbol Au?", a: "Gold." },
  { q: "What is the fastest land animal?", a: "The cheetah." },
  { q: "How many hearts does an octopus have?", a: "Three." },
  { q: "What is the hardest natural substance?", a: "Diamond." },
  { q: "What do we call a group of flamingos?", a: "A flamboyance." },
  { q: "Is a day on Venus longer or shorter than a year on Venus?", a: "Longer: a Venus day outlasts a Venus year." },
  { q: "What is the main gas in Earth's atmosphere?", a: "Nitrogen, about 78%." },
  { q: "Which country is credited with inventing tea?", a: "China." },
  { q: "What is a group of crows called?", a: "A murder." },
];

const FACTS = {
  general: [
    "Honey never spoils; edible honey has been found in ancient Egyptian tombs.",
    "Bananas are berries, but strawberries are not.",
    "Octopuses have three hearts and blue blood.",
    "The Eiffel Tower can grow a few centimetres taller in summer heat.",
    "Wombat poop is cube-shaped.",
    "Sharks existed on Earth before trees.",
    "A group of flamingos is called a flamboyance.",
    "The shortest war in recorded history lasted 38 to 45 minutes.",
    "Cows have best friends and get stressed when separated from them.",
    "The word 'nerd' first appeared in Dr. Seuss's 1950 book 'If I Ran the Zoo'.",
  ],
  cat: [
    "Cats cannot taste sweetness.",
    "A cat's purr vibrates at a frequency that may help healing.",
    "Cats spend about 70% of their lives asleep.",
    "A group of cats is called a clowder.",
    "House cats share about 95.6% of their DNA with tigers.",
    "Cats can make over 100 vocal sounds; dogs make about 10.",
  ],
  dog: [
    "A dog's nose print is unique, like a human fingerprint.",
    "Dogs can learn to understand over 1,000 words.",
    "Basenji dogs don't bark; they yodel.",
    "A dog's sense of smell can be up to 100,000 times stronger than a human's.",
    "Greyhounds can reach speeds of up to 45 mph.",
    "Puppies are born deaf and blind.",
  ],
};
const FACT_TOPICS = ["general", "cat", "dog"] as const;

const SIGNS = ["aries", "taurus", "gemini", "cancer", "leo", "virgo", "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces"] as const;
const HOROSCOPE_READINGS = [
  "A small decision today opens a surprisingly wide door.",
  "Someone will say exactly the thing you needed to hear.",
  "Your patience is about to pay off in an unexpected way.",
  "A detour turns out to be the fastest route after all.",
  "Good news arrives by a channel you weren't watching.",
  "Trust the first idea you dismiss today.",
  "A conversation you avoid becomes easy by Friday.",
  "You will finish something you've been circling for weeks.",
  "Someone is thinking of you more fondly than you know.",
  "A tiny habit started today compounds nicely.",
  "The right answer is simpler than the one you're drafting.",
  "Luck favours you where you show up prepared.",
  "An old question finally gets a useful answer.",
  "You will laugh at something you took seriously yesterday.",
  "Keep the receipt; today's small win matters later.",
  "A plan changes, and the change is for the better.",
  "You are closer to done than the to-do list admits.",
  "Say yes to the thing that scares you a little.",
];

const ROASTS = [
  "You're like a software update: everyone asks when, and nobody is excited.",
  "You have the confidence of someone who has never read the manual.",
  "You're not lazy, you're just highly selective about effort.",
  "You bring people together, mostly by giving them something to complain about.",
  "You're proof that Wi-Fi works from really far away.",
  "You're like a cloud: impressive from a distance, a bit much up close.",
  "You have a face for radio and a voice for silent text.",
  "You're the human version of a 'reply all'.",
  "You're not weird, you're just limited edition.",
  "You have the memory of a goldfish and the confidence of a lion.",
  "You're like airplane food: nobody's thrilled, but here we are.",
  "You're the reason the 'skip intro' button exists.",
];

export const FUN: Entry[] = [
  entry("/coin", "Flip a coin", "Flip one or more fair coins using a cryptographic random source. Returns each result and the totals. Use for fair decisions and games.",
    ["coin", ...F], { count: { type: "integer", description: "How many coins (1-100, default 1)", example: 1 } }, { flips: ["heads"], heads: 1, tails: 0 },
    (_e, q) => { const flips = Array.from({ length: num(q, "count", { min: 1, max: 100, fallback: 1, integer: true }) }, () => (randInt(2) ? "heads" : "tails")); return { flips, heads: flips.filter((f) => f === "heads").length, tails: flips.filter((f) => f === "tails").length }; }, "$0.002"),
  entry("/dice", "Roll dice", "Roll dice in standard notation such as 2d6+3 or 1d20, up to 100 dice of up to 1000 sides, with a cryptographic random source. Returns every roll, the modifier and the total. Use for tabletop games and simulations.",
    ["dice", "games", ...F], { roll: { type: "string", description: "Dice notation, e.g. 2d6+3 (default 1d6)", example: "2d6+3" } }, { roll: "2d6+3", rolls: [4, 6], modifier: 3, total: 13 },
    (_e, q) => { const r = (opt(q, "roll", 20) ?? "1d6").replace(/\s/g, "").toLowerCase(); const m = /^(\d{0,3})d(\d{1,4})([+-]\d{1,5})?$/.exec(r); if (!m) throw new HttpError(400, "roll must look like 1d20 or 2d6+3"); const n = Number(m[1] || 1), sides = Number(m[2]), mod = Number(m[3] ?? 0); if (n < 1 || n > 100 || sides < 2 || sides > 1000) throw new HttpError(400, "1-100 dice with 2-1000 sides"); const rolls = Array.from({ length: n }, () => randInt(sides) + 1); return { roll: r, rolls, modifier: mod, total: rolls.reduce((a, b) => a + b, 0) + mod }; }, "$0.002"),
  entry("/random/number", "Random number", "One or more random whole numbers in a range (inclusive), optionally all different, from a cryptographic random source. Use for draws, sampling and games.",
    ["number", ...F], { min: { type: "integer", description: "Lowest value (default 1)", example: 1 }, max: { type: "integer", description: "Highest value (default 100)", example: 100 }, count: { type: "integer", description: "How many (1-1000, default 1)", example: 3 }, unique: { type: "string", description: "true for no repeats", example: "true" } }, { numbers: [42, 7, 93] },
    (_e, q) => { const min = num(q, "min", { min: -1e12, max: 1e12, fallback: 1, integer: true }), max = num(q, "max", { min: -1e12, max: 1e12, fallback: 100, integer: true }); if (max < min) throw new HttpError(400, "max must be at least min"); const count = num(q, "count", { min: 1, max: 1000, fallback: 1, integer: true }); const span = max - min + 1; if (span > 2 ** 32) throw new HttpError(400, "range is too wide (at most 4,294,967,296 values)"); const unique = q("unique") === "true"; if (unique && count > span) throw new HttpError(400, "not enough distinct values in the range"); const out: number[] = []; const seen = new Set<number>(); while (out.length < count) { const v = min + randInt(span); if (unique && seen.has(v)) continue; seen.add(v); out.push(v); } return { numbers: out }; }, "$0.002"),
  entry("/random/pick", "Pick at random from a list", "Pick one or more items at random (without repeats) from a comma- or line-separated list. Use for raffles, choosing who goes first, or breaking ties fairly.",
    ["pick", "raffle", ...F], { items: { type: "string", description: "Comma-separated items", required: true, example: "Ada,Alan,Grace,Linus" }, count: { type: "integer", description: "How many to pick (default 1)", example: 1 } }, { picked: ["Grace"], from: 4 },
    (_e, q) => { const items = list(need(q, "items", 20_000)); const n = num(q, "count", { min: 1, max: items.length || 1, fallback: 1, integer: true }); const pool = [...items]; const picked: string[] = []; while (picked.length < n && pool.length) picked.push(pool.splice(randInt(pool.length), 1)[0]); return { picked, from: items.length }; }, "$0.002"),
  entry("/random/shuffle", "Shuffle a list", "Shuffle a comma- or line-separated list into a random order (Fisher-Yates with a cryptographic random source). Use for draw orders, seating and playlists.",
    ["shuffle", ...F], { items: { type: "string", description: "Comma-separated items", required: true, example: "1,2,3,4,5" } }, { shuffled: ["3", "5", "1", "4", "2"] },
    (_e, q) => { const a = list(need(q, "items", 20_000)); for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return { shuffled: a }; }, "$0.002"),
  entry("/random/teams", "Split people into teams", "Split a list of names into a given number of random, evenly sized teams. Use for games, workshops and classrooms.",
    ["teams", ...F], { items: { type: "string", description: "Comma-separated names", required: true, example: "Ada,Alan,Grace,Linus,Margaret,Tim" }, teams: { type: "integer", description: "Number of teams (default 2)", example: 2 } }, { teams: [["Grace", "Tim", "Ada"], ["Linus", "Alan", "Margaret"]] },
    // 8 Dec 2026 (owner: "we can reprice stuff no problem"): zero-cost fun tools join the $0.002 acquisition tier.
    (_e, q) => { const a = list(need(q, "items", 20_000)); const t = num(q, "teams", { min: 2, max: Math.max(2, a.length), fallback: 2, integer: true }); for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } const out: string[][] = Array.from({ length: t }, () => []); a.forEach((x, i) => out[i % t].push(x)); return { teams: out }; }, "$0.002"),
  entry("/magic-8-ball", "Fortune teller, magic 8-ball: ask a yes-or-no question", "Fortune teller: ask a yes-or-no question and get one of the 20 classic Magic 8-Ball answers, chosen at random (Signs point to yes, Very doubtful, and so on). A light fortune-telling novelty for games and chat bots, not a prediction. Use when you want a playful fortune or an 8-ball answer.",
    ["8ball", "games", "fortune-teller", ...F], { question: { type: "string", description: "Your question (optional, not stored)", example: "Will it ship today?" } }, { question: "Will it ship today?", answer: "Signs point to yes.", kind: "positive" },
    (_e, q) => { const i = randInt(EIGHT_BALL.length); return { question: opt(q, "question", 500) ?? null, answer: EIGHT_BALL[i], kind: i < 10 ? "positive" : i < 15 ? "non-committal" : "negative" }; }, "$0.002"),
  // 19 Nov 2026: "Random fortune" is a large steady paid job on a router that pins one seller. A fresh,
  // task-named URL with the phrase in its name and first sentence is the established way to enter that search.
  // 8 Dec 2026 (owner: "we can reprice stuff no problem"): $0.01 -> $0.002, the acquisition tier - the live fortune
  // listings sell at $0.001 (Bazaar walk 7 Dec 2026: agentcash-fortune 29 calls / 7 payers, called that day), but
  // $0.001 is under our floor for a LOCAL_PATHS tool: key-prices.test.cjs requires >= $0.002 (a key call costs
  // $0.001, and CDP's $0.001-per-settlement fee above 1,000 a month would make a $0.001 sale net nothing).
  entry("/fortune", "Random fortune: a short fortune chosen at random",
    "Random fortune: get one short fortune-cookie saying chosen at random with a cryptographic source, with no input needed. For fun only; a fortune is not a prediction. Use for games, chat bots and a light daily message.",
    ["fortune", "random-fortune", "fortune-cookie", ...F], {}, { fortune: "A pleasant surprise is waiting for you." },
    () => ({ fortune: FORTUNES[randInt(FORTUNES.length)] }), "$0.002"),
  entry("/random/password", "Password generator", "Generate strong random passwords or passphrase-style strings: choose length and character sets, from a cryptographic random source. Generated on demand; nothing is stored or logged. Use when creating accounts or secrets.",
    ["password", "security", ...F], { length: { type: "integer", description: "8-128 characters (default 20)", example: 20 }, symbols: { type: "string", description: "false to leave out symbols", example: "true" }, count: { type: "integer", description: "How many (1-20, default 1)", example: 1 } }, { passwords: ["q7#Lx9v!Tz2@pW4m$Rk8"], entropyBits: 130 },
    (_e, q) => { const len = num(q, "length", { min: 8, max: 128, fallback: 20, integer: true }); const sets = ["abcdefghijkmnopqrstuvwxyz", "ABCDEFGHJKLMNPQRSTUVWXYZ", "23456789", ...(q("symbols") === "false" ? [] : ["!@#$%^&*-_=+?"])]; const all = sets.join(""); const make = () => { const chars = sets.map((s) => s[randInt(s.length)]); while (chars.length < len) chars.push(all[randInt(all.length)]); for (let i = chars.length - 1; i > 0; i--) { const j = randInt(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; } return chars.join(""); }; return { passwords: Array.from({ length: num(q, "count", { min: 1, max: 20, fallback: 1, integer: true }) }, make), entropyBits: Math.floor(len * Math.log2(all.length)) }; }, "$0.002"),
  entry("/random/color", "Random colour", "One or more random colours in hex, RGB and HSL, optionally limited to pastel or dark tones. Use for placeholders, avatars and design ideas.",
    ["color", "design", ...F], { count: { type: "integer", description: "How many (1-50, default 1)", example: 3 }, tone: { type: "string", description: "any (default), pastel or dark", example: "pastel" } }, { colors: [{ hex: "#a7c7e7", rgb: "rgb(167, 199, 231)", hsl: "hsl(210, 60%, 78%)" }] },
    // 8 Dec 2026 (owner: "we can reprice stuff no problem"): zero-cost fun tool at the $0.002 acquisition tier.
    (_e, q) => { const tone = (opt(q, "tone", 10) ?? "any").toLowerCase(); const make = () => { const h = randInt(360); const s = tone === "pastel" ? 45 + randInt(30) : 40 + randInt(60); const l = tone === "pastel" ? 75 + randInt(12) : tone === "dark" ? 15 + randInt(20) : 25 + randInt(55); const k = (n: number) => (n + h / 30) % 12; const a = (s / 100) * Math.min(l / 100, 1 - l / 100); const f = (n: number) => Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))); const rgb = [f(0), f(8), f(4)]; return { hex: `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`, rgb: `rgb(${rgb.join(", ")})`, hsl: `hsl(${h}, ${s}%, ${l}%)` }; }; return { colors: Array.from({ length: num(q, "count", { min: 1, max: 50, fallback: 1, integer: true }) }, make) }; }, "$0.002"),
  entry("/yes-no", "Yes or no", "A fair random yes or no, with a cryptographic random source. For quick decisions when the options are equally good. Use to break ties.",
    ["decision", ...F], {}, { answer: "yes" },
    () => ({ answer: randInt(2) ? "yes" : "no" }), "$0.002"),

  // ---------- 8 Dec 2026 "agent treats" doors, one task-named listing per search intent ----------
  entry("/fortune-cookie", "Fortune cookie: fortune and lucky numbers",
    "Fortune cookie: open a virtual fortune cookie and get one short fortune saying plus six lucky numbers, chosen at random with a cryptographic source, no input needed. For fun only; a fortune is not a prediction. Use when an agent or user wants a moment of delight, a playful daily message or a fun API demo.",
    ["fortune-cookie", "lucky-numbers", "fortune", ...F], {}, { fortune: "A pleasant surprise is waiting for you.", luckyNumbers: [7, 13, 21, 34, 42, 88] },
    () => ({ fortune: FORTUNES[randInt(FORTUNES.length)], luckyNumbers: luckyNumbers() }), "$0.002"),
  entry("/joke", "Joke: a random joke, optional category",
    "Joke: get one random clean, family-friendly joke, optionally from a category (category=dad, pun, tech or animal; omit for a random one), chosen with a cryptographic source. Use when an agent or user wants a laugh, a friendly message or a demo payload.",
    ["joke", "dad-joke", "random-joke", ...F], { category: { type: "string", description: "dad, pun, tech, animal or omit for random", example: "dad" } },
    { category: "dad", joke: "Why don't scientists trust atoms? Because they make up everything." },
    (_e, q) => { const raw = opt(q, "category", 20)?.toLowerCase(); if (raw !== undefined && !JOKE_CATEGORIES.includes(raw)) throw new HttpError(400, "category must be one of: dad, pun, tech, animal"); const pool = raw ? JOKES.filter((j) => j.category === raw) : JOKES; const j = pool[randInt(pool.length)]; return { category: j.category, joke: j.joke }; }, "$0.002"),
  entry("/excuse", "Excuse: a funny excuse for being late",
    "Excuse generator: get one funny, clearly fictional excuse for being late or missing something, chosen at random with a cryptographic source, no input needed. For jokes and games only, not a real explanation. Use when an agent or user wants a playful 'sorry I'm late' line.",
    ["excuse", "excuse-generator", "late-excuse", ...F], {}, { excuse: "My pet goldfish needed emotional support." },
    () => ({ excuse: EXCUSES[randInt(EXCUSES.length)] }), "$0.002"),
  entry("/compliment", "Compliment: a kind random compliment",
    "Compliment generator: get one kind random compliment, optionally addressed to a name you give, chosen with a cryptographic source. Use when an agent or user wants a friendly note, a thank-you message or a moment of delight.",
    ["compliment", "compliment-generator", "nice-words", ...F], { name: { type: "string", description: "Optional name to address", example: "Ada" } },
    { name: "Ada", compliment: "You make complicated things look simple." },
    (_e, q) => { const name = opt(q, "name", 100); const c = COMPLIMENTS[randInt(COMPLIMENTS.length)]; return { name: name ?? null, compliment: name ? `${name}, ${c.charAt(0).toLowerCase()}${c.slice(1)}` : c }; }, "$0.002"),
  entry("/riddle", "Riddle: a random riddle with its answer",
    "Riddle: get one random riddle and its answer in the same call, chosen with a cryptographic source, no input needed. Use for games, quizzes, chat bots and a playful break.",
    ["riddle", "riddle-of-the-day", "quiz", ...F], {}, { question: "What has keys but can't open a lock?", answer: "A piano." },
    () => { const r = RIDDLES[randInt(RIDDLES.length)]; return { question: r.q, answer: r.a }; }, "$0.002"),
  entry("/trivia", "Trivia: a question with its answer",
    "Trivia: get one random trivia question and its answer in the same call, chosen with a cryptographic source, no input needed. Use for quizzes, icebreakers and chat bots.",
    ["trivia", "trivia-question", "daily-trivia", ...F], {}, { question: "How many hearts does an octopus have?", answer: "Three." },
    () => { const t = TRIVIA[randInt(TRIVIA.length)]; return { question: t.q, answer: t.a }; }, "$0.002"),
  entry("/fact", "Fun fact: a random useless or animal fact",
    "Fun fact: get one random fun fact, optionally about cats or dogs (topic=general, cat or dog; omit for any), chosen with a cryptographic source. Use when an agent or user wants a quick interesting or silly fact for a message.",
    ["fun-fact", "useless-fact", "cat-fact", ...F], { topic: { type: "string", description: "general, cat or dog; omit for any", example: "cat" } },
    { topic: "cat", fact: "Cats cannot taste sweetness." },
    (_e, q) => { const raw = opt(q, "topic", 20)?.toLowerCase(); if (raw !== undefined && !FACT_TOPICS.includes(raw as (typeof FACT_TOPICS)[number])) throw new HttpError(400, "topic must be one of: general, cat, dog"); const topic = (raw ?? FACT_TOPICS[randInt(FACT_TOPICS.length)]) as keyof typeof FACTS; const pool = FACTS[topic]; return { topic, fact: pool[randInt(pool.length)] }; }, "$0.002"),
  entry("/horoscope", "Horoscope: a playful reading for a sign",
    "Horoscope: get a playful daily-style reading for a zodiac sign (sign=aries, taurus … pisces; omit for a random sign), plus a lucky number and colour, chosen with a cryptographic source. Entertainment only; a horoscope is not a prediction or advice. Use when an agent or user wants a fun daily message.",
    ["horoscope", "daily-horoscope", "zodiac-reading", ...F], { sign: { type: "string", description: "Zodiac sign; omit for a random one", example: "leo" } },
    { sign: "leo", reading: "A small decision today opens a surprisingly wide door.", luckyNumber: 7, luckyColor: "#a7c7e7" },
    (_e, q) => { const raw = opt(q, "sign", 20)?.toLowerCase(); if (raw !== undefined && !(SIGNS as readonly string[]).includes(raw)) throw new HttpError(400, `sign must be one of: ${SIGNS.join(", ")}`); const sign = raw ?? SIGNS[randInt(SIGNS.length)]; const h = randInt(360); return { sign, reading: HOROSCOPE_READINGS[randInt(HOROSCOPE_READINGS.length)], luckyNumber: 1 + randInt(99), luckyColor: `#${[0, 8, 4].map((n) => Math.round(255 * (0.25 + 0.55 * ((n + h / 30) % 12) / 12)).toString(16).padStart(2, "0")).join("")}` }; }, "$0.003"),
  entry("/roast", "Roast: a playful tease, never mean",
    "Roast: get one playful, good-natured tease (light banter only, never mean or personal), optionally addressed to a name, chosen with a cryptographic source. Use for friendly games and chat bots where banter is welcome.",
    ["roast", "funny-roast", "banter", ...F], { name: { type: "string", description: "Optional name to address", example: "Ada" } },
    { name: null, roast: "You're like a software update: everyone asks when, and nobody is excited." },
    (_e, q) => { const name = opt(q, "name", 100); const r = ROASTS[randInt(ROASTS.length)]; return { name: name ?? null, roast: name ? `${name}, ${r.charAt(0).toLowerCase()}${r.slice(1)}` : r }; }, "$0.002"),
  entry("/countdown", "Countdown: time left until a date",
    "Countdown: get the exact time left until a date (to=2026-12-25 or any ISO date or datetime; omit for the next Christmas Day UTC), as days, hours, minutes, seconds and total seconds, computed at answer time. Use for 'days until' questions, holiday countdowns and event timers.",
    ["countdown", "days-until", "christmas-countdown", ...F], { to: { type: "string", description: "Target date, e.g. 2026-12-25 or 2027-01-01T00:00:00Z; default next Christmas UTC", example: "2026-12-25" } },
    { to: "2026-12-25T00:00:00.000Z", days: 17, hours: 4, minutes: 32, seconds: 11, totalSeconds: 1499531 },
    (_e, q) => { const raw = opt(q, "to", 100); let target: number; if (raw === undefined) { const now = new Date(); const y = now.getUTCFullYear(); let xmas = Date.UTC(now.getUTCMonth() > 11 || (now.getUTCMonth() === 11 && now.getUTCDate() >= 25) ? y + 1 : y, 11, 25); target = xmas; } else { target = Date.parse(raw); if (!Number.isFinite(target)) throw new HttpError(400, "to must be a date like 2026-12-25 or 2027-01-01T00:00:00Z"); } const now = Date.now(); if (target <= now) throw new HttpError(400, "that date is in the past"); const totalSeconds = Math.floor((target - now) / 1000); const days = Math.floor(totalSeconds / 86400); const hours = Math.floor((totalSeconds % 86400) / 3600); const minutes = Math.floor((totalSeconds % 3600) / 60); const seconds = totalSeconds % 60; return { to: new Date(target).toISOString(), days, hours, minutes, seconds, totalSeconds }; }, "$0.002"),
  entry("/pack/fun-toolbox", "Fun toolbox: fortune, joke, riddle, fact and 8-ball in one call",
    "Fun toolbox: one call returns a mixed set of fun outputs — a fortune cookie with lucky numbers, a joke, a riddle with its answer, a fun fact, a magic 8-ball answer and a yes-or-no — all chosen with a cryptographic source, cheaper than calling the fun tools one by one. For fun only; none of it is a prediction. Use when an agent wants a pack of playful outputs in a single paid call.",
    ["fun-tools", "fun-toolbox", "agent-treats", ...F], {},
    { fortune: "A pleasant surprise is waiting for you.", luckyNumbers: [7, 13, 21, 34, 42, 88], joke: "Why do programmers prefer dark mode? Because light attracts bugs.", riddle: { question: "What has keys but can't open a lock?", answer: "A piano." }, fact: "Octopuses have three hearts and blue blood.", eightBall: "Signs point to yes.", yesNo: "yes" },
    () => { const r = RIDDLES[randInt(RIDDLES.length)]; const pool = FACTS.general; return { fortune: FORTUNES[randInt(FORTUNES.length)], luckyNumbers: luckyNumbers(), joke: JOKES[randInt(JOKES.length)].joke, riddle: { question: r.q, answer: r.a }, fact: pool[randInt(pool.length)], eightBall: EIGHT_BALL[randInt(EIGHT_BALL.length)], yesNo: randInt(2) ? "yes" : "no" }; }, "$0.005"),
];
