/**
 * (◕ᴗ◕) Kaomoji in MemoChat: by mood, suggested while writing (a kaomoji begun, or a word that calls
 * for one), composed in the workshop, and shown in a sent bubble as a little glass capsule whose eyes
 * blink. They stay plain text: copied and shown as such everywhere else.
 */

export const MOODS: Record<string, string[]> = {
  "Câlins": ["(づ｡◕‿‿◕｡)づ", "(っ˘̩╭╮˘̩)っ", "⊂(◉‿◉)つ", "(つ≧▽≦)つ"],
  "Content": ["(◕‿◕)♡", "٩(◕‿◕)۶", "(ﾉ◕ヮ◕)ﾉ*:･ﾟ✧", "(✿◠‿◠)"],
  "Chat 🐾": ["(=^･ω･^=)", "ฅ^•ﻌ•^ฅ", "(^・ω・^ )", "ฅ(^◕ᴥ◕^)ฅ"],
  "Bisous": ["(˘³˘)♥", "( ˘ ³˘)♡", "(っ˘з(˘⌣˘ )", "(*˘︶˘*).｡*♡"],
  "Boude": ["(￣^￣)", "(・へ・)", "(╬ Ò﹏Ó)", "┐(￣ヘ￣)┌"],
  "Dodo": ["(∪｡∪)｡｡｡zzZ", "(－_－) zzZ", "(˘ω˘)", "(ᴗ˳ᴗ)ᶻᶻ"],
  "Fête": ["ヽ(•‿•)ノ", "\\(^o^)/", "(ﾉ´ヮ`)ﾉ*: ･ﾟ", "♪(┌・。・)┌"],
};

/** A word that calls for a kaomoji (the last one written), and which mood. */
const WORDS: Record<string, string> = {
  dodo: "Dodo", nuit: "Dodo", câlin: "Câlins", calin: "Câlins", câlins: "Câlins", bisou: "Bisous", bisous: "Bisous",
  chat: "Chat 🐾", boude: "Boude", fête: "Fête", content: "Content", contente: "Content",
};

/** The workshop: each box is touched to change it. */
export const SLOTS: { name: string; opts: string[] }[] = [
  { name: "bras", opts: ["(", "ʕ", "ฅ(", "⊂(", "٩(", "ヽ("] },
  { name: "yeux", opts: ["◕", "•", "^", "˘", "≧", "･"] },
  { name: "bouche", opts: ["ᴗ", "ᴥ", "ω", "‿", "▽", "ε"] },
  { name: "bras", opts: [")", "ʔ", ")ฅ", ")つ", ")۶", ")ノ"] },
  { name: "en +", opts: ["", "♡", "✧", "zzZ", "♪", "💢"] },
];
/** The other eye of each (≧ looks at ≦). */
const CLOSE: Record<string, string> = { "≧": "≦" };

/** The kaomoji the workshop's boxes make. */
export function build(sel: number[]): string {
  const [a, e, m, b, x] = sel.map((i, k) => SLOTS[k].opts[i]);
  return `${a}${e}${m}${CLOSE[e] ?? e}${b}${x}`;
}

/** What the little bubble offers for the text as it now ends, and what it replaces (null: nothing). */
export interface Suggestion {
  /** « dodo »: the word replaced by the kaomoji; null: a kaomoji begun (its first sign is replaced). */
  word: string | null;
  list: string[];
}

export function suggestFor(text: string): Suggestion | null {
  const word = text.match(/([\p{L}]+)$/u)?.[1]?.toLowerCase() ?? null;
  const mood = word ? WORDS[word] : undefined;
  if (mood) return { word, list: MOODS[mood] };
  if (/(^|\s)[(^=ʕฅ]$/.test(text)) return { word: null, list: [...MOODS["Content"].slice(0, 2), ...MOODS["Chat 🐾"].slice(0, 2), MOODS["Câlins"][0]] };
  return null;
}

/** The text with the suggestion taken: the word (or the begun sign) becomes the kaomoji, then a space. */
export function applySuggestion(text: string, s: Suggestion, kaomoji: string): string {
  const cut = s.word ? s.word.length : 1;
  return `${text.slice(0, text.length - cut)}${kaomoji} `;
}

// Favourites and the last ones used, on this phone.
const FAVS = "memocat.kaomoji.favs";
const RECENT = "memocat.kaomoji.recent";

function read(key: string): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 12) : [];
  } catch {
    return [];
  }
}

function write(key: string, list: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    /* private mode: for now only */
  }
}

export const readFavourites = () => read(FAVS);
export const readRecent = () => read(RECENT);

export function keepFavourite(k: string): void {
  write(FAVS, [k, ...read(FAVS).filter((x) => x !== k)].slice(0, 12));
}

export function rememberUsed(k: string): void {
  write(RECENT, [k, ...read(RECENT).filter((x) => x !== k)].slice(0, 8));
}

/** Every kaomoji a bubble recognises: the moods' ones, and any the workshop can make. */
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const known = Object.values(MOODS).flat().sort((a, b) => b.length - a.length).map(escapeRe);
const alt = (opts: string[]) => `(?:${opts.filter(Boolean).sort((a, b) => b.length - a.length).map(escapeRe).join("|")})`;
const workshop = `${alt(SLOTS[0].opts)}${alt(SLOTS[1].opts)}${alt(SLOTS[2].opts)}${alt([...SLOTS[1].opts, "≦"])}${alt(SLOTS[3].opts)}${alt(SLOTS[4].opts)}?`;
export const KAOMOJI = new RegExp(`${known.join("|")}|${workshop}`, "gu");

/** Its eyes, which blink in the capsule. */
export const EYES = new Set(["◕", "•", "^", "˘", "≧", "≦", "･", "◉", "◠", "Ò", "Ó", "´", "`", "・"]);
