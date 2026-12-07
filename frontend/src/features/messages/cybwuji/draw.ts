import "./cybwuji.css";
import type { Gesture, Who } from "./codes";

/**
 * (✦) The Cybwuji's drawings and gestures, loaded only when one is shown (Cybwuji.tsx). One vector
 * drawing per character (its body, ears, tail…), the same eyes and mouths for all; coloured by its
 * hue (or the theme's), so it takes the light or dark it lives in. The gestures are short Web
 * Animations on its parts: nothing runs once they end. Each one plays them its own way (W, from
 * the validated mock-up); ACTS are for the ones it has no way of its own for.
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
      '<path class="ln gl cyb-low" d="M44 80 C38 90 38 100 42 106 H78 C82 100 82 90 76 80"/><path class="ln cyb-low" d="M46 106 q4 -5 8 0 M66 106 q4 -5 8 0"/>' +
      '<g class="cyb-ears"><path class="ln gl" d="M38 44 L34 19 L54 33"/><path class="ln gl" d="M82 44 L86 19 L66 33"/></g>',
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
    back: '<g class="cyb-ears"><circle class="ln gl" cx="39" cy="47" r="8.5"/><circle class="ln gl" cx="81" cy="47" r="8.5"/></g>',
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
    `<g class="v v-angry">${both((x) => `<path class="ln" d="M${x - 4} ${y - 2 + (x === l ? -1.6 : 1.6)} L${x + 4} ${y - 2 - (x === l ? -1.6 : 1.6)}"/><circle class="ey" cx="${x}" cy="${y + 1.5}" r="2"/>`)}</g>` +
    `<g class="v v-dots"><circle class="ey dot" cx="${(l + r) / 2 - 9}" cy="${y}" r="2.6"/><circle class="ey dot" cx="${(l + r) / 2}" cy="${y}" r="2.6"/><circle class="ey dot" cx="${(l + r) / 2 + 9}" cy="${y}" r="2.6"/></g>` +
    `</g>`;
}
function mouth(c: Drawing): string {
  const { x, y } = c.mouth;
  return `<g class="cyb-mouth" style="transform-origin:${x}px ${y}px">` +
    `<path class="v v-smile ln" d="M${x - 5} ${y - 1} q5 5 10 0"/>` +
    `<path class="v v-cat ln" d="M${x - 6} ${y - 1} q3 3.4 6 0 q3 3.4 6 0"/>` +
    `<path class="v v-laugh fl" d="M${x - 6.5} ${y - 2} h13 q0 9 -6.5 9 q-6.5 0 -6.5 -9 z"/>` +
    `<ellipse class="v v-o ln gl" cx="${x}" cy="${y + 1}" rx="2.8" ry="3.4"/>` +
    `<path class="v v-kiss ln" d="M${x - 1.5} ${y - 3.5} q4.5 1 0 3.4 q4.5 1 0 3.4"/>` +
    `<path class="v v-flat ln" d="M${x - 4} ${y + 1} h8"/>` +
    `<path class="v v-sad ln" d="M${x - 5} ${y + 3} q5 -5 10 0"/>` +
    `<circle class="v v-snore ln" cx="${x}" cy="${y + 1}" r="1.8"/>` +
    `<path class="v v-chomp ln gl" d="M${x - 6} ${y - 2} q6 10 12 0 z"/>` +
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

/** Its face for a gesture, still (a tile, a pill at rest), when it has none of its own for it (W). */
const POSE: Partial<Record<Gesture, [string, string]>> = {
  coucou: ["happy", "laugh"], bisou: ["closed", "kiss"], rire: ["happy", "laugh"], dodo: ["closed", "snore"], surprise: ["wide", "o"], danse: ["happy", "smile"],
  etoile: ["star", "laugh"],
};
const poseOf = (who: Who, g: Gesture): [string, string] => W[who]?.[g]?.[0] ?? POSE[g] ?? ["open", "smile"];

/** Its head alone, framed (the mark under a message: small, it must stay legible; the validated mock-up's). */
const HEAD: Record<Who, string> = { miko: "28 14 64 68", bulle: "20 20 80 64", mochi: "16 36 88 64", pip: "22 20 76 72", luna: "14 20 84 84", nuage: "12 26 96 60" };

