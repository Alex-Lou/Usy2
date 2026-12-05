import { kaoHtml } from "./KaomojiDrawer";
import type { Look } from "./kaomoji";

/**
 * (◕ᴗ◕) The ways out of the screen, each going with how the kaomoji lives: one who runs crosses the
 * screen, a table flies off, a kiss flies to the other's bubble, a hug squeezes the whole thread…
 * Drawn on KaomojiBurst's stage (fixed over the screen), in the screen's own pixels; WAAPI only (the
 * compositor moves them). One at a time, never when the phone asks for less motion (KaomojiBurst).
 */

export type ExitId =
  | "draw" | "traverse" | "flip" | "kiss" | "hug" | "hearts" | "night" | "disco" | "rain" | "shake" | "confetti" | "peek"
  | "hello" | "wand" | "paws" | "fall" | "bow" | "flex" | "jolt" | "munch" | "fly" | "think";

export const EXITS: Record<ExitId, string> = {
  draw: "Redessin", traverse: "Traversée", flip: "Table qui vole", kiss: "Bisou volant", hug: "Gros câlin", hearts: "Cœurs qui montent",
  night: "Bonne nuit", disco: "Piste de danse", rain: "Averse", shake: "Secousse", confetti: "Confettis", peek: "Coucou du bord",
  hello: "Salut géant", wand: "Baguette magique", paws: "Pattes de chat", fall: "Patatras", bow: "Révérence", flex: "Gonflette",
  jolt: "Sursaut", munch: "Miam", fly: "Envol", think: "Pensées",
};

const EXIT_OF: Record<string, ExitId> = {
  run: "traverse", walk: "traverse", flip: "flip", kiss: "kiss", hug: "hug", pat: "hug", love: "hearts", beat: "hearts", sleep: "night", doze: "night",
  dance: "disco", sway: "disco", cry: "rain", rain: "rain", rage: "shake", huff: "shake", cheer: "confetti", clap: "confetti", peek: "peek", sly: "peek",
  stare: "peek", wave: "hello", beckon: "hello", magic: "wand", sparkle: "wand", pose: "wand", twinkle: "wand", cat: "paws", wag: "paws", dog: "paws",
  flop: "fall", melt: "fall", bow: "bow", nod: "bow", flex: "flex", jolt: "jolt", chew: "munch", sip: "munch", fly: "fly", swim: "fly", hop: "fly",
  bunny: "fly", bear: "fly", think: "think", spin: "fly",
};
export const isExit = (x: string): x is ExitId => x in EXITS;
/** The way out that goes with a way of living (else drawn big again, sign by sign). */
export const exitOf = (life: string): ExitId => EXIT_OF[life] ?? "draw";

export interface ExitScene {
  stage: HTMLElement;
  /** The kaomoji in its bubble (hidden while out, back in it at the end). */
  capsule: HTMLElement;
  k: string;
  look: Look;
  /** The other's last bubble (a kiss flies to it), if any. */
  target: HTMLElement | null;
  /** The thread (squeezed by a hug, shaken by anger), if any. */
  thread: HTMLElement | null;
}

const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)];
const T = (x: number, y: number, s = 1, r = 0, sx = 1, sy = 1) => `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${r}deg) scale(${s * sx}, ${s * sy})`;
type Pt = [number, number, number?, number?, number?, number?, number?];

function spawn(st: HTMLElement, html: string, style = "", cls = "kao-fx"): HTMLElement {
  const e = document.createElement("span");
  e.className = cls;
  e.innerHTML = html;
  e.style.cssText = style;
  st.appendChild(e);
  return e;
}
/** Moves it through points [x, y, scale, rotate, opacity, sx, sy]. */
function move(e: Element, pts: Pt[], dur: number, easing = "linear", delay = 0): Promise<void> {
  const a = e.animate(pts.map(([x, y, s = 1, r = 0, o = 1, sx = 1, sy = 1]) => ({ transform: T(x, y, s, r, sx, sy), opacity: o })), { duration: dur, easing, delay, fill: "forwards" });
  return a.finished.then(() => undefined, () => undefined);
}
function burstAt(st: HTMLElement, x: number, y: number, bits: string[], n = 12, dist: [number, number] = [40, 90], dur = 1200, style = "") {
  for (let i = 0; i < n; i++) {
    const b = spawn(st, bits[i % bits.length], `font-size:${rnd(12, 20)}px;${style}`);
    const a = (Math.PI * 2 * i) / n + rnd(0, 0.5);
    const d = rnd(dist[0], dist[1]);
    void move(b, [[x, y, 0.3, 0, 0], [x + Math.cos(a) * d * 0.5, y + Math.sin(a) * d * 0.5, 1.1, 0, 1], [x + Math.cos(a) * d, y + Math.sin(a) * d - 20, 0.8, rnd(-40, 40), 0]], dur + rnd(0, 400), "cubic-bezier(.2,.7,.3,1)", i * 25).then(() => b.remove());
  }
}
function veil(st: HTMLElement, kind: string) {
  const v = document.createElement("div");
  v.className = `kao-veil kao-veil--${kind}`;
  st.appendChild(v);
  requestAnimationFrame(() => requestAnimationFrame(() => v.classList.add("kao-veil--on")));
  return async () => {
    v.classList.remove("kao-veil--on");
    await wait(450);
    v.remove();
  };
}
const centre = (e: Element) => {
  const r = e.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
};

