/**
 * (◕ᴗ◕) Kaomoji in MemoChat: 27 moods, each its colour (a hue) and its way of living, suggested while
 * writing (a kaomoji begun, or a word that calls for one), composed in the workshop and shared by both
 * (« ★ Les nôtres », kaomojiOurs.ts), and shown in a sent bubble as a little glass capsule of its
 * colour, alive. They stay plain text: copied and shown as such everywhere else.
 */

import { onMemoryTrim } from "../../lib/memory";
import { fromOld, guessLife, refineLife } from "./kaomojiAnatomy";
import { catalogueOf, catalogueReady, catalogueSpans } from "./kaomojiCatalogue";

/** How a whole kaomoji lives (messages.css: .kao-*). */
export type Body = string;

export interface Mood {
  id: string;
  name: string;
  icon: string;
  /** Its colour, a hue (0-359). */
  hue: number;
  body: Body;
  /** Words that call for it, and that the drawer's search finds it by. */
  words: string[];
  list: string[];
}

export const MOODS: Mood[] = [
  { id: "calins", name: "Câlins", icon: "🤗", hue: 340, body: "beat", words: ["câlin", "câlins", "calin", "calins", "serre", "hug"],
    list: ["(づ｡◕‿‿◕｡)づ", "(っ˘̩╭╮˘̩)っ", "⊂(◉‿◉)つ", "(つ≧▽≦)つ", "(づ￣ ³￣)づ", "⊂(・▽・⊂)", "༼ つ ◕_◕ ༽つ", "(っ´▽`)っ", "(⊃｡•́‿•̀｡)⊃", "ʕっ•ᴥ•ʔっ", "(づ ◕‿◕ )づ", "⊂(´・ω・｀⊂)", "(ノ_<。)ヾ(´ ▽ ` )", "(つ✧ω✧)つ"] },
  { id: "amour", name: "Amour", icon: "♡", hue: 330, body: "beat", words: ["amour", "aime", "t'aime", "love", "coeur", "cœur", "chéri", "chérie"],
    list: ["(◕‿◕)♡", "(｡♥‿♥｡)", "(´,,•ω•,,)♡", "(≧◡≦) ♡", "♡＾▽＾♡", "(灬º‿º灬)♡", "(*♡∀♡)", "(✿ ♥‿♥)", "ლ(´ ❥ `ლ)", "♡( ◡‿◡ )", "(´｡• ω •｡`) ♡", "(◍•ᴗ•◍)❤", "(ღ˘⌣˘ღ)", "♥(ˆ⌣ˆԅ)", "(｡・//ε//・｡)", "♡(˘▽˘>ԅ( ˘⌣˘)"] },
  { id: "bisous", name: "Bisous", icon: "💋", hue: 350, body: "beat", words: ["bisou", "bisous", "bise", "smack", "kiss"],
    list: ["(˘³˘)♥", "( ˘ ³˘)♡", "(っ˘з(˘⌣˘ )", "(*˘︶˘*).｡*♡", "( ˘⌣˘)♡(˘⌣˘ )", "(っ´ε`)っ", "(*￣3￣)╭", "(｡･ω･｡)ﾉ♡", "(ˆ⌣ˆ)ε˘`)", "( ´ ▽ ` ).｡ｏ♡", "(˙▿˙)ε˙)", "(づ｡˘з˘｡)づ"] },
  { id: "content", name: "Content", icon: "😊", hue: 45, body: "bounce", words: ["content", "contente", "heureux", "heureuse", "joie", "cool", "super", "génial"],
    list: ["(◕‿◕)", "٩(◕‿◕)۶", "(✿◠‿◠)", "(＾▽＾)", "(´｡• ᵕ •｡`)", "(*^‿^*)", "ヽ(・∀・)ﾉ", "(≧▽≦)", "( ´ ▽ ` )", "(o^▽^o)", "(⌒‿⌒)", "(｡◕‿◕｡)", "(◠‿◠✿)", "٩(｡•́‿•̀｡)۶", "(ﾉ◕ヮ◕)ﾉ*:･ﾟ✧", "☆*:.｡.o(≧▽≦)o.｡.:*☆"] },
  { id: "rire", name: "Rire", icon: "😂", hue: 28, body: "shake-soft", words: ["rire", "mdr", "ptdr", "lol", "haha", "hihi", "drôle"],
    list: ["(≧∇≦)ﾉ", "(*≧▽≦)", "ヽ(>∀<☆)ノ", "(｡≧▽≦｡)", "(ﾉ≧∀≦)ﾉ", "( ´∀`)ﾟ", "(＾▽＾)っ", "ʘ‿ʘ", "(ﾟ∀ﾟ)", "ᕕ( ᐛ )ᕗ", "(*´∇`*)", "(^▽^)"] },
  { id: "fete", name: "Fête", icon: "🎉", hue: 275, body: "sway", words: ["fête", "fete", "danse", "youpi", "yay", "bravo"],
    list: ["ヽ(•‿•)ノ", "\\(^o^)/", "(ﾉ´ヮ`)ﾉ*: ･ﾟ", "♪(┌・。・)┌", "┌(・。・)┘♪", "ヾ(⌐■_■)ノ♪", "(~‾▿‾)~", "〜(꒪꒳꒪)〜", "ヽ(°〇°)ﾉ", "└(＾＾)┐", "☆ﾐ(o*･ω･)ﾉ", "₍₍ ◝(●˙꒳˙●)◜ ₎₎", "ヽ(⌐■_■)ノ♪♬"] },
  { id: "chat", name: "Chat", icon: "🐾", hue: 155, body: "bounce", words: ["chat", "chats", "miaou", "minou", "chaton"],
    list: ["(=^･ω･^=)", "ฅ^•ﻌ•^ฅ", "(^・ω・^ )", "ฅ(^◕ᴥ◕^)ฅ", "(=①ω①=)", "(=`ω´=)", "(^._.^)ﾉ", "≽^•⩊•^≼", "(ฅ'ω'ฅ)", "(=^‥^=)", "ฅ(•ㅅ•❀)ฅ", "(=ↀωↀ=)", "/ᐠ｡ꞈ｡ᐟ\\", "ᓚᘏᗢ", "(ↀДↀ)✧", "ﾐ๏ｖ๏彡"] },
  { id: "animaux", name: "Animaux", icon: "🐻", hue: 175, body: "bounce", words: ["ours", "chien", "lapin", "oiseau", "poisson", "animal", "animaux"],
    list: ["ʕ•ᴥ•ʔ", "ʕ￫ᴥ￩ʔ", "ʕ ᵔᴥᵔ ʔ", "ʕ ˵• ₒ •˵ ʔ", "U・ᴥ・U", "▼・ᴥ・▼", "(V●ᴥ●V)", "(ᵔᴥᵔ)", "(・θ・)", "(•ө•)♡", "ζ°)))彡", "<コ:彡", "(^・x・^)", "ᘛ⁐̤ᕐᐷ", "(｡･ω･｡)🐰", "(・⊝・)"] },
  { id: "timide", name: "Timide", icon: "😳", hue: 15, body: "tremble", words: ["timide", "gêné", "gênée", "rougis", "honte"],
    list: ["(⁄ ⁄•⁄ω⁄•⁄ ⁄)", "(〃▽〃)", "(*/ω＼)", "(⁄ ⁄>⁄ ▽ ⁄<⁄ ⁄)", "(＃＞＜)", "(*ﾉωﾉ)", "(//▽//)", "(〃∀〃)", "(*^.^*)", "(*/▽＼*)", "(￣▽￣*)ゞ", "(⁄ ⁄^⁄ᗨ⁄^⁄ ⁄)"] },
  { id: "clin", name: "Clin d'œil", icon: "😉", hue: 90, body: "bounce", words: ["clin", "œil", "oeil", "wink"],
    list: ["(^_~)", "(^_-)≡☆", "(･ω<)☆", "(~_^)", "(^_-)-☆", "(￣ー￣)ｂ", "(✧ω✧)", "(o´∀`o)ノ☆", "(｡•̀ᴗ-)✧", "(^_<)〜☆"] },
  { id: "surpris", name: "Surpris", icon: "😮", hue: 190, body: "pop", words: ["surpris", "surprise", "wow", "quoi", "oh"],
    list: ["(°ロ°) !", "(⊙_⊙)", "(ʘᗩʘ')", "Σ(°ロ°)", "(ﾟДﾟ;)", "w(°ｏ°)w", "(°o°)", "(・o・)", "∑(O_O;)", "(☉_☉)", "(〇o〇;)", "ヽ(°〇°)ﾉ"] },
  { id: "triste", name: "Triste", icon: "😢", hue: 215, body: "droop", words: ["triste", "snif", "déçu", "déçue", "mal"],
    list: ["(｡•́︿•̀｡)", "(´• ω •`)", "(︶︹︺)", "(｡╯︵╰｡)", "(ᗒᗣᗕ)՞", "(｡ŏ﹏ŏ)", "(◞‸◟)", "(´；ω；`)", "( ˘︹˘ )", "(っ- ‸ – ς)", "( ´_ゝ`)", "(-_-)"] },
  { id: "pleure", name: "Pleure", icon: "😭", hue: 230, body: "droop", words: ["pleure", "pleurer", "larmes", "ouin", "sniff"],
    list: ["(╥_╥)", "(ಥ﹏ಥ)", "(T_T)", "(╥﹏╥)", "(｡T ω T｡)", "(ノ_<。)", "( ;∀;)", "(｡ﾉω＼｡)", "(ᗒᗩᗕ)", "(ಥ_ಥ)", "(´༎ຶД༎ຶ`)", "(>_<)"] },
  { id: "boude", name: "Boude", icon: "😤", hue: 0, body: "shake", words: ["boude", "fâché", "fâchée", "colère", "grr", "énervé", "énervée"],
    list: ["(￣^￣)", "(・へ・)", "(╬ Ò﹏Ó)", "(＃`Д´)", "(ノ°益°)ノ", "(｀ε´)", "(-_-メ)", "ヽ(`⌒´メ)ノ", "(ꐦ°᷄д°᷅)", "(눈_눈)", "(｀へ´)", "(҂ `з´ )", "(｡•ˇ‸ˇ•｡)"] },
  { id: "table", name: "Table !", icon: "┻", hue: 355, body: "shake", words: ["table", "rage", "marre"],
    list: ["(╯°□°）╯︵ ┻━┻", "┬─┬ノ( º _ ºノ)", "(ノಠ益ಠ)ノ彡┻━┻", "┻━┻ ︵ヽ(`Д´)ﾉ︵ ┻━┻", "(╯‵□′)╯︵┻━┻", "┬──┬◡ﾉ(° -°ﾉ)", "(ﾉ`Д´)ﾉ彡┻━┻", "(ﾉಥ益ಥ)ﾉ ┻━┻"] },
  { id: "peur", name: "Peur", icon: "😱", hue: 250, body: "tremble", words: ["peur", "flippe", "effrayé", "effrayée", "aïe"],
    list: ["(ノωヽ)", "〣( ºΔº )〣", "(((＞＜)))", "Σ(ﾟロﾟ;)", "(;;;*_*)", "{{ (>_<) }}", "ヾ(｡ꏿ﹏ꏿ)ﾉﾞ", "(゜▽゜;)", "(ꏿ﹏ꏿ;)", "(;° ロ°)"] },
  { id: "dodo", name: "Dodo", icon: "💤", hue: 262, body: "float", words: ["dodo", "nuit", "dors", "sommeil", "fatigué", "fatiguée", "zzz"],
    list: ["(∪｡∪)｡｡｡zzZ", "(－_－) zzZ", "(˘ω˘)", "(ᴗ˳ᴗ)ᶻᶻ", "(￣o￣) zzZZ", "(-.-)Zzz...", "(ᴗ_ ᴗ。)", "(～﹃～)~zZ", "(￣ρ￣)..zzZZ", "(´-ω-`)", "( ˘ω˘ )ｽﾔｧ…", "(*ᴗ͈ˬᴗ͈)ꕤ*.ﾟ"] },
  { id: "miam", name: "Miam", icon: "🍰", hue: 32, body: "bounce", words: ["miam", "faim", "manger", "mange", "sushis", "pizza", "gâteau", "resto"],
    list: ["(っ˘ڡ˘ς)", "( ˘▽˘)っ♨", "(*´ڡ`●)", "(￣～￣)", "♨o(>_<)o♨", "(っ˘ڡ˘ς)🍕", "ヾ(＠⌒ー⌒＠)ノ🍰", "(´ж｀ς)", "(o˘◡˘o)🍜", "(˘ڡ˘)", "( ・ω・)o-{{[〃]}}"] },
  { id: "pense", name: "Je réfléchis", icon: "🤔", hue: 200, body: "sway", words: ["hmm", "pense", "réfléchis", "euh", "question"],
    list: ["(￢_￢)", "( ˘･з･)", "(・・ ) ?", "(￣ω￣;)", "(・_・ヾ", "(⊙_☉)", "ლ(ಠ_ಠ ლ)", "(¯ . ¯٥)", "(´-ι_-｀)", "（・∀・ ）？", "(・・;)ゞ"] },
  { id: "bof", name: "Bof", icon: "🤷", hue: 210, body: "none", words: ["bof", "sais", "pas", "osef"],
    list: ["¯\\_(ツ)_/¯", "┐(￣ヘ￣)┌", "ヽ(ー_ー )ノ", "┐( ˘ ､ ˘ )┌", "╮(︶▽︶)╭", "ヽ(´ー｀)┌", "┐(´ー｀)┌", "╮(￣～￣)╭", "┐(￣～￣)┌"] },
  { id: "coucou", name: "Coucou", icon: "👋", hue: 140, body: "wave", words: ["coucou", "salut", "hello", "bonjour", "hey", "bye"],
    list: ["(・ω・)ノ", "ヾ(・ω・*)", "(^０^)ノ", "(*・ω・)ﾉ", "ヾ(^-^)ノ", "(＾ｖ＾)ノ", "ヾ(☆▽☆)", "( ´ ▽ ` )ﾉ", "(￣▽￣)ノ", "ヾ(＾∇＾)", "(ﾉ･ω･)ﾉﾞ", "o(^▽^)o"] },
  { id: "merci", name: "Merci", icon: "🙏", hue: 40, body: "bow", words: ["merci", "pardon", "désolé", "désolée", "stp", "svp"],
    list: ["m(_ _)m", "(シ_ _)シ", "<(_ _)>", "(*_ _)人", "m(＿ ＿)m", "(人´∀｀)", "(*￣▽￣)b", "(ㅅ´ ˘ `)", "(〃￣ω￣〃)ゞ"] },
  { id: "courage", name: "Courage", icon: "💪", hue: 52, body: "bounce", words: ["courage", "force", "vas-y", "go", "allez", "battant"],
    list: ["ᕦ(ò_óˇ)ᕤ", "ᕙ(⇀‸↼‶)ᕗ", "(ง •̀_•́)ง", "٩(ˊᗜˋ*)و", "( •̀ ω •́ )✧", "(๑•̀ㅂ•́)و✧", "o(≧▽≦)o", "＼(≧▽≦)／", "ᕦ(ᐛ)ᕤ", "(ง'̀-'́)ง", "ψ(｀∇´)ψ"] },
  { id: "magie", name: "Magie", icon: "✨", hue: 300, body: "float", words: ["magie", "magique", "paillettes", "étoile", "étoiles"],
    list: ["(∩ᄑ_ᄑ)⊃━☆ﾟ*･｡", "(*ﾟ▽ﾟ)ﾉ⌒☆", "✧٩(ˊωˋ*)و✧", "(ﾉ´ヮ`)ﾉ*: ･ﾟ✧", "(っ◔◡◔)っ ♥", "(⊃｡•́‿•̀｡)⊃━✿", "(ﾉ>ω<)ﾉ :｡･:*:･ﾟ★", "☆ﾟ.*･｡ﾟ(^ω^)", "(◕ᴗ◕✿)✧"] },
  { id: "musique", name: "Musique", icon: "♪", hue: 170, body: "sway", words: ["musique", "chante", "chanson", "son"],
    list: ["♪(´ε｀ )", "ヾ(´〇`)ﾉ♪♪♪", "♪～(￣ε￣)", "ヽ(o´∀`)ﾉ♪♬", "(˘▽˘)っ♪", "♬♩♪( ◜◒◝ )♪♩♬", "(๑˃̵ᴗ˂̵)و♪", "♪┏(・o･)┛♪"] },
  { id: "cache", name: "Cache-cache", icon: "👀", hue: 120, body: "peek", words: ["cache", "coucou-caché", "espion", "regarde"],
    list: ["|ω･)", "|д･)", "┬┴┬┴┤(･_├┬┴┬┴", "|･ω･｀)", "(・_|", "|ʘ‿ʘ)╯", "|ω°•)", "┬┴┬┴┤ω･)"] },
  { id: "louche", name: "Louche", icon: "😏", hue: 70, body: "none", words: ["louche", "suspect", "mouais", "méfie"],
    list: ["(¬_¬)", "(¬‿¬)", "(￢‿￢ )", "(ㆆ_ㆆ)", "(ಠ_ಠ)", "(￣ー￣)", "(¬_¬;)", "(ಠ‿ಠ)", "(→_→)", "(≖_≖ )"] },
];