/** Puts a Cybwuji in a host (its drawing and a layer for what it gives off), at rest or posed; {@code head}: its head alone. */
export function mount(host: HTMLElement, who: Who, posed?: Gesture, head = false): void {
  host.dataset.who = who;
  host.style.setProperty("--h", String(CAST[who].hue));
  host.style.setProperty("--blink", `${(-rnd(0, 4.8)).toFixed(2)}s`);
  host.innerHTML = `${head ? svgOf(who).replace('viewBox="0 0 120 120"', `viewBox="${HEAD[who]}"`) : svgOf(who)}<div class="cyb-fx"></div>`;
  if (posed) face(host, ...poseOf(who, posed));
  liven(host);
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
  drive(e.animate([p([from[0], from[1], 0.3, 0]), p(from), ...to.map(p)], { duration: dur, delay, easing: "cubic-bezier(.2,.7,.3,1)", fill: "both" })).finished.then(
    () => e.remove(),
    () => e.remove(),
  );
}
const part = (host: HTMLElement, sel: string) => host.querySelector<SVGElement>(sel);
const parts = (host: HTMLElement, sel: string) => [...host.querySelectorAll<SVGElement>(sel)];
export function face(host: HTMLElement, eyesShape: string, mouthShape: string) {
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
/* ── One clock for all of them, at 30 images a second at most (not the screen's rate) ──
   Their animations (gestures, and the idle life of CSS) are paused and moved on by it; one that is
   cancelled (its host gone, its idle life stopped) is let go. Nothing runs when none is driven. */
const FRAME = 1000 / 30;
const driven = new Set<Animation>();
let last = 0;
let ticking = false;
function tick(now: number) {
  const dt = now - last;
  if (dt >= FRAME - 2) {
    last = now;
    for (const a of driven) {
      if (a.playState === "idle" || a.playState === "finished") {
        driven.delete(a);
        continue;
      }
      const t = Number(a.currentTime ?? 0) + dt;
      const end = a.effect?.getComputedTiming().endTime;
      if (typeof end === "number" && Number.isFinite(end) && t >= end) {
        driven.delete(a);
        a.finish();
      } else a.currentTime = t;
    }
  }
  if (driven.size) requestAnimationFrame(tick);
  else ticking = false;
}
function drive(a: Animation): Animation {
  a.pause();
  driven.add(a);
  if (!ticking) {
    ticking = true;
    last = performance.now();
    requestAnimationFrame(tick);
  }
  return a;
}
/** An animation of mine on the clock (the companion's moves, companion.ts). */
export function clocked(el: Element, kf: Keyframe[], o: KeyframeAnimationOptions): Animation {
  return drive(el.animate(kf, o));
}

/** Its idle life (CSS, while data-live), on the clock too. */
export function liven(host: HTMLElement): void {
  if (!host.hasAttribute("data-live")) return;
  for (const a of host.getAnimations({ subtree: true })) if (!driven.has(a) && a.playState === "running") drive(a);
}

function anim(el: Element | null, kf: Keyframe[], o: KeyframeAnimationOptions): Promise<void> {
  return el ? drive(el.animate(kf, o)).finished.then(() => {}, () => {}) : Promise.resolve();
}

/* ── The gestures, for those with no way of their own (W) ── */
const ACTS: Partial<Record<Gesture, (h: HTMLElement) => Promise<void>>> = {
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
  async danse(h) {
    face(h, "happy", "smile");
    for (let i = 0; i < 4; i++) emit(h, pick(["♪", "♫"]), [i % 2 ? 20 : 100, 50], [[i % 2 ? 8 : 112, 24, 1.2, 1, i % 2 ? -20 : 20], [i % 2 ? 4 : 116, 10, 1, 0]], 1000, "note", i * 420);
    parts(h, ".cyb-arm").forEach((a, i) => void anim(a, [0, -40, 0, -40, 0, -40, 0, -40, 0].map((x) => ({ transform: `rotate(${i ? x : -x}deg)` })), { duration: 1800 }));
    await anim(part(h, ".cyb-all"), [{ transform: "none" }, { transform: "translateX(-5px) rotate(-12deg)" }, { transform: "translateY(-6px)" }, { transform: "translateX(5px) rotate(12deg)" }, { transform: "translateY(-6px)" }, { transform: "translateX(-5px) rotate(-12deg)" }, { transform: "translateY(-6px)" }, { transform: "translateX(5px) rotate(12deg)" }, { transform: "none" }], { duration: 1800, easing: "ease-in-out" });
  },
  async etoile(h) {
    face(h, "star", "laugh");
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      emit(h, "✦", [60, 58], [[60 + Math.cos(a) * 46, 58 + Math.sin(a) * 46, 1], [60 + Math.cos(a) * 58, 58 + Math.sin(a) * 58, 0.6, 0]], 900, "spark", 250);
    }
    await anim(part(h, ".cyb-all"), [{ transform: "none", transformOrigin: "60px 58px" }, { transform: "rotate(360deg) scale(1.2)", transformOrigin: "60px 58px" }, { transform: "rotate(720deg)", transformOrigin: "60px 58px" }], { duration: 1200, easing: "ease-in-out" });
  },
};

/* ── Each one's way (the validated mock-up's, pull request 386): the shared gestures, and its own ──
   Its distances and sizes are the mock-up's, drawn 170 px wide (M): bit() scales them to the host. */
const M = 170;
/** A point of the drawing (0–120), in the mock-up's units. */
const C = (x: number, y: number): [number, number] => [(x * M) / 120, (y * M) / 120];
type MPt = [number, number, number?, number?, number?];