/** Out of its bubble: drawn big where it was. */
function lift(sc: ExitScene, life: string | null, size = 56) {
  const W = sc.stage.clientWidth;
  const look = life ? { ...sc.look, body: life } : sc.look;
  const big = spawn(sc.stage, kaoHtml(sc.k, look), `font-size:${size}px; z-index:3`, "kao-fly");
  if (big.offsetWidth > W - 36) big.style.fontSize = `${(size * (W - 36)) / big.offsetWidth}px`;
  const r = centre(sc.capsule);
  const s0 = r.w / Math.max(1, big.offsetWidth);
  sc.capsule.style.visibility = "hidden";
  big.style.transform = T(r.x, r.y, s0);
  return { big, r, s0, bw: big.offsetWidth, bh: big.offsetHeight };
}
type Big = ReturnType<typeof lift>;
/** Back into its bubble (if still there; else it fades). */
async function land(sc: ExitScene, b: Big, from: Pt) {
  sc.capsule.style.visibility = "";
  const there = sc.capsule.isConnected ? centre(sc.capsule) : null;
  sc.capsule.style.visibility = "hidden";
  await move(b.big, [from, there && there.w > 0 ? [there.x, there.y, there.w / b.bw, 0, 0.9] : [from[0], from[1], 0.6, 0, 0]], 620, "cubic-bezier(.55,0,.35,1)");
  b.big.remove();
  sc.capsule.style.visibility = "";
}
function setLife(b: Big, life: string) {
  const kf = b.big.querySelector(".kao");
  if (kf) kf.className = kf.className.replace(/\bkao-l-[a-z]+\b/, `kao-l-${life}`);
}

type Exit = (sc: ExitScene) => Promise<void>;

