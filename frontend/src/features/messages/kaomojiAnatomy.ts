/**
 * (◕ᴗ◕) A kaomoji's anatomy: which sign is an arm, an eye, the mouth, a cheek, a heart, a table…,
 * so each part lives its own way (messages.css: .kao-p-*), and how the whole lives, read from what
 * it shows when it has no way of its own (the big catalogue's ways are read the same way, by
 * scripts/kaomoji_catalogue.py).
 */

import { onMemoryTrim } from "../../lib/memory";

type Segmenter = { segment: (s: string) => Iterable<{ segment: string }> };
const SegmenterCtor = (Intl as unknown as { Segmenter?: new (locale: string, o: { granularity: string }) => Segmenter }).Segmenter;
const segmenter = SegmenterCtor ? new SegmenterCtor("fr", { granularity: "grapheme" }) : null;
/** Its signs as seen (an accent stays with its letter). */
export const signsOf = (k: string): string[] => (segmenter ? [...segmenter.segment(k)].map((s) => s.segment) : [...k]);

const PAIRS: Record<string, string> = { "(": ")", "（": "）", "ʕ": "ʔ", "༼": "༽", "꒰": "꒱", "[": "]", "{": "}", "૮": "ა" };
const ARM = new Set([..."っつづ⊂⊃ノﾉヽヾ٩۶ᕦᕤᕙᕗᕕ┌┐└┘┏┓┗┛╯╰╮╭งวو୨୧੭σψლʃʅ\\/／＼bdoｏcɔɞʚᜊฅ∩ςゞｼシ"]);
const CHEEK = new Set([..."｡*๑⁄〃˶˵,✿❀⑅◍●⸝灬＊"]);
const MOUTH = new Set([..."ωᴥ∀▽‿◡ᴗ_□Дд∇εз3³ﻌㅅڡ﹏ーoｏ△ᗜ꒳ヮ益皿⌓‸ᆺㅂ◇﹃﹀◒ﾛロ口-－＿.ᗢ⊿өᵕ"]);
const HEART = new Set([..."♡♥❤❣❥"]);
const SPARK = new Set([..."✧✦☆★✩⋆*ﾟ゜･｡.:+✿❀✰°˚"]);
const NOTE = new Set([..."♪♫♬♩"]);
const ZED = new Set([..."zZｚＺᶻ"]);
const ANGER = new Set([..."💢╬ꐦ#＃"]);
const TABLE = new Set([..."┻┳┬┴━─┸┫┣"]);
const SPEED = new Set([..."ε=≡三彡⌒︵ミ"]);
const QUES = new Set([..."?？!！"]);
const WALL = new Set([..."|┃│"]);

/** What a sign is: al/ar (an arm), e (an eye), m (the mouth), c (a cheek), b (the face's edge), o (the rest of the face), or a decoration (heart, spark, note, z, anger, table, wand, speed, q, wall, x), s a space. */
export type Role = "al" | "ar" | "e" | "m" | "c" | "b" | "o" | "s" | "heart" | "spark" | "note" | "z" | "anger" | "table" | "wand" | "speed" | "q" | "wall" | "x";

function decoRole(x: string, k: string): Role {
  if (HEART.has(x)) return "heart";
  if (NOTE.has(x)) return "note";
  if (ZED.has(x)) return "z";
  if (ANGER.has(x)) return "anger";
  if (QUES.has(x)) return "q";
  if (TABLE.has(x)) return /[┻┳┬┴┸]/.test(k) ? "table" : "wand";
  if (SPEED.has(x)) return "speed";
  if (SPARK.has(x)) return "spark";
  if (WALL.has(x)) return "wall";
  if (x === " ") return "s";
  return "x";
}

const anatomies = new Map<string, { signs: string[]; roles: Role[] }>();
onMemoryTrim(() => anatomies.clear()); // read again when shown again

