import "./cybwuji.css";
import type { Gesture, Who } from "./codes";

/**
 * (✦) The Cybwuji's drawings and gestures, loaded only when one is shown (Cybwuji.tsx). One vector
 * drawing per character (its body, ears, tail…), the same eyes, mouths and moves for all; coloured
 * by its hue (or the theme's), so it takes the light or dark it lives in. The gestures are short
 * Web Animations on its parts: nothing runs once they end.
 */

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)];

/** A polygon with soft corners (k: how far from each corner the curve starts). */
function soft(pts: [number, number][], k = 0.28): string {
  const n = pts.length;
  const lerp = (a: number[], b: number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  let d = "";
  for (let i = 0; i < n; i++) {
    const p = pts[i], prev = pts[(i - 1 + n) % n], next = pts[(i + 1) % n];
    const a = lerp(p, prev, k), b = lerp(p, next, k);
    d += `${i ? "L" : "M"}${a[0].toFixed(1)} ${a[1].toFixed(1)} Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)} `;
  }
  return d + "Z";
}
const STAR = soft([[60, 22], [70, 45.2], [95.2, 47.9], [76.2, 64.8], [81.8, 89.6], [60, 77], [38.2, 89.6], [43.8, 64.8], [24.8, 47.9], [50, 45.2]], 0.3);

interface Drawing {
  hue: number;
  eyes: { l: number; r: number; y: number; rx?: number; ry?: number };
  mouth: { x: number; y: number; rest: string };
  cheeks: [number, number][];
  ground: number;
  float?: boolean;
  tilt?: [number, number, number];
  back: string;
  body: string;
  arms: { l: [string, number, number]; r: [string, number, number] } | null;
  face: string;
  rest?: string;
}

/* ── The cast (the validated mock-up's drawings) ── */
const CAST: Record<Who, Drawing> = {
  miko: {
    hue: 330, eyes: { l: 50, r: 70, y: 56 }, mouth: { x: 60, y: 67, rest: "cat" }, cheeks: [[43, 66], [77, 66]], ground: 106,
    back: '<path class="ln cyb-tail" style="transform-origin:78px 100px" d="M78 100 C96 102 102 86 94 78 C91 74 86 76 88 80"/>' +
      '<path class="ln gl" d="M44 80 C38 90 38 100 42 106 H78 C82 100 82 90 76 80"/><path class="ln" d="M46 106 q4 -5 8 0 M66 106 q4 -5 8 0"/>' +
      '<path class="ln gl" d="M38 44 L34 19 L54 33"/><path class="ln gl" d="M82 44 L86 19 L66 33"/>',
    body: '<path class="ln gl" d="M32 56 C32 38 44 30 60 30 C76 30 88 38 88 56 C88 74 76 82 60 82 C44 82 32 74 32 56 Z"/>',
    arms: { l: ["M45 86 q-7 6 -3 13", 45, 85], r: ["M75 86 q7 6 3 13", 75, 85] },
    face: '<path class="fl" d="M58.3 62.2 h3.4 l-1.7 2.1 z"/><path class="ln thin" d="M40 62 h-10 M40 66 l-9 2.5 M80 62 h10 M80 66 l9 2.5"/>',
  },
  bulle: {
    hue: 155, eyes: { l: 48, r: 72, y: 48 }, mouth: { x: 60, y: 60, rest: "smile" }, cheeks: [[40, 58], [80, 58]], ground: 104, float: true,
    back: "",
    body: '<path class="ln gl" d="M24 38 Q24 24 38 24 H82 Q96 24 96 38 V64 Q96 78 82 78 H60 L46 92 L49 78 H38 Q24 78 24 64 Z"/>',
    arms: { l: ["M24 56 q-9 1 -11 -8", 24, 56], r: ["M96 56 q9 1 11 -8", 96, 56] },
    face: "",
  },
  mochi: {
    hue: 38, eyes: { l: 46, r: 74, y: 72, rx: 3, ry: 3.8 }, mouth: { x: 60, y: 81, rest: "cat" }, cheeks: [[37, 81], [83, 81]], ground: 107,
    back: '<circle class="ln gl" cx="39" cy="47" r="8.5"/><circle class="ln gl" cx="81" cy="47" r="8.5"/>',
    body: '<path class="ln gl" d="M20 94 C16 64 36 42 60 42 C84 42 104 64 100 94 C98 106 84 108 60 108 C36 108 22 106 20 94 Z"/>',
    arms: { l: ["M23 86 q-8 -3 -8 -12", 23, 88], r: ["M97 86 q8 -3 8 -12", 97, 88] },
    face: "",
  },
  pip: {
    hue: 50, eyes: { l: 53, r: 67, y: 58, rx: 3.2, ry: 4.2 }, mouth: { x: 60, y: 67, rest: "smile" }, cheeks: [[47, 65], [73, 65]], ground: 104, float: true,
    back: "",
    body: `<path class="ln gl" d="${STAR}"/>`,
    arms: null,
    face: "",
  },
  luna: {
    hue: 265, eyes: { l: 34, r: 46, y: 68, rx: 2.6, ry: 3.4 }, mouth: { x: 40, y: 77, rest: "smile" }, cheeks: [[29, 75], [51, 75]], ground: 104, float: true,
    tilt: [24, 40, 72],
    back: '<path class="ln thin" d="M82 22 V36"/><path class="ln gl cyb-hang" style="transform-origin:82px 22px" d="M82 34 l2 4.2 4.6 .6 -3.3 3.2 .8 4.6 -4.1 -2.2 -4.1 2.2 .8 -4.6 -3.3 -3.2 4.6 -.6 z"/>',
    body: '<path class="ln gl" d="M58.4 24 A38 38 0 1 0 93.8 74.7 A31 31 0 0 1 58.4 24 Z"/>',
    arms: null,
    face: "",
    rest: "closed",
  },
  nuage: {
    hue: 195, eyes: { l: 50, r: 72, y: 60 }, mouth: { x: 61, y: 70, rest: "smile" }, cheeks: [[42, 69], [80, 69]], ground: 104, float: true,
    back: "",
    body: '<path class="ln gl" d="M30 82 Q16 82 16 69 Q16 56 30 55 Q31 40 47 38 Q55 26 70 31 Q85 29 89 44 Q104 46 104 62 Q104 82 88 82 Z"/>',
    arms: null,
    face: "",
  },
};

/** Its hue (its own colour). */
export const hueOf = (who: Who) => CAST[who].hue;

/* ── Its face: eyes and mouth in all their shapes (only the one asked is shown) ── */
function eyes(c: Drawing): string {
  const { l, r, y } = c.eyes, rx = c.eyes.rx ?? 3.6, ry = c.eyes.ry ?? 4.6;
  const both = (f: (x: number) => string) => f(l) + f(r);
  const heart = (x: number) => `<path class="ey" d="M${x} ${y + 3.6} l-3.6 -3.4 a2.1 2.1 0 0 1 3.6 -2.4 a2.1 2.1 0 0 1 3.6 2.4 z"/>`;
  const star = (x: number) => `<path class="ey" d="M${x} ${y - 4.6} l1.3 3.3 3.3 1.3 -3.3 1.3 -1.3 3.3 -1.3 -3.3 -3.3 -1.3 3.3 -1.3 z"/>`;
  return `<g class="cyb-eyes" style="transform-origin:${(l + r) / 2}px ${y}px">` +
    `<g class="v v-open">${both((x) => `<ellipse class="ey" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/><circle class="shine" cx="${x + rx * 0.35}" cy="${y - ry * 0.4}" r="${rx * 0.34}"/>`)}</g>` +
    `<g class="v v-happy">${both((x) => `<path class="ln" d="M${x - 4} ${y + 1.6} q4 -5.6 8 0"/>`)}</g>` +
    `<g class="v v-closed">${both((x) => `<path class="ln" d="M${x - 4} ${y - 0.6} q4 4.6 8 0"/>`)}</g>` +
    `<g class="v v-wink"><ellipse class="ey" cx="${l}" cy="${y}" rx="${rx}" ry="${ry}"/><path class="ln" d="M${r - 4} ${y + 1.4} q4 -5.4 8 0"/></g>` +
    `<g class="v v-wide">${both((x) => `<circle class="ln gl" cx="${x}" cy="${y}" r="${ry + 1.2}"/><circle class="ey" cx="${x}" cy="${y}" r="${rx * 0.6}"/>`)}</g>` +
    `<g class="v v-heart">${both(heart)}</g><g class="v v-star">${both(star)}</g>` +
    `<g class="v v-dots"><circle class="ey dot" cx="${(l + r) / 2 - 9}" cy="${y}" r="2.6"/><circle class="ey dot" cx="${(l + r) / 2}" cy="${y}" r="2.6"/><circle class="ey dot" cx="${(l + r) / 2 + 9}" cy="${y}" r="2.6"/></g>` +
    `</g>`;
}
function mouth(c: Drawing): string {
  const { x, y } = c.mouth;
  return `<g class="cyb-mouth">` +
    `<path class="v v-smile ln" d="M${x - 5} ${y - 1} q5 5 10 0"/>` +
    `<path class="v v-cat ln" d="M${x - 6} ${y - 1} q3 3.4 6 0 q3 3.4 6 0"/>` +
    `<path class="v v-laugh fl" d="M${x - 6.5} ${y - 2} h13 q0 9 -6.5 9 q-6.5 0 -6.5 -9 z"/>` +
    `<ellipse class="v v-o ln gl" cx="${x}" cy="${y + 1}" rx="2.8" ry="3.4"/>` +
    `<path class="v v-kiss ln" d="M${x - 1.5} ${y - 3.5} q4.5 1 0 3.4 q4.5 1 0 3.4"/>` +
    `<path class="v v-flat ln" d="M${x - 4} ${y + 1} h8"/>` +
    `<path class="v v-sad ln" d="M${x - 5} ${y + 3} q5 -5 10 0"/>` +
    `<circle class="v v-snore ln" cx="${x}" cy="${y + 1}" r="1.8"/>` +
    `</g>`;
}

/** The whole Cybwuji, as SVG (aria-hidden: its name is said by what holds it). */
function svgOf(who: Who): string {
  const c = CAST[who];
  const arm = (a: [string, number, number] | undefined, side: string) => (a ? `<path class="ln cyb-arm cyb-arm-${side}" style="transform-origin:${a[1]}px ${a[2]}px" d="${a[0]}"/>` : "");
  const cheeks = c.cheeks.map(([x, y]) => `<ellipse class="cheek" cx="${x}" cy="${y}" rx="4.4" ry="2.5"/>`).join("");
  const face = `${cheeks}${eyes(c)}${mouth(c)}${c.face}`;
  const faceG = c.tilt ? `<g transform="rotate(${c.tilt[0]} ${c.tilt[1]} ${c.tilt[2]})">${face}</g>` : face;
  return `<svg class="cyb cyb-${who}${c.float ? " cyb-floats" : ""}" viewBox="0 0 120 120" data-eyes="${c.rest ?? "open"}" data-mouth="${c.mouth.rest}" aria-hidden="true" focusable="false">` +
    `<ellipse class="cyb-shadow" cx="60" cy="${c.ground + 4}" rx="24" ry="3.6"/>` +
    `<g class="cyb-all" style="transform-origin:60px ${c.ground}px"><g class="cyb-bob"><g class="cyb-breath" style="transform-origin:60px ${c.ground}px">` +
    `${c.back}${c.body}${arm(c.arms?.l, "l")}${arm(c.arms?.r, "r")}${faceG}</g></g></g></svg>`;
}

/** Its face for a gesture, still (a tile, a pill at rest). */
const POSE: Record<Gesture, [string, string]> = {
  coucou: ["happy", "laugh"], bisou: ["heart", "kiss"], rire: ["happy", "laugh"], dodo: ["closed", "snore"], surprise: ["wide", "o"], danse: ["happy", "smile"], triste: ["closed", "sad"],
  chasse: ["wide", "cat"], ecrit: ["dots", "flat"], ecrase: ["closed", "cat"], etoile: ["star", "laugh"], brille: ["open", "smile"], pluie: ["closed", "sad"],
};

/**
 * Framings of each one (viewBox): « head », its face big (our emojis, in the row); « mark », its head
 * alone, tight (a reaction under a message: small, it must stay legible).
 */
const FRAMES: Record<"head" | "mark", Record<Who, string>> = {
  head: { miko: "24 14 72 74", bulle: "18 18 84 80", mochi: "12 34 96 76", pip: "20 18 80 78", luna: "14 18 86 86", nuage: "12 24 96 64" },
  mark: { miko: "28 14 64 62", bulle: "20 20 80 64", mochi: "16 36 88 64", pip: "22 20 76 72", luna: "14 20 84 84", nuage: "12 26 96 60" },
};

/** Puts a Cybwuji in a host (its drawing and a layer for what it gives off), at rest or posed, whole or framed. */
export function mount(host: HTMLElement, who: Who, posed?: Gesture, frame?: "head" | "mark"): void {
  host.dataset.who = who;
  host.style.setProperty("--h", String(CAST[who].hue));
  host.style.setProperty("--blink", `${(-rnd(0, 4.8)).toFixed(2)}s`);
  host.innerHTML = `${svgOf(who)}<div class="cyb-fx"></div>`;
  if (frame) {
    host.dataset.frame = frame;
    host.querySelector("svg")?.setAttribute("viewBox", FRAMES[frame][who]);
  }
  if (posed) face(host, ...POSE[posed]);
}

/* ── What it gives off ── */
type Pt = [number, number, number?, number?, number?];
function emit(host: HTMLElement, html: string, from: Pt, to: Pt[], dur = 1200, cls = "", delay = 0) {
  const fx = host.querySelector<HTMLElement>(".cyb-fx");
  if (!fx) return;
  const s = host.offsetWidth || 96;
  const e = document.createElement("span");
  e.className = `cyb-bit ${cls}`;
  e.textContent = html;
  e.style.fontSize = `${Math.max(9, s * 0.2)}px`;
  fx.appendChild(e);
  const p = ([x, y, sc = 1, o = 1, r = 0]: Pt) => ({ transform: `translate(${(x / 120) * s}px, ${(y / 120) * s}px) translate(-50%, -50%) rotate(${r}deg) scale(${sc})`, opacity: o });
  e.animate([p([from[0], from[1], 0.3, 0]), p(from), ...to.map(p)], { duration: dur, delay, easing: "cubic-bezier(.2,.7,.3,1)", fill: "both" }).finished.then(
    () => e.remove(),
    () => e.remove(),
  );
}
const part = (host: HTMLElement, sel: string) => host.querySelector<SVGElement>(sel);
const parts = (host: HTMLElement, sel: string) => [...host.querySelectorAll<SVGElement>(sel)];
function face(host: HTMLElement, eyesShape: string, mouthShape: string) {
  const svg = host.querySelector<SVGElement>(".cyb");
  if (!svg) return;
  svg.dataset.eyes = eyesShape;
  svg.dataset.mouth = mouthShape;
}
/** Back at rest (its own face). */
export function rest(host: HTMLElement): void {
  const c = CAST[host.dataset.who as Who];
  if (c) face(host, c.rest ?? "open", c.mouth.rest);
}
function anim(el: Element | null, kf: Keyframe[], o: KeyframeAnimationOptions): Promise<void> {
  return el ? el.animate(kf, o).finished.then(() => {}, () => {}) : Promise.resolve();
}

/* ── Its gestures ── */
const ACTS: Record<Gesture, (h: HTMLElement) => Promise<void>> = {
  async coucou(h) {
    face(h, "happy", "laugh");
    const arm = part(h, ".cyb-arm-r") ?? part(h, ".cyb-arm-l");
    if (arm) void anim(arm, [0, -50, 10, -50, 10, -40, 0].map((a) => ({ transform: `rotate(${a}deg)` })), { duration: 1300, easing: "ease-in-out" });
    else emit(h, "✦", [96, 40], [[108, 26, 1.2], [112, 18, 0.8, 0]], 900, "spark");
    await anim(part(h, ".cyb-all"), [0, 6, -4, 6, 0].map((a) => ({ transform: `rotate(${a}deg)` })), { duration: 1300, easing: "ease-in-out" });
  },
  async bisou(h) {
    face(h, "closed", "kiss");
    const c = CAST[h.dataset.who as Who];
    void anim(part(h, ".cyb-all"), [{ transform: "none" }, { transform: "rotate(-6deg) scale(1.06)" }, { transform: "rotate(-6deg) scale(1.06)" }, { transform: "none" }], { duration: 1500, easing: "ease-in-out" });
    await wait(400);
    emit(h, "♥", [c.mouth.x + 8, c.mouth.y - 4], [[c.mouth.x + 30, c.mouth.y - 30, 1.4], [c.mouth.x + 44, c.mouth.y - 56, 1, 0]], 1300, "kiss");
    await wait(1100);
  },
  async rire(h) {
    face(h, "happy", "laugh");
    const c = CAST[h.dataset.who as Who];
    emit(h, "ha", [c.eyes.r + 22, c.eyes.y - 22], [[c.eyes.r + 34, c.eyes.y - 40, 1.1], [c.eyes.r + 40, c.eyes.y - 52, 0.9, 0]], 1100, "word");
    emit(h, "ha", [c.eyes.l - 22, c.eyes.y - 16], [[c.eyes.l - 32, c.eyes.y - 34, 1], [c.eyes.l - 38, c.eyes.y - 46, 0.8, 0]], 1100, "word", 350);
    await anim(part(h, ".cyb-all"), Array.from({ length: 11 }, (_, i) => ({ transform: i % 2 ? `translateY(-4px) rotate(${i % 4 === 1 ? -4 : 4}deg)` : "none" })), { duration: 1500, easing: "ease-in-out" });
  },
  async dodo(h) {
    face(h, "closed", "snore");
    const c = CAST[h.dataset.who as Who];
    void anim(part(h, ".cyb-all"), [{ transform: "none" }, { transform: "rotate(8deg) translateY(2px)" }, { transform: "rotate(8deg) translateY(2px) scale(1.02, .98)" }, { transform: "rotate(8deg) translateY(2px)" }, { transform: "none" }], { duration: 2800, easing: "ease-in-out" });
    for (let i = 0; i < 3; i++) emit(h, i % 2 ? "Z" : "z", [c.eyes.r + 10, c.eyes.y - 14], [[c.eyes.r + 22 + i * 4, c.eyes.y - 38 - i * 6, 1 + i * 0.25], [c.eyes.r + 30 + i * 6, c.eyes.y - 56 - i * 8, 1.2, 0]], 1300, "z", i * 600);
    await wait(2800);
  },
  async surprise(h) {
    face(h, "wide", "o");
    emit(h, "!", [92, 24], [[100, 12, 1.3], [104, 6, 1, 0]], 900, "bang");
    await anim(part(h, ".cyb-all"), [{ transform: "none" }, { transform: "scale(1.08, .86)", offset: 0.2 }, { transform: "translateY(-18px) scale(.94, 1.1)", offset: 0.5 }, { transform: "scale(1.06, .92)", offset: 0.8 }, { transform: "none" }], { duration: 900, easing: "ease-out" });
    await wait(400);
  },
  async triste(h) {
    face(h, "closed", "sad");
    const c = CAST[h.dataset.who as Who];
    emit(h, "", [c.eyes.l - 1, c.eyes.y + 4], [[c.eyes.l - 2, c.eyes.y + 14, 1], [c.eyes.l - 3, c.eyes.y + 26, 1, 0]], 900, "drop", 300);
    await anim(part(h, ".cyb-all"), [{ transform: "none" }, { transform: "translateY(4px) scale(1.04, .94)" }, { transform: "translateY(4px) scale(1.04, .94)", offset: 0.8 }, { transform: "none" }], { duration: 1400, easing: "ease-in-out" });
  },
  async danse(h) {
    face(h, "happy", "smile");
    for (let i = 0; i < 4; i++) emit(h, pick(["♪", "♫"]), [i % 2 ? 20 : 100, 50], [[i % 2 ? 8 : 112, 24, 1.2, 1, i % 2 ? -20 : 20], [i % 2 ? 4 : 116, 10, 1, 0]], 1000, "note", i * 420);
    parts(h, ".cyb-arm").forEach((a, i) => void anim(a, [0, -40, 0, -40, 0, -40, 0, -40, 0].map((x) => ({ transform: `rotate(${i ? x : -x}deg)` })), { duration: 1800 }));
    await anim(part(h, ".cyb-all"), [{ transform: "none" }, { transform: "translateX(-5px) rotate(-12deg)" }, { transform: "translateY(-6px)" }, { transform: "translateX(5px) rotate(12deg)" }, { transform: "translateY(-6px)" }, { transform: "translateX(-5px) rotate(-12deg)" }, { transform: "translateY(-6px)" }, { transform: "translateX(5px) rotate(12deg)" }, { transform: "none" }], { duration: 1800, easing: "ease-in-out" });
  },
  async chasse(h) {
    face(h, "wide", "cat");
    void anim(part(h, ".cyb-tail"), Array.from({ length: 9 }, (_, i) => ({ transform: `rotate(${i % 2 ? 25 : -20}deg)` })), { duration: 900 });
    await wait(500);
    face(h, "happy", "laugh");
    emit(h, "✦", [60, 20], [[30, 10, 1.2], [20, 6, 0.8, 0]], 900, "spark");
    await anim(part(h, ".cyb-all"), [{ transform: "none", transformOrigin: "60px 66px" }, { transform: "translateY(-14px) rotate(180deg)", transformOrigin: "60px 66px" }, { transform: "rotate(360deg)", transformOrigin: "60px 66px" }], { duration: 900, easing: "ease-in-out" });
  },
  async ecrit(h) {
    face(h, "dots", "flat");
    parts(h, ".v-dots .dot").forEach((d, i) => void anim(d, [{ transform: "none", opacity: 0.4 }, { transform: "translateY(-3px)", opacity: 1 }, { transform: "none", opacity: 0.4 }], { duration: 600, delay: i * 150, iterations: 3 }));
    await wait(2000);
    face(h, "happy", "smile");
    emit(h, "♡", [60, 20], [[60, 4, 1.4], [60, -6, 1, 0]], 900, "kiss");
    await wait(800);
  },
  async ecrase(h) {
    face(h, "closed", "cat");
    await anim(part(h, ".cyb-all"), [{ transform: "none" }, { transform: "scale(1.32, .62)", offset: 0.35 }, { transform: "scale(1.32, .62)", offset: 0.55 }, { transform: "scale(.88, 1.16)", offset: 0.75 }, { transform: "scale(1.05, .96)", offset: 0.88 }, { transform: "none" }], { duration: 1400, easing: "ease-in-out" });
    face(h, "happy", "smile");
    emit(h, "♡", [60, 36], [[60, 16, 1.3], [62, 4, 1, 0]], 900, "kiss");
    await wait(700);
  },
  async etoile(h) {
    face(h, "star", "laugh");
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      emit(h, "✦", [60, 58], [[60 + Math.cos(a) * 46, 58 + Math.sin(a) * 46, 1], [60 + Math.cos(a) * 58, 58 + Math.sin(a) * 58, 0.6, 0]], 900, "spark", 250);
    }
    await anim(part(h, ".cyb-all"), [{ transform: "none", transformOrigin: "60px 58px" }, { transform: "rotate(360deg) scale(1.2)", transformOrigin: "60px 58px" }, { transform: "rotate(720deg)", transformOrigin: "60px 58px" }], { duration: 1200, easing: "ease-in-out" });
  },
  async brille(h) {
    face(h, "open", "smile");
    void anim(h.querySelector(".cyb"), [{ opacity: 1 }, { opacity: 0.55 }, { opacity: 1 }], { duration: 1600, easing: "ease-in-out" });
    for (let i = 0; i < 6; i++) emit(h, pick(["✦", "⋆", "✧"]), [rnd(10, 110), rnd(10, 100)], [[rnd(10, 110), rnd(0, 90), 1.2], [rnd(10, 110), rnd(0, 90), 0.4, 0]], 1100, "spark", i * 200);
    await wait(1700);
  },
  async pluie(h) {
    face(h, "closed", "sad");
    for (let i = 0; i < 10; i++) {
      const x = rnd(30, 92);
      emit(h, "", [x, 84], [[x - 2, 104, 1], [x - 3, 116, 1, 0]], 600, "drop", i * 110);
    }
    await wait(1300);
    face(h, "happy", "laugh");
    emit(h, "", [60, 56], [[60, 56, 1.6, 1], [60, 56, 2.2, 0]], 1000, "sun");
    await anim(part(h, ".cyb-all"), [{ transform: "none" }, { transform: "translateY(-8px) scale(1.06)" }, { transform: "none" }], { duration: 800, easing: "ease-out" });
    await wait(300);
  },
};

/** Plays a gesture (once; a second ask while it plays is let go). Never when less motion is asked. */
export async function play(host: HTMLElement, gesture: Gesture): Promise<void> {
  if (host.dataset.busy || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  host.dataset.busy = "1";
  try {
    await ACTS[gesture](host);
  } finally {
    delete host.dataset.busy;
    rest(host);
  }
}

/** Its face for a gesture, still. */
export function pose(host: HTMLElement, gesture: Gesture): void {
  face(host, ...POSE[gesture]);
}