const EX: Record<Exclude<ExitId, "draw">, Exit> = {
  async traverse(sc) {
    const W = innerWidth, H = innerHeight;
    const b = lift(sc, "run", 54);
    const y = H * 0.42;
    await move(b.big, [[b.r.x, b.r.y, b.s0], [W * 0.3, y, 1]], 450, "cubic-bezier(.3,1.3,.5,1)");
    await wait(200);
    const go = move(b.big, [[W * 0.3, y, 1], [W + b.bw, y, 1]], 750, "cubic-bezier(.55,0,.9,.6)");
    for (let i = 0; i < 12; i++) {
      const x = W * 0.3 + W * 0.9 * (i / 12);
      const d = spawn(sc.stage, pick(["≡", "･", "ε", "="]), `font-size:${rnd(14, 22)}px`);
      void move(d, [[x - b.bw * 0.5, y + rnd(-14, 14), 1, 0, 0.9], [x - b.bw * 0.5 - 40, y + rnd(-10, 10), 0.6, 0, 0]], 600, "ease-out", i * 60).then(() => d.remove());
    }
    await go;
    await wait(300);
    await move(b.big, [[-b.bw, y + 40, 1], [W * 0.5, y + 40, 1.05], [W * 0.5, y + 40, 1]], 900, "cubic-bezier(.2,.8,.4,1)");
    await land(sc, b, [W * 0.5, y + 40, 1]);
  },
  async flip(sc) {
    const W = innerWidth, H = innerHeight;
    const m = sc.k.match(/[┻┳┬┴┸][━─┻┳┬┴┸ ]*[┻┳┬┴┸]|┻/);
    const head = m ? sc.k.slice(0, m.index).trimEnd() : sc.k;
    const table = m ? m[0] : "┻━┻";
    const b = lift({ ...sc, k: head || sc.k }, "rage", 52);
    const cx = W * 0.42, cy = H * 0.46;
    await move(b.big, [[b.r.x, b.r.y, b.s0], [cx, cy, 1]], 450, "cubic-bezier(.3,1.3,.5,1)");
    const t = spawn(sc.stage, table.replace(/[&<>]/g, ""), "font-size:40px; font-weight:700; z-index:4");
    const tx = cx + b.bw * 0.5 + 30;
    await move(t, [[tx, cy + 10, 0.2, 0, 0], [tx, cy + 10, 1, 0, 1]], 200);
    await wait(250);
    void move(t, [[tx, cy + 10, 1, 0], [W * 0.78, H * 0.12, 1.3, 260], [W * 0.92, H * 0.5, 1.2, 520], [W * 0.7, H * 0.82, 1.1, 700]], 1100, "cubic-bezier(.3,.6,.6,1)");
    await wait(1050);
    sc.thread?.animate([{ transform: "none" }, { transform: "translate(-6px, 4px)" }, { transform: "translate(6px, -3px)" }, { transform: "translate(-4px, 2px)" }, { transform: "none" }], { duration: 380 });
    burstAt(sc.stage, W * 0.7, H * 0.82, ["💢", "･", "＊"], 8, [20, 60], 700);
    await wait(700);
    // And someone puts it back.
    const fix = spawn(sc.stage, "┬─┬ノ( º _ ºノ)", "font-size:22px; z-index:4");
    t.remove();
    await move(fix, [[-120, H * 0.8, 1, 0, 1], [W * 0.55, H * 0.8, 1, 0, 1]], 900, "cubic-bezier(.2,.8,.4,1)");
    await wait(600);
    void move(fix, [[W * 0.55, H * 0.8, 1, 0, 1], [W * 0.55, H * 0.8, 1, 0, 0]], 400).then(() => fix.remove());
    await land(sc, b, [cx, cy, 1]);
  },
  async kiss(sc) {
    const W = innerWidth, H = innerHeight;
    const b = lift(sc, "kiss", 54);
    const cx = W * 0.4, cy = H * 0.5;
    await move(b.big, [[b.r.x, b.r.y, b.s0], [cx, cy, 1]], 500, "cubic-bezier(.3,1.3,.5,1)");
    await wait(400);
    const tr = sc.target ? centre(sc.target) : { x: 40, y: 40 };
    const x0 = cx + b.bw * 0.12, y0 = cy - 6;
    const ctrl = [(x0 + tr.x) / 2 + 60, Math.min(y0, tr.y) - 130];
    const heart = spawn(sc.stage, "♡", "font-size:30px; z-index:5", "kao-fx kao-fx--kiss");
    const pts: Pt[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24, u = 1 - t;
      pts.push([u * u * x0 + 2 * u * t * ctrl[0] + t * t * tr.x, u * u * y0 + 2 * u * t * ctrl[1] + t * t * tr.y, 0.6 + Math.sin(t * Math.PI) * 0.9, Math.sin(t * 10) * 14, 1]);
    }
    for (let i = 0; i < 8; i++) {
      const tail = spawn(sc.stage, "♡", "font-size:12px", "kao-fx kao-fx--kiss");
      const [x, y] = pts[Math.min(24, 3 + i * 3)];
      void move(tail, [[x, y, 0.3, 0, 0], [x, y, 1, 0, 0.8], [x + rnd(-10, 10), y + 16, 0.5, 0, 0]], 700, "ease-out", 120 + i * 90).then(() => tail.remove());
    }
    await move(heart, pts, 1300, "cubic-bezier(.4,0,.6,1)");
    heart.remove();
    sc.target?.classList.add("kao-kissed");
    burstAt(sc.stage, tr.x, tr.y, ["♡", "♥"], 12, [30, 70], 900, "");
    window.setTimeout(() => sc.target?.classList.remove("kao-kissed"), 1300);
    await wait(700);
    await land(sc, b, [cx, cy, 1]);
  },
  async hug(sc) {
    const W = innerWidth, H = innerHeight;
    const b = lift(sc, "blink", 62);
    const cx = W / 2, cy = H * 0.45;
    await move(b.big, [[b.r.x, b.r.y, b.s0], [cx, cy, 1]], 450, "cubic-bezier(.3,1.3,.5,1)");
    const off = veil(sc.stage, "hug");
    const open = W * 0.36;
    b.big.querySelectorAll(".kao-p-al").forEach((e) => e.animate([{ transform: "none" }, { transform: `translateX(${-open}px) rotate(-30deg) scale(1.6)` }, { transform: "translateX(6px) rotate(10deg) scale(1.2)" }, { transform: "none" }], { duration: 1700, easing: "cubic-bezier(.4,0,.3,1)" }));
    b.big.querySelectorAll(".kao-p-ar").forEach((e) => e.animate([{ transform: "none" }, { transform: `translateX(${open}px) rotate(30deg) scale(1.6)` }, { transform: "translateX(-6px) rotate(-10deg) scale(1.2)" }, { transform: "none" }], { duration: 1700, easing: "cubic-bezier(.4,0,.3,1)" }));
    await wait(750);
    sc.thread?.animate([{ transform: "none" }, { transform: "scale(.93)" }, { transform: "scale(.96)" }, { transform: "none" }], { duration: 1100, easing: "ease-in-out" });
    b.big.animate([{ transform: T(cx, cy, 1) }, { transform: T(cx, cy, 1.12) }, { transform: T(cx, cy, 1) }], { duration: 1100, easing: "ease-in-out" });
    await wait(300);
    burstAt(sc.stage, cx, cy, ["♡", "♥", "♡"], 14, [70, 130], 1300, "");
    await wait(1100);
    void off();
    await land(sc, b, [cx, cy, 1]);
  },
  async hearts(sc) {
    const W = innerWidth, H = innerHeight;
    const b = lift(sc, "beat", 56);
    const cx = W / 2, cy = H * 0.5;
    await move(b.big, [[b.r.x, b.r.y, b.s0], [cx, cy, 1]], 450, "cubic-bezier(.3,1.3,.5,1)");
    for (let i = 0; i < 22; i++) {
      const e = spawn(sc.stage, pick(["♡", "♥", "❤", "♡"]), `font-size:${rnd(14, 34)}px; color:hsl(${Math.round(rnd(325, 355))} 95% 75%)`);
      const x = rnd(20, W - 20);
      void move(e, [[x, H + 30, 0.6, 0, 0], [x + rnd(-30, 30), H * 0.6, 1, rnd(-20, 20), 1], [x + rnd(-40, 40), -30, 1.1, rnd(-30, 30), 0]], rnd(1800, 2600), "ease-out", i * 90).then(() => e.remove());
    }
    await wait(2500);
    await land(sc, b, [cx, cy, 1]);
  },
  async night(sc) {
    const W = innerWidth, H = innerHeight;
    const off = veil(sc.stage, "night");
    const b = lift(sc, "sleep", 56);
    const cx = W / 2, cy = H * 0.5;
    await move(b.big, [[b.r.x, b.r.y, b.s0], [cx, cy, 1]], 700, "ease-in-out");
    const moon = spawn(sc.stage, "☾", "font-size:46px; z-index:2", "kao-fx kao-fx--moon");
    void move(moon, [[W * 0.78, H * 0.3, 0.8, -20, 0], [W * 0.78, H * 0.14, 1, 0, 1]], 1000, "ease-out");
    const stars: HTMLElement[] = [];
    for (let i = 0; i < 12; i++) {
      const s = spawn(sc.stage, pick(["✦", "⋆", "✧"]), `font-size:${rnd(8, 15)}px; z-index:1`, "kao-fx kao-fx--star");
      const x = rnd(15, W - 15), y = rnd(20, H * 0.55);
      s.animate([{ transform: T(x, y, 0.5), opacity: 0 }, { transform: T(x, y, 1), opacity: 1 }, { transform: T(x, y, 0.6), opacity: 0.3 }, { transform: T(x, y, 1), opacity: 1 }], { duration: 1600, delay: i * 90, iterations: 2, fill: "both" });
      stars.push(s);
    }
    for (let i = 0; i < 6; i++) {
      const z = spawn(sc.stage, i % 2 ? "Z" : "z", `font-size:${14 + i * 4}px; font-weight:800; z-index:4`);
      void move(z, [[cx + b.bw * 0.35, cy - 20, 0.5, 0, 0], [cx + b.bw * 0.45 + i * 8, cy - 60 - i * 10, 1, -10, 1], [cx + b.bw * 0.5 + i * 12, cy - 120 - i * 14, 1.1, 10, 0]], 1500, "ease-out", 300 + i * 320).then(() => z.remove());
    }
    await wait(3000);
    moon.remove();
    stars.forEach((s) => s.remove());
    void off();
    await land(sc, b, [cx, cy, 1]);
  },
  async disco(sc) {
    const W = innerWidth, H = innerHeight;
    const off = veil(sc.stage, "disco");
    const b = lift(sc, "dance", 52);
    const y = H * 0.66;
    await move(b.big, [[b.r.x, b.r.y, b.s0], [W * 0.25, y, 1]], 450, "ease-out");
    void move(b.big, [[W * 0.25, y, 1, -8], [W * 0.5, y - 20, 1.05, 8], [W * 0.75, y, 1, -8], [W * 0.5, y - 20, 1.05, 8], [W * 0.5, y, 1, 0]], 2600, "ease-in-out");
    for (let i = 0; i < 14; i++) {
      const n = spawn(sc.stage, pick(["♪", "♫", "♬"]), `font-size:${rnd(16, 26)}px; color:hsl(${Math.round(rnd(0, 360))} 95% 75%)`);
      const x = rnd(30, W - 30);
      void move(n, [[x, y, 0.4, 0, 0], [x + rnd(-20, 20), y - 90, 1, rnd(-30, 30), 1], [x + rnd(-30, 30), y - 200, 0.8, 0, 0]], 1300, "ease-out", i * 170).then(() => n.remove());
    }
    await wait(2700);
    void off();
    await land(sc, b, [W * 0.5, y, 1]);
  },
  async rain(sc) {
    const W = innerWidth, H = innerHeight;
    const off = veil(sc.stage, "rain");
    const b = lift(sc, "cry", 54);
    const cx = W / 2, cy = H * 0.5;
    await move(b.big, [[b.r.x, b.r.y, b.s0], [cx, cy, 1]], 450, "ease-out");
    for (let i = 0; i < 44; i++) {
      const d = spawn(sc.stage, "", "", "kao-fx kao-fx--drop");
      const x = rnd(0, W);
      void move(d, [[x, -20, 1, 8, 0.9], [x - 30, H - 70, 1, 8, 0.9]], rnd(700, 1000), "linear", rnd(0, 2200)).then(() => {
        d.remove();
        const s = spawn(sc.stage, "", "", "kao-fx kao-fx--splash");
        void move(s, [[x - 30, H - 70, 0.3, 0, 1], [x - 30, H - 70, 1.6, 0, 0]], 400).then(() => s.remove());
      });
    }
    await wait(1600);
    const um = spawn(sc.stage, "☂", "font-size:54px; z-index:4");
    await move(um, [[cx, cy - 140, 0.5, -30, 0], [cx, cy - b.bh * 0.9, 1, 0, 1]], 600, "cubic-bezier(.3,1.4,.5,1)");
    setLife(b, "blink");
    await wait(1000);
    void move(um, [[cx, cy - b.bh * 0.9, 1, 0, 1], [cx, cy - b.bh * 0.9, 1, 0, 0]], 400).then(() => um.remove());
    void off();
    await land(sc, b, [cx, cy, 1]);
  },
  async shake(sc) {
    const W = innerWidth, H = innerHeight;
    const off = veil(sc.stage, "rage");
    const b = lift(sc, "rage", 56);
    const cx = W / 2, cy = H * 0.46;
    await move(b.big, [[b.r.x, b.r.y, b.s0], [cx, cy, 1.1]], 350, "ease-out");
    for (let r = 0; r < 3; r++) {
      sc.thread?.animate([{ transform: "none" }, { transform: "translate(-7px, 3px) rotate(-.6deg)" }, { transform: "translate(7px, -3px) rotate(.6deg)" }, { transform: "translate(-5px, 2px)" }, { transform: "none" }], { duration: 420 });
      const a = spawn(sc.stage, "💢", `font-size:${rnd(24, 38)}px; z-index:4`);
      const x = rnd(40, W - 40), y = rnd(80, H - 120);
      void move(a, [[x, y, 0, 0, 0], [x, y, 1.4, 0, 1], [x, y, 1, 0, 1], [x, y, 1.2, 0, 0]], 800, "ease-out").then(() => a.remove());
      await wait(700);
    }
    void off();
    await land(sc, b, [cx, cy, 1.1]);
  },
  async confetti(sc) {
    const W = innerWidth, H = innerHeight;
    const b = lift(sc, "cheer", 56);
    const cx = W / 2, cy = H * 0.42;
    await move(b.big, [[b.r.x, b.r.y, b.s0], [cx, cy, 1]], 450, "cubic-bezier(.3,1.3,.5,1)");
    for (let i = 0; i < 70; i++) {
      const left = i % 2 === 0;
      const c = spawn(sc.stage, "", `width:${rnd(5, 9)}px; height:${rnd(8, 14)}px; border-radius:2px; background:hsl(${Math.round(rnd(0, 360))} 90% 65%)`);
      const x0 = left ? -5 : W + 5, y0 = H - 40;
      const xa = left ? rnd(W * 0.15, W * 0.7) : rnd(W * 0.3, W * 0.85), ya = rnd(H * 0.05, H * 0.4);
      const x1 = xa + (left ? rnd(10, 60) : rnd(-60, -10));
      void move(c, [[x0, y0, 1, 0], [xa, ya, 1, rnd(180, 540)], [x1, H + 20, 1, rnd(600, 1080)]], rnd(1600, 2400), "cubic-bezier(.15,.6,.6,1)", rnd(0, 300)).then(() => c.remove());
    }
    await wait(2500);
    await land(sc, b, [cx, cy, 1]);
  },
  async peek(sc) {
    const W = innerWidth, H = innerHeight;
    const b = lift(sc, "stare", 64);
    const y = H * 0.4;
    void move(b.big, [[b.r.x, b.r.y, b.s0, 0, 1], [b.r.x, b.r.y, b.s0, 0, 0]], 200);
    await wait(300);
    const out = W + b.bw * 0.5 + 10, peek = W - b.bw * 0.3;
    await move(b.big, [[out, y, 1, -12, 1], [peek, y, 1, -12, 1]], 700, "cubic-bezier(.3,1.2,.5,1)");
    await wait(1300);
    setLife(b, "wink");
    await wait(900);
    await move(b.big, [[peek, y, 1, -12], [out, y, 1, -12]], 400, "ease-in");
    setLife(b, "stare");
    await move(b.big, [[-b.bw * 0.5 - 10, y + 120, 1, 12], [b.bw * 0.3, y + 120, 1, 12]], 600, "cubic-bezier(.3,1.2,.5,1)");
    await wait(900);
    await land(sc, b, [b.bw * 0.3, y + 120, 1, 12]);
  },
  async hello(sc) {
    const W = innerWidth, H = innerHeight;
    const b = lift(sc, "wave", 70);
    void move(b.big, [[b.r.x, b.r.y, b.s0, 0, 1], [b.r.x, b.r.y, b.s0, 0, 0]], 200);
    await wait(250);
    const x = W / 2;
    await move(b.big, [[x, H + b.bh, 1, 0, 1], [x, H - b.bh * 0.55, 1, 0, 1]], 700, "cubic-bezier(.3,1.3,.5,1)");
    await wait(2000);
    await move(b.big, [[x, H - b.bh * 0.55, 1], [x, H + b.bh, 1]], 450, "ease-in");
    await land(sc, b, [x, H + b.bh, 1, 0, 0]);
  },
  async wand(sc) {
    const W = innerWidth, H = innerHeight;
    const b = lift(sc, "magic", 48);
    const cx = W / 2, cy = H * 0.72;
    await move(b.big, [[b.r.x, b.r.y, b.s0], [cx, cy, 1]], 450, "ease-out");
    const R = W * 0.32, ox = W / 2, oy = H * 0.34;
    const pts: [number, number][] = [];
    for (let i = 0; i <= 5; i++) {
      const a = -Math.PI / 2 + i * ((4 * Math.PI) / 5);
      pts.push([ox + Math.cos(a) * R, oy + Math.sin(a) * R]);
    }
    const path: [number, number][] = [];
    for (let s = 0; s < 5; s++) for (let t = 0; t < 8; t++) path.push([pts[s][0] + ((pts[s + 1][0] - pts[s][0]) * t) / 8, pts[s][1] + ((pts[s + 1][1] - pts[s][1]) * t) / 8]);
    path.push(pts[5]);
    const head = spawn(sc.stage, "✦", "font-size:26px; z-index:5", "kao-fx kao-fx--star");
    void move(head, path.map(([x, y], i) => [x, y, 1, i * 12] as Pt), 1700, "linear").then(() => head.remove());
    path.forEach(([x, y], i) => {
      const s = spawn(sc.stage, pick(["✧", "⋆", "･", "✦"]), `font-size:${rnd(8, 15)}px`);
      void move(s, [[x, y, 0.4, 0, 0], [x, y, 1, 0, 1], [x + rnd(-8, 8), y + rnd(20, 50), 0.5, 0, 0]], 1100, "ease-out", i * (1700 / path.length)).then(() => s.remove());
    });
    await wait(1900);
    burstAt(sc.stage, ox, oy, ["✧", "☆", "✦"], 18, [50, 120], 1100);
    await wait(900);
    await land(sc, b, [cx, cy, 1]);
  },
  async paws(sc) {
    const W = innerWidth, H = innerHeight;
    const b = lift(sc, "walk", 46);
    const y = H * 0.55;
    await move(b.big, [[b.r.x, b.r.y, b.s0], [W * 0.15, y, 1]], 450, "ease-out");
    void move(b.big, [[W * 0.15, y, 1], [W + b.bw, y - 40, 1]], 2200, "linear");
    for (let i = 0; i < 9; i++) {
      const x = W * 0.12 + i * (W * 0.1), yy = y + 30 + (i % 2 ? -10 : 10) - i * 4;
      const paw = spawn(sc.stage, "🐾", "font-size:16px; opacity:0");
      void move(paw, [[x, yy, 0.6, 80, 0], [x, yy, 1, 80, 0.9], [x, yy, 1, 80, 0.9], [x, yy, 1, 80, 0]], 1500, "ease-out", 200 + i * 230).then(() => paw.remove());
    }
    await wait(2300);
    await move(b.big, [[-b.bw, y + 20, 1], [W * 0.5, y + 20, 1]], 900, "cubic-bezier(.2,.8,.4,1)");
    await land(sc, b, [W * 0.5, y + 20, 1]);
  },
  async fall(sc) {
    const W = innerWidth, H = innerHeight;
    const b = lift(sc, "flop", 54);
    void move(b.big, [[b.r.x, b.r.y, b.s0, 0, 1], [b.r.x, b.r.y, b.s0, 0, 0]], 200);
    await wait(250);
    const x = W / 2, floor = H - 90 - b.bh * 0.5;
    await move(b.big, [[x, -b.bh, 1, -20, 1], [x, floor, 1, 10, 1, 1.2, 0.7], [x, floor - 70, 1, -5, 1], [x, floor, 1, 0, 1, 1.15, 0.8], [x, floor - 20, 1, 0, 1], [x, floor, 1, 0, 1]], 1500, "linear");
    burstAt(sc.stage, x, floor + b.bh * 0.4, ["･", "。", "･"], 8, [20, 50], 600);
    await wait(900);
    await land(sc, b, [x, floor, 1]);
  },
  async bow(sc) {
    const W = innerWidth, H = innerHeight;
    const b = lift(sc, "bow", 54);
    const cx = W / 2, cy = H * 0.48;
    await move(b.big, [[b.r.x, b.r.y, b.s0], [cx, cy, 1]], 450, "ease-out");
    for (let i = 0; i < 16; i++) {
      const f = spawn(sc.stage, pick(["✿", "❀", "✿"]), `font-size:${rnd(12, 20)}px; color:hsl(${Math.round(rnd(320, 350))} 90% 82%)`);
      const x = rnd(10, W - 10);
      void move(f, [[x, -20, 1, 0, 1], [x + rnd(-30, 30), H * 0.5, 1, 180, 1], [x + rnd(-40, 40), H + 20, 1, 360, 0.6]], rnd(2200, 3000), "linear", i * 130).then(() => f.remove());
    }
    await wait(2700);
    await land(sc, b, [cx, cy, 1]);
  },
  async flex(sc) {
    const W = innerWidth, H = innerHeight;
    const b = lift(sc, "flex", 54);
    const cx = W / 2, cy = H * 0.46;
    await move(b.big, [[b.r.x, b.r.y, b.s0], [cx, cy, 1]], 450, "ease-out");
    for (let i = 0; i < 3; i++) {
      b.big.animate([{ transform: T(cx, cy, 1) }, { transform: T(cx, cy, 1.3) }, { transform: T(cx, cy, 1) }], { duration: 600, easing: "cubic-bezier(.3,1.6,.5,1)" });
      const ring = spawn(sc.stage, "", "", "kao-fx kao-fx--ring");
      void move(ring, [[cx, cy, 0.3, 0, 1], [cx, cy, 3.2, 0, 0]], 800, "ease-out").then(() => ring.remove());
      await wait(750);
    }
    await land(sc, b, [cx, cy, 1]);
  },
  async jolt(sc) {
    const W = innerWidth, H = innerHeight;
    const b = lift(sc, "jolt", 56);
    const cx = W / 2, cy = H * 0.46;
    await move(b.big, [[b.r.x, b.r.y, b.s0], [cx, cy + 30, 1], [cx, cy - 40, 1.25], [cx, cy, 1]], 700, "ease-out");
    sc.thread?.animate([{ transform: "none" }, { transform: "translateY(-14px)" }, { transform: "none" }], { duration: 400, easing: "cubic-bezier(.3,1.6,.5,1)" });
    ([[-1, -1], [1, -1], [0, -1.3]] as const).forEach(([dx, dy], i) => {
      const e = spawn(sc.stage, "!", "font-size:30px; font-weight:900", "kao-fx kao-fx--bang");
      void move(e, [[cx, cy, 0.3, 0, 0], [cx + dx * b.bw * 0.6, cy + dy * 60, 1.2, dx * 15, 1], [cx + dx * b.bw * 0.65, cy + dy * 70, 1, dx * 15, 0]], 900, "ease-out", i * 80).then(() => e.remove());
    });
    await wait(1400);
    await land(sc, b, [cx, cy, 1]);
  },
  async munch(sc) {
    const W = innerWidth, H = innerHeight;
    const b = lift(sc, "chew", 56);
    const cx = W / 2, cy = H * 0.44;
    await move(b.big, [[b.r.x, b.r.y, b.s0], [cx, cy, 1]], 450, "ease-out");
    ["🍙", "🍰", "🍓", "🥐"].forEach((f, i) => {
      const e = spawn(sc.stage, f, "font-size:26px");
      const x = cx + (i - 1.5) * 50;
      void move(e, [[x, H + 20, 0.8, 0, 1], [x, cy + 90, 1, rnd(-20, 20), 1], [x, H + 30, 0.9, rnd(-40, 40), 1]], 1300, "cubic-bezier(.3,.7,.6,1)", i * 220).then(() => e.remove());
    });
    for (let i = 0; i < 10; i++) {
      const c = spawn(sc.stage, "･", `font-size:${rnd(10, 16)}px`);
      void move(c, [[cx + b.bw * 0.1, cy + 10, 1, 0, 1], [cx + rnd(-40, 40), cy + rnd(80, 140), 0.7, 0, 0]], 800, "ease-in", 200 + i * 150).then(() => c.remove());
    }
    await wait(2200);
    await land(sc, b, [cx, cy, 1]);
  },
  async fly(sc) {
    const W = innerWidth, H = innerHeight;
    const b = lift(sc, "fly", 48);
    const pts: Pt[] = [[b.r.x, b.r.y, b.s0]];
    for (let i = 0; i <= 28; i++) {
      const a = Math.PI / 2 + i * ((Math.PI * 2) / 28);
      pts.push([W / 2 + Math.cos(a) * W * 0.32, H * 0.42 + Math.sin(a) * H * 0.26 - Math.sin(a * 2) * 30, 1, Math.cos(a) * 18]);
    }
    void move(b.big, pts, 2600, "ease-in-out");
    for (let i = 0; i < 20; i++) {
      window.setTimeout(() => {
        if (!b.big.isConnected) return;
        const r = centre(b.big);
        const s = spawn(sc.stage, pick(["✧", "･", "⋆"]), `font-size:${rnd(8, 13)}px`);
        void move(s, [[r.x, r.y, 1, 0, 0.9], [r.x, r.y + 24, 0.4, 0, 0]], 700).then(() => s.remove());
      }, 300 + i * 110);
    }
    await wait(2650);
    await land(sc, b, pts[pts.length - 1]);
  },
  async think(sc) {
    const W = innerWidth, H = innerHeight;
    const b = lift(sc, "think", 54);
    const cx = W * 0.42, cy = H * 0.55;
    await move(b.big, [[b.r.x, b.r.y, b.s0], [cx, cy, 1]], 450, "ease-out");
    for (const [c, size, dx, dy] of [["◦", 14, 40, 50], ["○", 22, 60, 95], ["◯", 40, 90, 150]] as const) {
      const e = spawn(sc.stage, c, `font-size:${size}px`);
      void move(e, [[cx + dx, cy - dy, 0.3, 0, 0], [cx + dx, cy - dy, 1, 0, 1]], 300, "cubic-bezier(.3,1.5,.5,1)");
      window.setTimeout(() => void move(e, [[cx + dx, cy - dy, 1, 0, 1], [cx + dx, cy - dy, 1, 0, 0]], 300).then(() => e.remove()), 2300);
      await wait(320);
    }
    const q = spawn(sc.stage, "?", "font-size:28px; font-weight:900");
    await move(q, [[cx + 90, cy - 150, 0.3, 0, 0], [cx + 90, cy - 150, 1, 0, 1]], 300);
    await wait(900);
    q.textContent = "!";
    burstAt(sc.stage, cx + 90, cy - 150, ["✧", "☆"], 10, [20, 50], 700);
    setLife(b, "jolt");
    await wait(800);
    q.remove();
    await land(sc, b, [cx, cy, 1]);
  },
};

/** Its way out (« draw » stays KaomojiBurst's own: drawn big again, sign by sign). */
export async function playExit(id: Exclude<ExitId, "draw">, sc: ExitScene): Promise<void> {
  sc.stage.style.setProperty("--h", String(sc.look.hue));
  try {
    await EX[id](sc);
  } finally {
    sc.capsule.style.visibility = "";
    sc.stage.querySelectorAll(".kao-fx, .kao-fly, .kao-veil").forEach((e) => e.remove());
  }
}