/** What a kaomoji looks like: its colour and its way of living (and its mood, if from the catalogue). */
export interface Look {
  hue: number;
  body: Body;
  mood: string | null;
  /** One of ours: its own way out of the screen (none: the one that goes with how it lives; "none": none). */
  exit?: string | null;
  /** One of ours: in all colours. */
  rainbow?: boolean;
}

/** Any kaomoji not from the catalogue nor ours (one made in the workshop and sent as is): mint. */
export const PLAIN: Look = { hue: 155, body: "", mood: null };

const catalogue = new Map<string, Look>();
// Each lives as it shows (a table flips, arms hug…), else its mood's way.
for (const m of MOODS) {
  for (const k of m.list) {
    if (catalogue.has(k)) continue;
    const read = guessLife(k);
    catalogue.set(k, { hue: m.hue, body: refineLife(k, read === "blink" ? fromOld(m.body) : read), mood: m.id });
  }
}

/** « ★ Les nôtres », as known on this phone (kaomojiOurs.ts keeps it up to date). */
let ours = new Map<string, Look>();

export function setOurs(list: { kaomoji: string; hue: number; life: string; exit?: string | null; rainbow?: boolean }[]): void {
  ours = new Map(list.map((o) => [o.kaomoji, { hue: o.hue, body: o.life === "auto" ? guessLife(o.kaomoji) : fromOld(o.life), mood: "nous", exit: o.exit ?? null, rainbow: !!o.rainbow }]));
  pattern = null;
}