/** Each sign and what it is (kept: the same kaomoji is read once). */
export function anatomy(k: string): { signs: string[]; roles: Role[] } {
  const known = anatomies.get(k);
  if (known) return known;
  const g = signsOf(k);
  const roles: Role[] = new Array(g.length).fill("x");
  let o = -1;
  let c = -1;
  for (let i = 0; i < g.length && o < 0; i++) {
    const cl = PAIRS[g[i]];
    if (!cl) continue;
    let depth = 0;
    for (let j = i + 1; j < g.length; j++) {
      if (g[j] === g[i]) depth++;
      else if (g[j] === cl) {
        if (depth === 0) {
          o = i;
          c = j;
          break;
        }
        depth--;
      }
    }
  }
  if (o < 0) {
    const j = g.findIndex((x) => x === ")" || x === "）");
    c = j >= 0 ? j : g.length;
  } else roles[o] = "b";
  if (c < g.length) roles[c] = "b";
  // Inside the face: arms at its edges, cheeks, then the mouth (the mouth-like sign nearest the middle) and the eyes beside it.
  let inner: number[] = [];
  for (let i = o + 1; i < c; i++) inner.push(i);
  inner.forEach((i) => { if (g[i] === " ") roles[i] = "s"; });
  if (o < 0 && inner.length && WALL.has(g[inner[0]])) {
    roles[inner[0]] = "wall";
    inner = inner.slice(1);
  }
  let core = inner.filter((i) => roles[i] !== "s");
  if (core.length > 2 && ARM.has(g[core[0]])) { roles[core[0]] = "al"; core = core.slice(1); }
  if (core.length > 2 && ARM.has(g[core[core.length - 1]])) { roles[core[core.length - 1]] = "ar"; core = core.slice(0, -1); }
  while (core.length > 2 && CHEEK.has(g[core[0]])) { roles[core[0]] = "c"; core = core.slice(1); }
  while (core.length > 2 && CHEEK.has(g[core[core.length - 1]])) { roles[core[core.length - 1]] = "c"; core = core.slice(0, -1); }
  const mid = (core.length - 1) / 2;
  let m = -1;
  core.forEach((i, n) => { if (MOUTH.has(g[i]) && (m < 0 || Math.abs(n - mid) < Math.abs(m - mid))) m = n; });
  if (m < 0 && core.length >= 3) m = Math.floor(mid);
  let m2 = m;
  while (m >= 0 && m2 + 1 < core.length && g[core[m2 + 1]] === g[core[m]]) m2++;
  if (m >= 0) {
    for (let n = m; n <= m2; n++) roles[core[n]] = "m";
    if (m - 1 >= 0) roles[core[m - 1]] = "e";
    if (m2 + 1 < core.length) roles[core[m2 + 1]] = "e";
    core.forEach((i, n) => {
      if (n < m - 1 || n > m2 + 1) {
        const d = decoRole(g[i], k);
        roles[i] = MOUTH.has(g[i]) || d === "x" ? "o" : d;
      }
    });
  } else core.forEach((i) => (roles[i] = "e"));
  // Outside: the arms next to the face, then the decorations.
  for (let i = o - 1, n = 0; i >= 0 && n < 2 && ARM.has(g[i]); i--, n++) roles[i] = "al";
  for (let i = c + 1, n = 0; i < g.length && n < 2 && ARM.has(g[i]); i++, n++) roles[i] = "ar";
  g.forEach((x, i) => { if ((i < Math.max(o, 0) || i > c) && roles[i] === "x") roles[i] = decoRole(x, k); });
  if (o < 0 && c === g.length) {
    if (ARM.has(g[0])) roles[0] = "al";
    if (ARM.has(g[g.length - 1])) roles[g.length - 1] = "ar";
  }
  const out = { signs: g, roles };
  if (anatomies.size > 2000) anatomies.clear();
  anatomies.set(k, out);
  return out;
}

/** How a kaomoji lives, read from what it shows (the first rule that fits). */
const RULES: [string, RegExp][] = [
  ["flip", /┻|┳━┳|┬─┬/], ["run", /ε=|=3|≡|三|┌\(.*\)┘|ᕕ.*ᕗ|┗\(.*\)┛/], ["flop", /_\(:3|」∠\)_|∠\)_/],
  ["kiss", /\([^)]*[з³ε][^)]*\)/], ["hug", /\(っ|\(つ|⊂\(|\)つ|\)っ|\)づ|\(づ|ʕっ|c\(/], ["sleep", /[zZｚᶻ]{2,}|ᴗ˳ᴗ|∪｡∪|_ _/],
  ["cry", /[;；]_[;；]|T[_▽дoω]T|╥|ಥ|｡ﾟ/], ["rage", /[╬ꐦ#＃💢]|ಠ|益|皿|Ò|`Д´/], ["peek", /^[|┃│]|┬┴┬/], ["bow", /m\(_ _\)m|<\(_ _\)>|orz|m\(＿ ＿\)m/],
  ["shrug", /¯\\_|┐\(.*\)┌|╮\(.*\)╭/], ["flex", /ᕦ|ᕤ|و\s*$|ง/], ["cheer", /^[ヽ\\٩＼].*[ﾉノ/۶／]|\\\(.*\)\//], ["wave", /ﾉｼ|[ﾉノ/]\s*[ﾞ゛]?$|ヾ\(/],
  ["magic", /⊃━|━☆|━★|━✿/], ["dance", /[♪♫♬]|┏\(.*\)┛/], ["beat", /[♡♥❤]/], ["cat", /ฅ|ﻌ|=\^|\^=/], ["bear", /ʕ/], ["wag", /ᴥ/],
  ["jolt", /[Σ∑]|°□°|ﾟДﾟ|⊙|°ロ°/], ["chew", /ڡ/], ["blush", /[⁄〃灬]|\/\/|ﾉω/], ["think", /[?？]/], ["sparkle", /[✧✦☆★]/],
];
export const guessLife = (k: string): string => (RULES.find(([, r]) => r.test(k)) ?? ["blink"])[0];

/** The first 314's moods, and ours of before: the old ways of living, as the new ones. */
const OLD: Record<string, string> = {
  "": "blink", bounce: "bounce", sway: "sway", beat: "beat", float: "float", shake: "rage", "shake-soft": "laugh", tremble: "tremble",
  droop: "melt", wave: "wave", pop: "pose", bow: "bow", peek: "peek", none: "shrug",
};
export const fromOld = (body: string): string => OLD[body] ?? body;
/** How it lives: as asked (the old ways as the new), or read from what it shows (« Auto »). */
export const lifeOf = (k: string, body: string): string => (body === "auto" ? refineLife(k, guessLife(k)) : fromOld(body));

/**
 * A little more: a tired one with closed eyes nods off; one who drinks hiccups after (in the « sip »
 * way itself); the rest as read.
 */
export function refineLife(k: string, life: string): string {
  if (life === "melt" && /[-－ー˘ᴗ][_ ‿.]?[-－ー˘ᴗ]/.test(k)) return "doze";
  return life;
}