/** Its little drawings (their colour: the text's, so its hue; sizes in the mock-up's px, as em of 16). */
const em = (px: number) => `${px / 16}em`;
const svg = (w: number, h: number, box: string, inner: string) => `<svg width="${em(w)}" height="${em(h)}" viewBox="${box}" aria-hidden="true">${inner}</svg>`;
const SVGI = {
  heart: () => svg(18, 18, "0 0 24 24", '<path d="M12 20s-7-4.6-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.4-7 10-7 10z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>'),
  drop: () => svg(12, 16, "0 0 12 16", '<path d="M6 1C6 1 1 7.5 1 10.5a5 5 0 0 0 10 0C11 7.5 6 1 6 1z" fill="none" stroke="currentColor" stroke-width="1.8"/>'),
  flake: () => svg(14, 14, "0 0 24 24", '<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  bolt: () => svg(26, 38, "0 0 26 38", '<path d="M15 1L3 21h9l-3 16 14-22h-9l4-14z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>'),
  paw: () => svg(20, 20, "0 0 24 24", '<g fill="none" stroke="currentColor" stroke-width="2"><ellipse cx="12" cy="16" rx="5" ry="4"/><circle cx="5.5" cy="10" r="2"/><circle cx="9.5" cy="6" r="2"/><circle cx="14.5" cy="6" r="2"/><circle cx="18.5" cy="10" r="2"/></g>'),
  scratch: () => svg(40, 40, "0 0 40 40", '<path d="M8 6 L18 34 M17 4 L27 32 M26 6 L34 28" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>'),
  ring: () => svg(60, 60, "0 0 60 60", '<circle cx="30" cy="30" r="26" fill="none" stroke="currentColor" stroke-width="2"/>'),
  sun: () => svg(34, 34, "0 0 34 34", '<circle cx="17" cy="17" r="7" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M17 2v5M17 27v5M2 17h5M27 17h5M6.4 6.4l3.5 3.5M24.1 24.1l3.5 3.5M6.4 27.6l3.5-3.5M24.1 9.9l3.5-3.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'),
  rainbow: () => svg(90, 48, "0 0 90 48", [4, 10, 16, 22].map((r, i) => `<path class="arc-${i + 1}" d="M${8 + r - 4} 46 A${37 - r} ${37 - r} 0 0 1 ${82 - r + 4} 46" fill="none" stroke-width="4" stroke-linecap="round"/>`).join("")),
  eclipse: () => svg(80, 80, "0 0 80 80", '<circle class="eclipse" cx="40" cy="40" r="34" stroke="currentColor" stroke-width="1.6"/>'),
  halo: () => svg(160, 160, "0 0 160 160", '<circle cx="80" cy="80" r="60" fill="currentColor" fill-opacity=".14"/>'),
};

/**
 * What it gives off, the mock-up's way: text (as text) or one of its drawings above (`{ svg }`),
 * along points in the mock-up's units [x, y, scale, opacity, rotation].
 */
function bit(h: HTMLElement, what: string | { svg: string }, pts: MPt[], dur = 1200, cls = "glow", delay = 0, size = 16): Promise<void> {
  const fx = h.querySelector<HTMLElement>(".cyb-fx");
  if (!fx) return Promise.resolve();
  const k = (h.offsetWidth || 96) / M;
  const e = document.createElement("span");
  e.className = `cyb-bit ${cls}`;
  if (typeof what === "string") e.textContent = what;
  else e.innerHTML = what.svg; // (only the drawings above: never anything received)
  e.style.fontSize = `${size * Math.min(1, k * 1.6)}px`; // (a little bigger than the drawing on a small tile, to be seen)
  fx.appendChild(e);
  const kf = pts.map(([x, y, sc = 1, o = 1, r = 0]) => ({ transform: `translate(${x * k}px, ${y * k}px) translate(-50%, -50%) rotate(${r}deg) scale(${sc})`, opacity: o }));
  return drive(e.animate(kf, { duration: dur, delay, easing: "cubic-bezier(.2,.7,.3,1)", fill: "both" })).finished.then(
    () => e.remove(),
    () => e.remove(),
  );
}
const I = (k: keyof typeof SVGI) => ({ svg: SVGI[k]() });
const all = (h: HTMLElement) => part(h, ".cyb-all");
const body = (h: HTMLElement) => part(h, ".cyb-breath");

type Act = (h: HTMLElement) => Promise<void>;
/** The gestures all of them make (codes.ts, SHARED): each must have its own way of them. */
type Shared = "coucou" | "bisou" | "rire" | "surprise" | "dodo" | "danse";
/** Each one's way with a gesture: its face (still), and how it plays it. */
const W: Record<Who, Record<Shared, [[string, string], Act]> & Partial<Record<Gesture, [[string, string], Act]>>> = {
  miko: {
    bisou: [["happy", "kiss"], async (h) => {
      face(h, "happy", "kiss");
      const [x, y] = C(74, 64);
      void anim(part(h, ".cyb-arm-r"), [{ transform: "rotate(0)" }, { transform: "rotate(-70deg)" }, { transform: "rotate(-60deg)" }, { transform: "rotate(0)" }], { duration: 900 });
      await bit(h, I("paw"), [[x, y, 0.4, 0], [x + 30, y - 30, 1.1, 1, -10], [x + 64, y - 66, 0.8, 0, 12]], 1100);
    }],
    rire: [["happy", "laugh"], async (h) => {
      face(h, "happy", "laugh");
      await anim(all(h), [{ transform: "rotate(0)" }, { transform: "rotate(-90deg) translateX(-6px)" }, { transform: "rotate(-200deg) translateY(-4px)" }, { transform: "rotate(-360deg)" }], { duration: 1100, easing: "ease-in-out" });
    }],
    surprise: [["wide", "o"], async (h) => {
      face(h, "wide", "o");
      void anim(part(h, ".cyb-ears"), [{ transform: "translateY(0)" }, { transform: "translateY(-5px)" }, { transform: "translateY(0)" }], { duration: 700 });
      const [x, y] = C(60, 26);
      for (const dx of [-26, 0, 26]) void bit(h, "|", [[x + dx * 0.5, y + 4, 0.6, 0], [x + dx, y - 14, 1.2, 1], [x + dx * 1.2, y - 22, 1, 0]], 600, "glow", 0, 18);
      await anim(body(h), [{ transform: "scale(1)" }, { transform: "scale(.9,1.18) translateY(-8px)" }, { transform: "scale(1)" }], { duration: 750, easing: "cubic-bezier(.3,1.6,.5,1)" });
    }],
    dodo: [["closed", "cat"], async (h) => {
      face(h, "closed", "cat");
      const [x, y] = C(84, 40);
      for (let i = 0; i < 3; i++) void bit(h, i % 2 ? "Z" : "z", [[x, y, 0.6, 0], [x + 14 + i * 5, y - 26 - i * 6, 1 + i * 0.25, 1], [x + 22 + i * 6, y - 44 - i * 8, 1.2, 0]], 1400, "glow", i * 450);
      await anim(all(h), [{ transform: "scale(1)" }, { transform: "scale(1.12,.8) translateY(6px)" }, { transform: "scale(1.12,.8) translateY(6px)", offset: 0.85 }, { transform: "scale(1)" }], { duration: 2200 });
    }],
    chasse: [["wide", "cat"], async (h) => {
      face(h, "wide", "cat");
      void anim(part(h, ".cyb-tail"), [{ transform: "rotate(0)" }, { transform: "rotate(30deg)" }, { transform: "rotate(-20deg)" }, { transform: "rotate(0)" }], { duration: 350, iterations: 4 });
      await anim(all(h), [{ transform: "rotate(0)" }, { transform: "rotate(360deg)" }, { transform: "rotate(720deg)" }], { duration: 1400, easing: "ease-in-out" });
      face(h, "happy", "cat");
      await wait(300);
    }],
    griffe: [["angry", "flat"], async (h) => {
      face(h, "angry", "flat");
      void anim(part(h, ".cyb-arm-r"), [{ transform: "rotate(0)" }, { transform: "rotate(-110deg)" }, { transform: "rotate(10deg)" }, { transform: "rotate(0)" }], { duration: 600 });
      const [x, y] = C(96, 70);
      await bit(h, I("scratch"), [[x, y, 0.5, 0, -10], [x + 4, y, 1.2, 1, -10], [x + 4, y, 1.2, 1, -10], [x + 4, y + 4, 1, 0, -10]], 1000);
    }],
    ronronne: [["closed", "cat"], async (h) => {
      face(h, "closed", "cat");
      const [x, y] = C(60, 70);
      for (let i = 0; i < 3; i++) void bit(h, I("ring"), [[x, y, 0.4, 0.9], [x, y, 1.6, 0]], 900, "glow", i * 300);
      await anim(body(h), Array.from({ length: 13 }, (_, i) => ({ transform: `translateX(${i % 2 ? 0.8 : -0.8}px)` })), { duration: 1300 });
    }],
    coucou: [["wink", "cat"], async (h) => { // (ears up, a paw, a tilt of the head)
      face(h, "wink", "cat");
      void anim(part(h, ".cyb-ears"), [{ transform: "translateY(0)" }, { transform: "translateY(-4px)" }, { transform: "translateY(0)" }], { duration: 320, iterations: 2 });
      void anim(all(h), [{ transform: "rotate(0)" }, { transform: "rotate(-7deg)" }, { transform: "rotate(-7deg)", offset: 0.75 }, { transform: "rotate(0)" }], { duration: 1200, easing: "ease-in-out" });
      await anim(part(h, ".cyb-arm-l"), [0, 70, 35, 70, 35, 0].map((a) => ({ transform: `rotate(${a}deg)` })), { duration: 1200, easing: "ease-in-out" });
    }],
    danse: [["happy", "cat"], async (h) => { // (it sways its hips, the tail keeps the beat)
      face(h, "happy", "cat");
      void anim(part(h, ".cyb-tail"), [{ transform: "rotate(-18deg)" }, { transform: "rotate(26deg)" }, { transform: "rotate(-18deg)" }], { duration: 450, iterations: 4 });
      const [x, y] = C(96, 80);
      for (let i = 0; i < 3; i++) void bit(h, "♪", [[x, y, 0.5, 0], [x + 12, y - 24, 1, 1, 14], [x + 18, y - 42, 0.8, 0, 20]], 900, "glow", i * 600, 14);
      await anim(all(h), [0, 1, 0, 1, 0, 1, 0, 1, 0].map((i, k) => ({ transform: k === 0 || k === 8 ? "none" : `translateX(${i ? 6 : -6}px) rotate(${i ? 8 : -8}deg)` })), { duration: 1800, easing: "ease-in-out" });
    }],
  },
  bulle: {
    bisou: [["happy", "kiss"], async (h) => {
      face(h, "happy", "kiss");
      const [x, y] = C(60, 34);
      await bit(h, "♡", [[x, y, 0.3, 0], [x, y - 22, 1.4, 1], [x + 10, y - 40, 1.1, 0]], 1000, "glow", 0, 26);
    }],
    rire: [["happy", "laugh"], async (h) => {
      face(h, "happy", "laugh");
      const [x, y] = C(60, 30);
      void anim(body(h), [{ transform: "scale(1)" }, { transform: "scale(1.06,.94)" }, { transform: "scale(.96,1.05)" }, { transform: "scale(1)" }], { duration: 300, iterations: 3 });
      void bit(h, "HA", [[x - 10, y, 0.5, 0], [x - 26, y - 26, 1.2, 1, -12], [x - 36, y - 40, 1, 0, -16]], 1000, "glow", 0, 15);
      await bit(h, "HA", [[x + 10, y, 0.5, 0], [x + 28, y - 30, 1.3, 1, 10], [x + 36, y - 46, 1, 0, 14]], 1000, "glow", 260, 18);
    }],
    surprise: [["wide", "o"], async (h) => {
      face(h, "wide", "o");
      const [x, y] = C(60, 24);
      void anim(body(h), [{ transform: "scale(1)" }, { transform: "scale(1.15)" }, { transform: "scale(1)" }], { duration: 500, easing: "cubic-bezier(.3,1.8,.5,1)" });
      await bit(h, "?!", [[x, y, 0.2, 0], [x, y - 22, 1.6, 1], [x, y - 26, 1.5, 1], [x, y - 30, 1.3, 0]], 1100, "glow", 0, 22);
    }],
    dodo: [["closed", "flat"], async (h) => {
      face(h, "closed", "flat");
      const [x, y] = C(60, 26);
      for (let i = 0; i < 3; i++) void bit(h, "•", [[x - 14 + i * 14, y, 0.4, 0], [x - 14 + i * 14, y - 6, 1.4, 1], [x - 14 + i * 14, y - 6, 1.4, 1], [x - 14 + i * 14, y - 10, 1, 0]], 1600, "glow", i * 300, 22);
      await anim(all(h), [{ transform: "rotate(0)" }, { transform: "rotate(-8deg) translateY(3px)" }, { transform: "rotate(-8deg) translateY(3px)", offset: 0.8 }, { transform: "rotate(0)" }], { duration: 2200 });
    }],
    ecrit: [["dots", "flat"], async (h) => {
      face(h, "open", "flat");
      const [x, y] = C(60, 52);
      for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) void bit(h, "•", [[x - 14 + i * 14, y, 1, 0.3], [x - 14 + i * 14, y - 5, 1.3, 1], [x - 14 + i * 14, y, 1, 0.3]], 600, "glow", r * 700 + i * 160, 24);
      await anim(part(h, ".cyb-arm-l"), [{ transform: "rotate(0)" }, { transform: "rotate(18deg)" }, { transform: "rotate(0)" }], { duration: 200, iterations: 7 });
      face(h, "happy", "smile");
      await wait(300);
    }],
    crie: [["angry", "laugh"], async (h) => {
      face(h, "angry", "laugh");
      const [x, y] = C(60, 52);
      for (const a of [-60, -20, 20, 60, 160, 200]) {
        const r = (a * Math.PI) / 180;
        void bit(h, "—", [[x + Math.cos(r) * 46, y + Math.sin(r) * 40, 0.8, 0, a], [x + Math.cos(r) * 66, y + Math.sin(r) * 56, 1.2, 1, a], [x + Math.cos(r) * 76, y + Math.sin(r) * 64, 1, 0, a]], 700);
      }
      await anim(body(h), [{ transform: "scale(1)" }, { transform: "scale(1.35)" }, { transform: "scale(1.3) rotate(2deg)" }, { transform: "scale(1)" }], { duration: 900, easing: "cubic-bezier(.3,1.5,.5,1)" });
    }],
    coucou: [["happy", "smile"], async (h) => {
      face(h, "happy", "smile");
      const [x, y] = C(104, 40);
      void bit(h, "!", [[x, y, 0.3, 0], [x + 6, y - 14, 1.4, 1], [x + 8, y - 22, 1, 0]], 900, "glow", 0, 22);
      await anim(part(h, ".cyb-arm-r"), [{ transform: "rotate(0)" }, { transform: "rotate(-40deg)" }, { transform: "rotate(10deg)" }, { transform: "rotate(-40deg)" }, { transform: "rotate(0)" }], { duration: 1000 });
    }],
    danse: [["star", "laugh"], async (h) => { // (it sings: the notes come out of it, one by one, on the beat)
      face(h, "star", "laugh");
      const [x, y] = C(60, 50);
      for (let i = 0; i < 4; i++) void bit(h, i % 2 ? "♫" : "♪", [[x, y, 0.4, 0], [x + (i % 2 ? 14 : -14), y - 40, 1.2, 1, i % 2 ? 12 : -12], [x + (i % 2 ? 22 : -22), y - 60, 0.9, 0]], 900, "glow", i * 400, 16);
      parts(h, ".cyb-arm").forEach((a, i) => void anim(a, [0, 30, 0].map((d) => ({ transform: `rotate(${i ? -d : d}deg)` })), { duration: 400, iterations: 4, delay: i * 200 }));
      await anim(body(h), [{ transform: "scale(1)" }, { transform: "scale(1.08,.92)" }, { transform: "scale(.95,1.06)" }, { transform: "scale(1)" }], { duration: 400, iterations: 4 });
    }],
  },
  mochi: {
    bisou: [["happy", "kiss"], async (h) => {
      face(h, "happy", "kiss");
      void anim(body(h), [{ transform: "scale(1)" }, { transform: "scale(1.08,.9)" }, { transform: "scale(.94,1.08) translateY(-6px)" }, { transform: "scale(1)" }], { duration: 800 });
      const [x, y] = C(60, 60);
      await bit(h, I("heart"), [[x, y, 0.3, 0], [x, y - 40, 1.6, 1], [x, y - 70, 1.1, 0]], 1200);
    }],
    rire: [["happy", "laugh"], async (h) => {
      face(h, "happy", "laugh");
      await anim(all(h), [{ transform: "translateY(0) scale(1)" }, { transform: "translateY(-26px) scale(.92,1.1)" }, { transform: "translateY(0) scale(1.3,.7)" }, { transform: "translateY(-14px) scale(.96,1.05)" }, { transform: "translateY(0) scale(1.18,.84)" }, { transform: "translateY(0) scale(1)" }], { duration: 1200, easing: "ease-in-out" });
    }],
    surprise: [["wide", "o"], async (h) => {
      face(h, "wide", "o");
      await anim(body(h), [{ transform: "scale(1)" }, { transform: "scale(.75,1.4)" }, { transform: "scale(.8,1.35)", offset: 0.6 }, { transform: "scale(1)" }], { duration: 1000, easing: "cubic-bezier(.3,1.5,.5,1)" });
    }],
    dodo: [["closed", "flat"], async (h) => {
      face(h, "closed", "flat");
      const [x, y] = C(84, 52);
      for (let i = 0; i < 3; i++) void bit(h, "z", [[x, y, 0.6, 0], [x + 16, y - 28 - i * 6, 1.2, 1], [x + 24, y - 44, 1, 0]], 1300, "glow", i * 450);
      await anim(body(h), [{ transform: "scale(1)" }, { transform: "scale(1.3,.62)" }, { transform: "scale(1.32,.6)", offset: 0.85 }, { transform: "scale(1)" }], { duration: 2400, easing: "ease-in-out" });
    }],
    ecrase: [["closed", "cat"], async (h) => {
      face(h, "closed", "cat");
      await anim(all(h), [{ transform: "translateY(-40px)" }, { transform: "translateY(0) scale(1.5,.45)" }, { transform: "scale(1.45,.5)", offset: 0.7 }, { transform: "scale(1)" }], { duration: 1200, easing: "cubic-bezier(.5,0,.5,1)" });
    }],
    miam: [["happy", "chomp"], async (h) => {
      face(h, "happy", "chomp");
      const [x, y] = C(60, 84);
      for (let i = 0; i < 6; i++) void bit(h, "•", [[x, y, 0.6, 1], [x + rnd(-30, 30), y + rnd(10, 30), 0.4, 0]], 700, "glow", i * 120, 10);
      await anim(part(h, ".cyb-mouth"), [{ transform: "scaleY(1)" }, { transform: "scaleY(.4)" }, { transform: "scaleY(1)" }], { duration: 220, iterations: 5 });
      face(h, "happy", "smile");
      await wait(250);
    }],
    calin: [["happy", "smile"], async (h) => {
      face(h, "happy", "smile");
      void anim(part(h, ".cyb-arm-l"), [{ transform: "rotate(0)" }, { transform: "rotate(-50deg)" }, { transform: "rotate(-50deg)" }, { transform: "rotate(0)" }], { duration: 1500 });
      void anim(part(h, ".cyb-arm-r"), [{ transform: "rotate(0)" }, { transform: "rotate(50deg)" }, { transform: "rotate(50deg)" }, { transform: "rotate(0)" }], { duration: 1500 });
      const [x, y] = C(60, 40);
      void bit(h, I("heart"), [[x, y, 0.4, 0], [x, y - 20, 1.3, 1], [x, y - 20, 1.3, 1], [x, y - 30, 1, 0]], 1500);
      await anim(body(h), [{ transform: "scale(1)" }, { transform: "scale(1.25,.85)" }, { transform: "scale(1.25,.85)" }, { transform: "scale(1)" }], { duration: 1500 });
    }],
    coucou: [["open", "laugh"], async (h) => { // (a little hop, both arms up, a puff of dust)
      face(h, "open", "laugh");
      void anim(part(h, ".cyb-arm-l"), [{ transform: "rotate(0)" }, { transform: "rotate(40deg)" }, { transform: "rotate(40deg)" }, { transform: "rotate(0)" }], { duration: 900 });
      void anim(part(h, ".cyb-arm-r"), [{ transform: "rotate(0)" }, { transform: "rotate(-40deg)" }, { transform: "rotate(-40deg)" }, { transform: "rotate(0)" }], { duration: 900 });
      const [x, y] = C(60, 108);
      for (const dx of [-30, 30]) void bit(h, "•", [[x + dx * 0.4, y, 0.5, 0.9], [x + dx, y - 6, 1.2, 0]], 500, "glow", 520, 10);
      await anim(all(h), [{ transform: "none" }, { transform: "scale(1.12,.86)", offset: 0.2 }, { transform: "translateY(-18px) scale(.94,1.08)", offset: 0.5 }, { transform: "scale(1.1,.9)", offset: 0.62 }, { transform: "none" }], { duration: 900, easing: "ease-out" });
    }],
    danse: [["happy", "laugh"], async (h) => { // (a jelly: it wobbles from side to side)
      face(h, "happy", "laugh");
      parts(h, ".cyb-arm").forEach((a, i) => void anim(a, [0, 35, 0].map((d) => ({ transform: `rotate(${i ? -d : d}deg)` })), { duration: 450, iterations: 4, delay: i * 225 }));
      const [x, y] = C(60, 40);
      for (let i = 0; i < 3; i++) void bit(h, "♪", [[x, y, 0.4, 0], [x + (i % 2 ? 30 : -30), y - 26, 1.1, 1], [x + (i % 2 ? 40 : -40), y - 40, 0.8, 0]], 900, "glow", i * 600, 14);
      await anim(body(h), [0, 1, 0, 1, 0, 1, 0, 1, 0].map((i, k) => ({ transform: k === 0 || k === 8 ? "none" : `skewX(${i ? 10 : -10}deg) scale(${i ? "1.06,.94" : ".96,1.04"})` })), { duration: 1800, easing: "ease-in-out" });
    }],
  },
  pip: {
    bisou: [["happy", "kiss"], async (h) => { // (a shooting star)
      face(h, "happy", "kiss");
      const [x, y] = C(60, 56);
      for (let i = 0; i < 6; i++) void bit(h, "✦", [[x, y, 0.5, 0], [x + 30 + i * 9, y - 30 - i * 7, 0.8, 1], [x + 50 + i * 10, y - 50 - i * 8, 0.3, 0]], 900, "glow", i * 60, 12);
      await anim(all(h), [{ transform: "translate(0,0)" }, { transform: "translate(34px,-34px) scale(.8) rotate(30deg)" }, { transform: "translate(0,0)" }], { duration: 1000, easing: "cubic-bezier(.5,0,.3,1)" });
    }],
    rire: [["happy", "laugh"], async (h) => {
      face(h, "happy", "laugh");
      await anim(all(h), [{ transform: "rotate(0)" }, { transform: "rotate(144deg)" }, { transform: "rotate(288deg)" }, { transform: "rotate(360deg)" }], { duration: 1000, easing: "ease-in-out" });
    }],
    surprise: [["wide", "o"], async (h) => { // (a flash)
      face(h, "wide", "o");
      const [x, y] = C(60, 56);
      for (let a = 0; a < 360; a += 45) {
        const r = (a * Math.PI) / 180;
        void bit(h, "|", [[x + Math.cos(r) * 30, y + Math.sin(r) * 30, 0.5, 0, a + 90], [x + Math.cos(r) * 52, y + Math.sin(r) * 52, 1.3, 1, a + 90], [x + Math.cos(r) * 62, y + Math.sin(r) * 62, 1, 0, a + 90]], 600);
      }
      await anim(body(h), [{ opacity: 1 }, { opacity: 0.3 }, { opacity: 1 }, { opacity: 0.4 }, { opacity: 1 }], { duration: 700 });
    }],
    dodo: [["closed", "flat"], async (h) => { // (it goes out)
      face(h, "closed", "flat");
      await anim(all(h), [{ opacity: 1 }, { opacity: 0.35, transform: "scale(.92)" }, { opacity: 0.35, transform: "scale(.92)", offset: 0.8 }, { opacity: 1 }], { duration: 2200 });
    }],
    voeu: [["closed", "smile"], async (h) => {
      face(h, "closed", "smile");
      const [x, y] = C(60, 30);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        void bit(h, "✧", [[x, y + 30, 0.3, 0], [x + Math.cos(a) * 50, y + 30 + Math.sin(a) * 50, 1, 1], [x + Math.cos(a) * 60, y + Math.sin(a) * 60 - 20, 0.4, 0]], 1500, "glow", i * 70, 13);
      }
      await anim(all(h), [{ transform: "translateY(0)" }, { transform: "translateY(-12px) scale(1.06)" }, { transform: "translateY(0)" }], { duration: 1500 });
      face(h, "star", "smile");
      await wait(500);
    }],
    artifice: [["star", "o"], async (h) => {
      face(h, "star", "laugh");
      const [x, y] = C(60, 0);
      await bit(h, "•", [[x, y + 60, 0.6, 1], [x, y - 20, 1, 1]], 500, "glow", 0, 10);
      await Promise.all(Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2;
        return bit(h, "✦", [[x, y - 20, 0.4, 1], [x + Math.cos(a) * 60, y - 20 + Math.sin(a) * 60, 1, 1], [x + Math.cos(a) * 70, y + Math.sin(a) * 70, 0.3, 0]], 1100, `fire lite fire-${(i % 4) + 1}`, 0, 13);
      }));
    }],
    coucou: [["wink", "smile"], async (h) => { // (a bow of its top point, a twinkle)
      face(h, "wink", "smile");
      const [x, y] = C(60, 20);
      void bit(h, "✧", [[x, y, 0.3, 0], [x + 4, y - 8, 1.4, 1, 30], [x + 6, y - 12, 0.6, 0, 60]], 900, "glow", 300, 16);
      await anim(all(h), [{ transform: "rotate(0)" }, { transform: "rotate(-20deg) translateX(-4px)" }, { transform: "rotate(-20deg) translateX(-4px)", offset: 0.6 }, { transform: "rotate(0)" }], { duration: 1100, easing: "ease-in-out" });
    }],
    danse: [["star", "smile"], async (h) => { // (a pendulum, leaving a trail of little stars)
      face(h, "star", "smile");
      for (let i = 0; i < 4; i++) {
        const [x, y] = C(i % 2 ? 84 : 36, 60);
        void bit(h, "✦", [[x, y, 0.6, 1], [x + (i % 2 ? 10 : -10), y + 10, 0.3, 0]], 600, "glow", 300 + i * 450, 10);
      }
      await anim(all(h), [0, 1, 0, 1, 0].map((i, k) => ({ transform: k === 0 || k === 4 ? "none" : `translateX(${i ? 12 : -12}px) rotate(${i ? 24 : -24}deg)` })), { duration: 1800, easing: "ease-in-out" });
    }],
  },
  luna: {
    bisou: [["happy", "kiss"], async (h) => {
      face(h, "happy", "kiss");
      const [x, y] = C(40, 74);
      await bit(h, I("heart"), [[x, y, 0.3, 0], [x - 20, y - 40, 1.2, 1], [x - 30, y - 70, 0.9, 0]], 1300);
    }],
    rire: [["happy", "smile"], async (h) => { // (softly)
      face(h, "happy", "smile");
      await anim(all(h), [{ transform: "rotate(0)" }, { transform: "rotate(-14deg)" }, { transform: "rotate(10deg)" }, { transform: "rotate(-8deg)" }, { transform: "rotate(0)" }], { duration: 1300, easing: "ease-in-out" });
    }],
    surprise: [["wide", "o"], async (h) => { // (an eclipse)
      face(h, "wide", "o");
      const [x, y] = C(62, 60);
      await bit(h, I("eclipse"), [[x - 90, y, 1, 0], [x - 10, y, 1, 0.95], [x + 10, y, 1, 0.95], [x + 90, y, 1, 0]], 1500);
    }],
    dodo: [["closed", "smile"], async (h) => { // (a lullaby)
      face(h, "closed", "smile");
      const [x, y] = C(70, 40);
      for (let i = 0; i < 5; i++) void bit(h, i % 2 ? "♪" : "✧", [[x, y, 0.5, 0], [x + rnd(-30, 40), y - 30 - i * 8, 1.1, 1], [x + rnd(-40, 50), y - 60, 0.8, 0]], 1600, "glow", i * 300);
      void anim(part(h, ".cyb-hang"), [{ transform: "rotate(-16deg)" }, { transform: "rotate(16deg)" }, { transform: "rotate(-16deg)" }], { duration: 1200, iterations: 2 });
      await anim(all(h), [{ transform: "rotate(-6deg)" }, { transform: "rotate(6deg)" }, { transform: "rotate(-6deg)" }], { duration: 1200, iterations: 2, easing: "ease-in-out" });
    }],
    brille: [["happy", "smile"], async (h) => {
      face(h, "happy", "smile");
      const [x, y] = C(62, 60);
      void bit(h, I("halo"), [[x, y, 0.6, 0], [x, y, 1.2, 1], [x, y, 1.4, 0]], 1600);
      await anim(body(h), [{ transform: "scale(1)" }, { transform: "scale(1.08)" }, { transform: "scale(1)" }], { duration: 1600, easing: "ease-in-out" });
    }],
    phases: [["closed", "o"], async (h) => {
      face(h, "closed", "smile");
      await anim(body(h), [{ transform: "scaleX(1)" }, { transform: "scaleX(.25)" }, { transform: "scaleX(-1)" }, { transform: "scaleX(.25)" }, { transform: "scaleX(1)" }], { duration: 1800, easing: "ease-in-out" });
    }],
    nuit: [["star", "smile"], async (h) => {
      face(h, "closed", "smile");
      await Promise.all(Array.from({ length: 12 }, (_, i) => {
        const x = rnd(M * 0.1, M * 0.9), y = rnd(M * 0.08, M * 0.55); // (within it: never on the tiles beside)
        return bit(h, i % 3 ? "✦" : "·", [[x, y, 0.2, 0], [x, y, 1, 1], [x, y, 1, 1], [x, y, 0.2, 0]], 1800, "glow lite", i * 90, rnd(8, 13));
      }));
    }],
    coucou: [["open", "smile"], async (h) => { // (it opens its eyes, and its little star waves for it)
      face(h, "open", "smile");
      const [x, y] = C(82, 46);
      void bit(h, "✧", [[x, y, 0.3, 0], [x + 8, y + 4, 1.2, 1], [x + 14, y + 8, 0.6, 0]], 900, "glow", 400, 13);
      void anim(all(h), [{ transform: "rotate(0)" }, { transform: "rotate(6deg)" }, { transform: "rotate(6deg)", offset: 0.75 }, { transform: "rotate(0)" }], { duration: 1300, easing: "ease-in-out" });
      await anim(part(h, ".cyb-hang"), [0, -34, 30, -34, 30, 0].map((a) => ({ transform: `rotate(${a}deg)` })), { duration: 1300, easing: "ease-in-out" });
    }],
    danse: [["closed", "smile"], async (h) => { // (a slow waltz, in a little circle)
      face(h, "closed", "smile");
      const [x, y] = C(70, 30);
      for (let i = 0; i < 3; i++) void bit(h, "♫", [[x, y, 0.5, 0], [x + 10 + i * 6, y - 20, 1, 1, -10], [x + 16 + i * 8, y - 34, 0.8, 0, -16]], 1200, "glow", i * 650, 13);
      void anim(part(h, ".cyb-hang"), [{ transform: "rotate(14deg)" }, { transform: "rotate(-14deg)" }, { transform: "rotate(14deg)" }], { duration: 1000, iterations: 2, easing: "ease-in-out" });
      await anim(all(h), [{ transform: "translate(0,0) rotate(0)" }, { transform: "translate(6px,-5px) rotate(5deg)" }, { transform: "translate(0,-10px) rotate(0)" }, { transform: "translate(-6px,-5px) rotate(-5deg)" }, { transform: "translate(0,0) rotate(0)" }], { duration: 1000, iterations: 2, easing: "ease-in-out" });
    }],
  },
  nuage: {
    bisou: [["happy", "smile"], async (h) => { // (a rainbow)
      face(h, "happy", "smile");
      const [x, y] = C(60, 30);
      await bit(h, I("rainbow"), [[x, y, 0.4, 0], [x, y - 10, 1.2, 1], [x, y - 10, 1.2, 1], [x, y - 14, 1.1, 0]], 1600, "");
    }],
    rire: [["happy", "laugh"], async (h) => {
      face(h, "happy", "laugh");
      await anim(body(h), [{ transform: "scale(1)" }, { transform: "scale(1.1,.92)" }, { transform: "scale(.95,1.06)" }, { transform: "scale(1.06,.95)" }, { transform: "scale(1)" }], { duration: 900 });
    }],
    surprise: [["wide", "o"], async (h) => { // (a flash of lightning)
      face(h, "wide", "o");
      const [x, y] = C(64, 96);
      const [cx, cy] = C(60, 58);
      void bit(h, I("halo"), [[cx, cy, 0.8, 0], [cx, cy, 0.9, 1], [cx, cy, 1, 0]], 400, "flash"); // (a flash: a still layer, only its opacity)
      await bit(h, I("bolt"), [[x, y, 0.6, 0], [x, y + 14, 1.3, 1], [x, y + 16, 1.3, 1], [x, y + 18, 1.2, 0]], 800);
    }],
    dodo: [["closed", "flat"], async (h) => { // (a mist)
      face(h, "closed", "flat");
      const [x, y] = C(60, 60);
      for (let i = 0; i < 4; i++) void bit(h, "~", [[x - 30 + i * 18, y + 20, 0.8, 0], [x - 40 + i * 22, y - 10, 1.6, 0.8], [x - 50 + i * 26, y - 30, 2, 0]], 1800, "glow", i * 250, 22);
      await anim(all(h), [{ opacity: 1 }, { opacity: 0.55, transform: "translateY(4px)" }, { opacity: 0.55, transform: "translateY(4px)", offset: 0.8 }, { opacity: 1 }], { duration: 2200 });
    }],
    pluie: [["closed", "sad"], async (h) => {
      face(h, "closed", "sad");
      const [x, y] = C(60, 84);
      await Promise.all(Array.from({ length: 9 }, (_, i) => {
        const dx = rnd(-34, 34);
        return bit(h, I("drop"), [[x + dx, y, 0.8, 0], [x + dx, y + 10, 1, 1], [x + dx, y + 60, 1, 0]], 900, "glow", i * 160);
      }));
    }],
    soleil: [["happy", "smile"], async (h) => {
      face(h, "happy", "smile");
      const [x, y] = C(92, 34);
      void bit(h, I("sun"), [[x - 20, y + 20, 0.4, 0], [x, y, 1.2, 1, 40], [x, y, 1.2, 1, 120], [x - 10, y + 10, 0.6, 0, 160]], 1800, "sunny");
      await anim(all(h), [{ transform: "translateX(0)" }, { transform: "translateX(-14px)" }, { transform: "translateX(-14px)" }, { transform: "translateX(0)" }], { duration: 1800 });
    }],
    neige: [["happy", "o"], async (h) => {
      face(h, "happy", "o");
      const [x, y] = C(60, 84);
      await Promise.all(Array.from({ length: 10 }, (_, i) => {
        const dx = rnd(-36, 36);
        return bit(h, I("flake"), [[x + dx, y, 0.6, 0, 0], [x + dx + 6, y + 20, 1, 1, 90], [x + dx - 6, y + 60, 0.8, 0, 200]], 1600, "glow", i * 150);
      }));
    }],
    orage: [["angry", "sad"], async (h) => {
      face(h, "angry", "sad");
      const [x, y] = C(60, 96);
      void anim(body(h), Array.from({ length: 9 }, (_, i) => ({ transform: `translateX(${i % 2 ? 3 : -3}px)` })), { duration: 1000 });
      const [cx, cy] = C(60, 58);
      for (const d of [100, 500]) void bit(h, I("halo"), [[cx, cy, 0.8, 0], [cx, cy, 0.9, 1], [cx, cy, 1, 0]], 300, "flash", d); // (the flashes)
      void bit(h, I("bolt"), [[x - 18, y, 0.6, 0], [x - 18, y + 14, 1.1, 1], [x - 18, y + 16, 1.1, 0]], 500, "glow", 100);
      await bit(h, I("bolt"), [[x + 16, y, 0.6, 0], [x + 16, y + 16, 1.2, 1], [x + 16, y + 18, 1.2, 0]], 600, "glow", 500);
    }],
    coucou: [["wink", "laugh"], async (h) => { // (it leans in and blows a little puff)
      face(h, "wink", "laugh");
      const [x, y] = C(104, 62);
      for (let i = 0; i < 2; i++) void bit(h, "~", [[x - 6, y, 0.6, 0], [x + 8, y - 4, 1.3, 0.9], [x + 20, y - 8, 1.6, 0]], 900, "glow", 300 + i * 300, 18);
      await anim(all(h), [{ transform: "none" }, { transform: "translateX(5px) rotate(6deg)" }, { transform: "translateX(-2px) rotate(-3deg)" }, { transform: "translateX(5px) rotate(6deg)" }, { transform: "none" }], { duration: 1300, easing: "ease-in-out" });
    }],
    danse: [["happy", "o"], async (h) => { // (a rain dance: it bounces, notes fall like rain)
      face(h, "happy", "o");
      const [x, y] = C(60, 84);
      for (let i = 0; i < 5; i++) {
        const dx = (i - 2) * 14;
        void bit(h, i % 2 ? "♫" : "♪", [[x + dx, y, 0.6, 0], [x + dx, y + 10, 1, 1], [x + dx, y + 40, 0.9, 0]], 800, "glow", i * 300, 12);
      }
      await anim(all(h), [0, 1, 0, 1, 0, 1, 0, 1, 0].map((i, k) => ({ transform: k === 0 || k === 8 ? "none" : i ? `translateY(-8px) rotate(${k % 4 === 1 ? -5 : 5}deg)` : "translateY(1px) scale(1.06,.94)" })), { duration: 1800, easing: "ease-in-out" });
    }],
  },
};

/** Plays a gesture (once; a second ask while it plays is let go). Never when less motion is asked. */
export async function play(host: HTMLElement, gesture: Gesture): Promise<void> {
  if (host.dataset.busy || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  host.dataset.busy = "1";
  try {
    const who = host.dataset.who as Who;
    const act = W[who]?.[gesture]?.[1] ?? ACTS[gesture];
    if (act) await act(host);
  } finally {
    delete host.dataset.busy;
    rest(host);
  }
}

/** Its face for a gesture, still. */
export function pose(host: HTMLElement, gesture: Gesture): void {
  face(host, ...poseOf(host.dataset.who as Who, gesture));
}