/** A catalogue kaomoji's look, from its category's colour and its way of living. */
export const catalogueLook = (hue: number, life: string, mood: string): Look => ({ hue, body: life, mood });

export function lookOf(k: string): Look {
  const mine = ours.get(k) ?? catalogue.get(k);
  if (mine) return mine;
  const big = catalogueOf(k);
  return big ? { hue: big.cat.h, body: refineLife(k, big.life), mood: big.cat.id } : PLAIN;
}

/* ── The first 314 (chosen by hand) among the big catalogue's 68 categories: first in theirs ── */

const MOOD_CAT: Record<string, string> = {
  calins: "calins", amour: "amour", bisous: "bisous", content: "content", rire: "rire", fete: "hourra", chat: "chats", timide: "gene",
  clin: "clin", surpris: "surpris", triste: "triste", pleure: "triste", boude: "boude", table: "table", peur: "peur", dodo: "dodo",
  miam: "miam", pense: "pense", bof: "bof", coucou: "coucou", merci: "merci", courage: "force", magie: "magie", musique: "musique",
  cache: "cache", louche: "malice",
};
/** « Animaux » was one mood: each goes to its own (bears, dogs, birds, the sea, rabbits, the zoo). */
const animalCat = (k: string) =>
  /ʕ/.test(k) ? "ours" : /ᴥ/.test(k) ? "chiens" : /[θө⊝]/.test(k) ? "oiseaux" : /彡|<コ/.test(k) ? "mer" : /x|🐰/.test(k) ? "lapins" : "zoo";
const CHOSEN = new Map<string, string[]>();
for (const m of MOODS) {
  for (const k of m.list) {
    const cat = m.id === "animaux" ? animalCat(k) : MOOD_CAT[m.id];
    if (!cat) continue;
    if (!CHOSEN.has(cat)) CHOSEN.set(cat, []);
    if (!CHOSEN.get(cat)!.includes(k)) CHOSEN.get(cat)!.push(k);
  }
}
/* ── Its family of feeling: each moves its own way, softer in a sentence, stronger alone
   (messages.css: .kao-f-*). Categories without one (animals, seasons…) keep their own life. ── */

const FAMILY: Record<string, string> = {
  rire: "rire",
  gene: "gene",
  triste: "triste", emu: "triste", pluie: "triste",
  fache: "colere", crise: "colere", boude: "colere",
  amour: "amour", bisous: "amour", calins: "amour", valentin: "amour",
  peur: "peur",
  surpris: "surpris",
  content: "joie", excite: "joie", hourra: "joie",
  fatigue: "fatigue", dodo: "fatigue", affale: "fatigue",
  fier: "fier", top: "fier", force: "fier",
  pense: "pense", viens: "pense",
  malice: "malice", clin: "malice",
};
/** The family of a kaomoji's mood (its catalogue category, or one of the first moods), or null. */
export const familyOf = (mood: string | null): string | null => (mood ? FAMILY[MOOD_CAT[mood] ?? mood] ?? null : null);
/** A kaomoji strong by itself (arms up, tears, trembling, rage, a « Σ »…): alone, it plays the strongest. */
export const strongKao = (k: string): boolean => /[＼／ﾉノ٩۶ψ╥ಥ益╬Σ≧≦]|\(\(\(|!!|！！/.test(k);

/** The ones chosen by hand for a category of the big catalogue (shown first there). */
export const chosenFor = (catId: string): string[] => CHOSEN.get(catId) ?? [];

/* ── Suggestions while writing ── */

/** A word that calls for a kaomoji (the last one written), and which mood. */
const WORDS = new Map<string, Mood>();
for (const m of MOODS) for (const w of m.words) if (!WORDS.has(w)) WORDS.set(w, m);

/** What the little bubble offers for the text as it now ends, and what it replaces (null: nothing). */
export interface Suggestion {
  /** « dodo »: the word replaced by the kaomoji; null: a kaomoji begun (its first sign is replaced). */
  word: string | null;
  list: string[];
}

/** At most this many kaomoji offered for a word. */
export const SUGGESTED = 8;
/** A kaomoji begun: one of these signs, alone or after a space (it is replaced). */
export const BEGUN_SIGNS = ["(", "^", "=", "ʕ", "ฅ"];
/** What a begun kaomoji is offered. */
export const BEGUN = [...MOODS.find((m) => m.id === "content")!.list.slice(0, 2), ...MOODS.find((m) => m.id === "chat")!.list.slice(0, 2),
  MOODS.find((m) => m.id === "calins")!.list[0], MOODS.find((m) => m.id === "animaux")!.list[0]];

export function suggestFor(text: string): Suggestion | null {
  const word = text.match(/([\p{L}'-]+)$/u)?.[1]?.toLowerCase() ?? null;
  const mood = word ? WORDS.get(word) : undefined;
  if (word && mood) return { word, list: mood.list.slice(0, SUGGESTED) };
  if (BEGUN_SIGNS.includes(text.slice(-1)) && /(^|\s)$/.test(text.slice(0, -1))) return { word: null, list: BEGUN };
  return null;
}

/** The text with the suggestion taken: the word (or the begun sign) becomes the kaomoji, then a space. */
export function applySuggestion(text: string, s: Suggestion, kaomoji: string): string {
  const cut = s.word ? s.word.length : 1;
  return `${text.slice(0, text.length - cut)}${kaomoji} `;
}

/** The drawer's search: a mood by its name or one of its words (accents and case aside). */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export function moodsFor(query: string): Mood[] {
  const q = plain(query.trim());
  if (!q) return MOODS;
  return MOODS.filter((m) => plain(m.name).includes(q) || m.words.some((w) => plain(w).startsWith(q)));
}

/* ── The workshop: each box is touched to change it ── */

export const SLOTS: { name: string; opts: string[] }[] = [
  { name: "Bras", opts: ["(", "ʕ", "ฅ(", "⊂(", "٩(", "ヽ(", "༼ つ", "ᕦ(", "(ﾉ", "∩("] },
  { name: "Joues", opts: ["", "｡", "灬", "*", "〃", "✿", "⁄"] },
  { name: "Yeux", opts: ["◕", "•", "^", "˘", "≧", "･", "ᵔ", "ಥ", "ʘ", "⊙", "♥", "✧", "¬"] },
  { name: "Bouche", opts: ["ᴗ", "ᴥ", "ω", "‿", "▽", "ε", "ㅅ", "ﻌ", "◡", "ڡ", "﹏", "Д"] },
  { name: "Bras", opts: [")", "ʔ", ")ฅ", ")つ", ")۶", ")ノ", " ༽つ", ")ᕤ", ")ﾉ", ")∩"] },
  { name: "En plus", opts: ["", "♡", "✧", "zzZ", "♪", "💢", "☆", "✿", "🐾", "💧"] },
];
/** The other eye of each (≧ looks at ≦). */
const CLOSE: Record<string, string> = { "≧": "≦" };

/** The kaomoji the workshop's boxes make. */
export function build(sel: number[]): string {
  const [a, c, e, m, b, x] = sel.map((i, k) => SLOTS[k].opts[i]);
  return `${a}${c}${e}${m}${CLOSE[e] ?? e}${c}${b}${x}`;
}

/** The workshop's colours, and its ways of living. */
export const HUES = [155, 330, 48, 262, 200, 15, 0, 285];
export const LIVES: { name: string; body: Body }[] = [
  { name: "Cligne", body: "" }, { name: "Sautille", body: "bounce" }, { name: "Danse", body: "sway" },
  { name: "Bat ♡", body: "beat" }, { name: "Flotte", body: "float" }, { name: "Tremble", body: "tremble" },
];

/* ── The workshop v2: a form, arms, cheeks, eyes, a mouth, something more; its way of living, its way out, its colour ── */

export const FORMS: [string, string, string][] = [["( )", "(", ")"], ["ʕ ʔ", "ʕ", "ʔ"], ["(= =)", "(=", "=)"], ["૮ ა", "૮", "ა"], ["꒰ ꒱", "꒰", "꒱"], ["༼ ༽", "༼", "༽"], ["[ ]", "[", "]"], ["ฅ( )ฅ", "ฅ(", ")ฅ"]];
export const ARMS_L = ["", "ヽ", "٩", "ᕦ", "⊂", "ヾ", "\\", "ლ", "┌", "o", "σ", "ʚ", "ε=ε=┌", "|"];
export const ARMS_R = ["", "ノ", "۶", "ᕤ", "⊃", "っ", "づ", "/", "ლ", "┘", "o", "ɞ", "و", "ゞ", "b", "ﾉｼ"];
export const CHEEKS = ["", "｡", "*", "๑", "˶", "⁄", "✿", "〃", "灬"];
export const EYES: [string, string][] = [["◕", "◕"], ["•", "•"], ["^", "^"], ["˘", "˘"], ["≧", "≦"], ["･", "･"], ["ᵔ", "ᵔ"], ["ಥ", "ಥ"], ["ʘ", "ʘ"], ["⊙", "⊙"],
  ["♥", "♥"], ["✧", "✧"], ["¬", "¬"], [">", "<"], ["´", "`"], ["￣", "￣"], ["T", "T"], ["°", "°"], ["ˆ", "ˆ"], ["◉", "◉"], ["⇀", "↼"], ["ò", "ó"], ["ಠ", "ಠ"],
  ["◔", "◔"], ["≖", "≖"], ["•̀", "•́"], ["×", "×"], ["@", "@"], ["Ф", "Ф"], ["ꈍ", "ꈍ"], ["◠", "◠"], ["❛", "❛"], ["⁰", "⁰"], ["-", "-"], ["^", "-"], ["◕", "-"],
  ["ᴗ", "ᴗ"], ["≗", "≗"], ["⌒", "⌒"], ["◡", "◡"]];
export const MOUTHS = ["ᴗ", "ᴥ", "ω", "‿", "▽", "ε", "ㅅ", "ﻌ", "◡", "ڡ", "﹏", "Д", "□", "ᗜ", "꒳", "_", "∀", "◇", "o", "³", "з", "⌓", "‸", "ヮ", "益", "ᆺ", "ㅂ", "‿‿", "﹃", "ө"];
export const EXTRAS = ["", "♡", "✧", "zzZ", "♪", "💢", "☆", "✿", "💧", "≡", "━☆ﾟ.*･｡ﾟ", "︵ ┻━┻", "⌒♡", "✉", "?"];
/** The pieces in order: [form, left arm, cheeks, eyes, mouth, right arm, more]. */
export const PIECES: { name: string; opts: string[] }[] = [
  { name: "Forme", opts: FORMS.map((f) => f[0]) }, { name: "Bras", opts: ARMS_L }, { name: "Joues", opts: CHEEKS },
  { name: "Yeux", opts: EYES.map(([a, b]) => a + b) }, { name: "Bouche", opts: MOUTHS }, { name: "Bras", opts: ARMS_R }, { name: "En plus", opts: EXTRAS },
];
export function buildKao(sel: number[]): string {
  const [f, al, ch, e, m, ar, x] = sel;
  const [, open, close] = FORMS[f];
  const [el, er] = EYES[e];
  return `${ARMS_L[al]}${open}${CHEEKS[ch]}${el}${MOUTHS[m]}${er}${CHEEKS[ch]}${close}${ARMS_R[ar]}${EXTRAS[x]}`;
}
/** Its ways of living to choose (Auto: read from what it shows). */
export const LIVES2: [string, string][] = [["Auto", "auto"], ["Cligne", "blink"], ["Clin d'œil", "wink"], ["Sautille", "bounce"], ["Danse", "dance"],
  ["Bat ♡", "beat"], ["Flotte", "float"], ["Tremble", "tremble"], ["Tourne", "spin"], ["Rebondit", "hop"], ["Court", "run"], ["Salue", "wave"],
  ["Pleure", "cry"], ["Brille", "sparkle"], ["Dort", "sleep"], ["Rougit", "blush"], ["Mâche", "chew"], ["Rit", "laugh"], ["Câline", "hug"],
  ["Bisou", "kiss"], ["Fond", "melt"], ["Muscle", "flex"], ["Réfléchit", "think"], ["Coucou caché", "peek"]];
export const HUES2 = [155, 330, 48, 262, 200, 15, 0, 285, 120, 180, 30, 345];

/* ── Favourites and the last ones used, on this phone ── */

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

export function rememberUsed(k: string): void {
  write(RECENT, [k, ...read(RECENT).filter((x) => x !== k)].slice(0, 12));
}

/* ── Recognised in a bubble ── */

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const alt = (opts: string[]) => `(?:${opts.filter(Boolean).sort((a, b) => b.length - a.length).map(escapeRe).join("|")})`;
const WORKSHOP = `${alt(SLOTS[0].opts)}${alt(SLOTS[1].opts)}?${alt(SLOTS[2].opts)}${alt(SLOTS[3].opts)}${alt([...SLOTS[2].opts, "≦"])}${alt(SLOTS[1].opts)}?${alt(SLOTS[4].opts)}${alt(SLOTS[5].opts)}?`;
/** Any the workshop v2 makes (a form, eyes and a mouth at least). */
const WORKSHOP2 = `${alt(ARMS_L)}?${alt(FORMS.map((f) => f[1]))}${alt(CHEEKS)}?${alt(EYES.map((e) => e[0]))}${alt(MOUTHS)}${alt(EYES.map((e) => e[1]))}${alt(CHEEKS)}?${alt(FORMS.map((f) => f[2]))}${alt(ARMS_R)}?${alt(EXTRAS)}?`;

let pattern: RegExp | null = null;
let patternSerial = 0;

/** Every kaomoji a bubble recognises: ours, the catalogue's, and any the workshop can make (longest first). */
export function kaomojiPattern(): RegExp {
  if (!pattern) {
    const known = [...new Set([...ours.keys(), ...catalogue.keys()])].sort((a, b) => b.length - a.length).map(escapeRe);
    pattern = new RegExp(`${known.join("|")}|${WORKSHOP2}|${WORKSHOP}`, "gu");
    patternSerial++;
  }
  return pattern;
}

/**
 * What the readings were made with: ours (the pattern) and whether the big catalogue's whole is here.
 * Another, and every text is read again (the caches below, and KaomojiDrawer's).
 */
export function recognition(): string {
  kaomojiPattern(); // ours changed: made again first
  // The catalogue counts once its whole is here (a list the drawer asks for changes no bubble).
  return `${patternSerial}:${catalogueReady() ? 1 : 0}`;
}

/**
 * The kaomoji in a text, as [start, end): ours, the first 314 and any the workshop makes (the
 * pattern), and the big catalogue's once it is here (the longest where two meet).
 */
export function kaomojiSpans(text: string): [number, number][] {
  const re = kaomojiPattern();
  re.lastIndex = 0;
  const spans: [number, number][] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (!m[0]) {
      re.lastIndex++;
      continue;
    }
    spans.push([m.index, m.index + m[0].length]);
  }
  const more = catalogueSpans(text);
  if (!more.length) return spans;
  const all = [...spans, ...more].sort((a, b) => a[0] - b[0] || b[1] - b[0] - (a[1] - a[0]));
  const out: [number, number][] = [];
  let end = -1;
  for (const s of all) {
    if (s[0] >= end) {
      out.push(s);
      end = s[1];
    }
  }
  return out;
}

/** Each message read once (the thread draws itself again often), until the readings change. */
const alone = new Map<string, string | null>();
let aloneFor = "";
onMemoryTrim(() => alone.clear()); // read again when shown again

/** A message that is a kaomoji alone: it comes out of the screen. */
export function kaomojiAlone(text: string): string | null {
  const now = recognition();
  if (aloneFor !== now) {
    alone.clear();
    aloneFor = now;
  }
  const known = alone.get(text);
  if (known !== undefined) return known;
  const t = text.trim();
  let found: string | null = null;
  if (t && t.length <= 64) {
    const spans = kaomojiSpans(t);
    found = spans.length === 1 && spans[0][0] === 0 && spans[0][1] === t.length ? t : null;
  }
  if (alone.size >= 500) alone.clear();
  alone.set(text, found);
  return found;
}

/* ── « ✎ Créer » in Options: back in the conversation, the drawer opens on the workshop ── */

let workshopAt = 0;
export function askWorkshop(): void {
  workshopAt = Date.now();
}
/** Asked a moment ago (Options closing, the conversation opening). */
export const workshopAsked = (): boolean => Date.now() - workshopAt < 5000;
export function forgetWorkshop(): void {
  workshopAt = 0;
}
