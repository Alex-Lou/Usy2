import type { Gesture, Who } from "./codes";
import { ownOf } from "./codes";
import { onScene } from "../scene/sceneBus";
import { pokeScene, sceneIsOn } from "../scene/SceneLayer";

type Draw = typeof import("./draw");

/*
 * (✦) My companion: one Cybwuji that lives in the conversation (the validated mock-up's, PR 386).
 * On its own it walks, comes apart in light and appears elsewhere, turns into what it is (Miko
 * rolls up, Bulle deflates into three dots, Mochi melts, Pip shoots, Luna changes phase, Nuage turns
 * to rain), and plays with my living scene its way. A message arrives: it goes and perches on it;
 * the other one writes: it waits by the box. Left alone, it falls asleep. Touched, it laughs; carried
 * and dropped on a message, it plays its gesture there (never a reaction: that is only asked in the
 * bar); shaken, it is dizzy.
 *
 * Light on the phone: one thing at a time, every few seconds, only while the conversation is seen
 * and nothing is open over it; its moves on the 30 i/s clock (draw.ts); nothing at all, a still
 * companion, when the phone asks for less motion.
 */

const SIZE = 54;
const HALF = SIZE / 2;
const FLOATS = new Set<Who>(["bulle", "pip", "luna", "nuage"]);
const SLEEP_AFTER = 50_000;
const EVERY = 3400;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
type P = [number, number];

export class Pet {
  private host: HTMLElement;
  private pos: P = [0, 0];
  private busy = false;
  private asleep = false;
  private lastTouch = Date.now();
  private lastDo = "";
  private timer = 0;
  private zT = 0;
  private stopped = false;
  private off: (() => void)[] = [];

  constructor(private d: Draw, private layer: HTMLElement, private who: Who, theme: boolean) {
    this.host = document.createElement("span");
    this.host.className = `cyb-host cyb-pet${theme ? " cyb-host--theme" : ""}`;
    this.host.style.setProperty("--s", `${SIZE}px`);
    layer.appendChild(this.host);
    d.mount(this.host, who);
    this.layer.style.setProperty("--h", this.host.style.getPropertyValue("--h"));
    const all = this.bubbles(), last = all[all.length - 1];
    this.setPos(last ? this.perchOf(last) : [this.w() - 40, this.h() - 40]);
    this.wireTouch();
    if (still()) return; // a still companion: no life of its own
    void this.materialize();
    this.timer = window.setInterval(() => this.tick(), EVERY);
    this.off.push(
      onScene((e) => {
        if (e.type === "msg" && e.side === "her") this.newMessage(e.id);
        else if (e.type === "typing" && e.side === "her" && e.on) this.typing();
      }),
    );
  }

  stop(): void {
    this.stopped = true;
    clearInterval(this.timer);
    clearTimeout(this.zT);
    this.off.forEach((f) => f());
    this.layer.replaceChildren();
  }

  /* ── Where things are (px in its layer, which covers the conversation) ── */
  private w = () => this.layer.clientWidth;
  private h = () => this.layer.clientHeight;
  private rel(el: Element) {
    const r = el.getBoundingClientRect(), l = this.layer.getBoundingClientRect();
    return { x: r.left - l.left, y: r.top - l.top, w: r.width, h: r.height };
  }
  /** The bubbles on the screen now. */
  private bubbles(): HTMLElement[] {
    const h = this.h();
    return [...document.querySelectorAll<HTMLElement>(".msg-bubble")].filter((b) => {
      const r = this.rel(b);
      return r.h > 0 && r.y + r.h > 0 && r.y < h;
    });
  }
  private clamp([x, y]: P): P {
    return [Math.max(HALF, Math.min(this.w() - HALF, x)), Math.max(HALF, Math.min(this.h() - HALF, y))];
  }
  /** Beside a bubble: on the outer side of mine, past the end of theirs. */
  private perchOf(b: Element): P {
    const r = this.rel(b), y = r.y + r.h - 22;
    return this.clamp(b.closest(".msg-out") ? [r.x - 30, y] : [r.x + r.w + 30, y]);
  }
  private free([x, y]: P): boolean {
    return this.bubbles().every((b) => {
      const r = this.rel(b);
      return x < r.x - 24 || x > r.x + r.w + 24 || y < r.y - 24 || y > r.y + r.h + 24;
    });
  }
  private spot(): P {
    for (let i = 0; i < 40; i++) {
      const p: P = [rnd(HALF + 4, this.w() - HALF - 4), rnd(HALF + 4, this.h() - HALF - 4)];
      if (this.free(p)) return p;
    }
    const b = this.bubbles();
    return b.length ? this.perchOf(b[Math.floor(rnd(0, b.length))]) : this.clamp([this.w() / 2, this.h() / 2]);
  }
  /** A point of its layer, on the screen (for the scene). */
  private screen([x, y]: P): P {
    const l = this.layer.getBoundingClientRect();
    return [l.left + x, l.top + y];
  }
  private setPos(p: P) {
    this.pos = p;
    this.host.style.transform = `translate(${p[0] - HALF}px, ${p[1] - HALF}px)`;
  }

  /* ── Small tools ── */
  private part = (sel: string) => this.host.querySelector(sel);
  private move(el: Element | null, kf: Keyframe[], o: KeyframeAnimationOptions): Promise<void> {
    return el ? this.d.clocked(el, kf, o).finished.then(() => {}, () => {}) : Promise.resolve();
  }
  private face(eyes: string, mouth: string) {
    this.d.face(this.host, eyes, mouth);
  }
  private rest() {
    this.d.rest(this.host);
  }
  /** A spark, a dot, a ring or a drop at a point of its layer, along [dx, dy, scale, opacity]. */
  private bit(cls: string, text: string, [x, y]: P, to: [number, number, number, number][], dur: number, delay = 0) {
    const e = document.createElement("span");
    e.className = `cyb-bit ${cls}`;
    e.textContent = text;
    this.layer.appendChild(e);
    const kf = [[0, 0, 1, 1] as [number, number, number, number], ...to].map(([dx, dy, s, o]) => ({ transform: `translate(${x + dx}px, ${y + dy}px) translate(-50%, -50%) scale(${s})`, opacity: o }));
    void this.move(e, kf, { duration: dur, delay, easing: "cubic-bezier(.2,.7,.3,1)", fill: "both" }).then(() => e.remove());
  }
  private async doing(fn: () => Promise<void>) {
    if (this.busy || this.stopped) return;
    this.busy = true;
    try {
      await fn();
    } catch {
      /* (its host gone mid-move) */
    } finally {
      this.busy = false;
      if (!this.stopped && !this.asleep) this.rest();
    }
  }
  private play(g: Gesture) {
    return this.d.play(this.host, g);
  }

  /* ── Moving: walking (steps; the floating ones glide), coming apart in light ── */
  private async walkTo(to: P) {
    const [x0, y0] = this.pos, [x, y] = this.clamp(to), dist = Math.hypot(x - x0, y - y0);
    if (dist < 3) return;
    const floats = FLOATS.has(this.who), steps = Math.max(2, Math.round(dist / 34)), kf: Keyframe[] = [];
    for (let i = 0; i <= steps * 2; i++) {
      const t = i / (steps * 2), xx = x0 + (x - x0) * t, yy = y0 + (y - y0) * t - (floats ? Math.sin(t * Math.PI * 3) * 6 : i % 2 ? 7 : 0);
      kf.push({ transform: `translate(${xx - HALF}px, ${yy - HALF}px) rotate(${floats ? Math.sin(t * 9) * 6 : i % 2 ? -5 : 5}deg)` });
    }
    await this.move(this.host, kf, { duration: dist * (floats ? 9 : 7) + 200, easing: "linear" });
    this.setPos([x, y]);
  }
  private async materialize() {
    this.bit("glow cyb-trip-ring", "", this.pos, [[0, 0, 1.1, 0]], 500);
    await this.move(this.part(".cyb-all"), [{ transform: "scale(.2,1.6)", opacity: 0 }, { transform: "scale(1.2,.8)", opacity: 1 }, { transform: "scale(1)", opacity: 1 }], { duration: 480, easing: "cubic-bezier(.3,1.5,.5,1)" });
  }
  private async warp(to: P) {
    const all = this.part(".cyb-all"), [x0, y0] = this.pos, [x1, y1] = this.clamp(to);
    this.face("closed", "smile");
    await this.move(all, [{ transform: "scale(1)", opacity: 1 }, { transform: "scale(1.15,.85)", opacity: 1 }, { transform: "scale(.2,1.6)", opacity: 0 }], { duration: 420, fill: "forwards" });
    for (let i = 0; i < 12; i++) {
      const ox = rnd(-18, 18), oy = rnd(-18, 18), mx = (x0 + x1) / 2 + rnd(-70, 70) - x0, my = Math.min(y0, y1) - rnd(30, 110) - y0;
      this.bit("glow cyb-pet-dot", "", [x0 + ox, y0 + oy], [[mx - ox, my - oy, 0.7, 0.9], [x1 - x0 + ox * 0.3 - ox, y1 - y0 + oy * 0.3 - oy, 0.4, 1], [x1 - x0 - ox, y1 - y0 - oy, 0.2, 0]], 760, i * 18);
    }
    await wait(800);
    this.setPos([x1, y1]);
    await this.materialize();
    all?.getAnimations().forEach((a) => a.cancel());
  }

  /* ── What it turns into (it is these things) ── */
  private readonly MORPH: Record<Who, () => Promise<void>> = {
    miko: async () => {
      const to = this.spot(), all = this.part(".cyb-all"), [x0, y0] = this.pos, dist = Math.hypot(to[0] - x0, to[1] - y0);
      this.face("closed", "cat");
      await this.move(all, [{ transform: "scale(1)" }, { transform: "scale(.7)" }], { duration: 300, fill: "forwards" });
      const turns = ((to[0] > x0 ? 1 : -1) * dist) / 50 * 120;
      await this.move(this.host, [{ transform: `translate(${x0 - HALF}px, ${y0 - HALF}px) rotate(0)` }, { transform: `translate(${to[0] - HALF}px, ${to[1] - HALF}px) rotate(${turns}deg)` }], { duration: dist * 4 + 300, easing: "ease-in-out" });
      this.setPos(to);
      await this.move(all, [{ transform: "scale(.7)" }, { transform: "scale(1.15,.85)" }, { transform: "scale(1)" }], { duration: 400 });
      all?.getAnimations().forEach((a) => a.cancel());
      this.face("happy", "cat");
      await wait(400);
    },
    bulle: async () => {
      const body = this.part(".cyb-breath");
      await this.move(body, [{ transform: "scale(1)" }, { transform: "scale(1.2,.15)", opacity: 0.3 }], { duration: 400, fill: "forwards" });
      for (let i = 0; i < 3; i++) this.bit("glow cyb-pet-dot", "", [this.pos[0] - 12 + i * 12, this.pos[1]], [[0, -16, 1.2, 1], [0, 0, 1, 1], [0, -10, 1.1, 1], [0, 0, 1, 0]], 1300, i * 140);
      await wait(1500);
      await this.move(body, [{ transform: "scale(1.2,.15)", opacity: 0.3 }, { transform: "scale(.9,1.25)", opacity: 1 }, { transform: "scale(1)" }], { duration: 450, easing: "cubic-bezier(.3,1.6,.5,1)" });
      body?.getAnimations().forEach((a) => a.cancel());
    },
    mochi: async () => {
      const to = this.spot(), all = this.part(".cyb-all");
      this.face("closed", "flat");
      await this.move(all, [{ transform: "scale(1)" }, { transform: "scale(1.7,.3) translateY(40px)" }], { duration: 600, fill: "forwards" });
      await this.walkTo(to);
      this.face("happy", "smile");
      await this.move(all, [{ transform: "scale(1.7,.3) translateY(40px)" }, { transform: "scale(.8,1.3) translateY(-8px)" }, { transform: "scale(1.1,.9)" }, { transform: "scale(1)" }], { duration: 700, easing: "ease-out" });
      all?.getAnimations().forEach((a) => a.cancel());
    },
    pip: async () => {
      const to = this.spot(), [x0, y0] = this.pos, all = this.part(".cyb-all");
      this.face("star", "smile");
      void this.move(all, [{ transform: "scale(1) rotate(0)" }, { transform: "scale(.55) rotate(360deg)" }], { duration: 300, fill: "forwards" });
      const at = (t: number): P => [x0 + (to[0] - x0) * t, y0 + (to[1] - y0) * t - Math.sin(t * Math.PI) * 90];
      for (let i = 0; i < 10; i++) setTimeout(() => this.bit("glow", "✦", at(i / 10), [[rnd(-8, 8), 14, 0.2, 0]], 600), 70 * i);
      await this.move(this.host, Array.from({ length: 9 }, (_, i) => ({ transform: `translate(${at(i / 8)[0] - HALF}px, ${at(i / 8)[1] - HALF}px)` })), { duration: 700, easing: "ease-in-out" });
      this.setPos(to);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        this.bit("glow", "✦", to, [[Math.cos(a) * 34, Math.sin(a) * 34, 0.3, 0]], 600);
      }
      await this.move(all, [{ transform: "scale(.55) rotate(360deg)" }, { transform: "scale(1.2) rotate(380deg)" }, { transform: "scale(1) rotate(360deg)" }], { duration: 420 });
      all?.getAnimations().forEach((a) => a.cancel());
    },
    luna: async () => {
      const body = this.part(".cyb-breath"), back = this.pos;
      this.face("closed", "smile");
      await this.move(body, [{ transform: "scaleX(1)" }, { transform: "scaleX(.15)" }, { transform: "scaleX(-1)" }, { transform: "scaleX(.15)" }, { transform: "scaleX(1)" }], { duration: 2000, easing: "ease-in-out" });
      await this.walkTo([back[0], HALF + 6]); // it hangs from the top, on its thread
      await this.move(this.part(".cyb-all"), [{ transform: "rotate(-18deg)" }, { transform: "rotate(18deg)" }, { transform: "rotate(-12deg)" }, { transform: "rotate(0)" }], { duration: 1800, easing: "ease-in-out" });
      await this.walkTo(back);
    },
    nuage: async () => {
      const all = this.part(".cyb-all"), to = this.spot();
      this.face("closed", "flat");
      for (let i = 0; i < 12; i++) this.bit("drop", "", [this.pos[0] + rnd(-20, 20), this.pos[1] + 10], [[0, 70, 1, 0]], 700, i * 60);
      await this.move(all, [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(1.3,.6) translateY(20px)" }], { duration: 800, fill: "forwards" });
      this.setPos(to);
      await this.move(all, [{ opacity: 0, transform: "scale(.5)" }, { opacity: 1, transform: "scale(1.1)" }, { opacity: 1, transform: "scale(1)" }], { duration: 700 });
      all?.getAnimations().forEach((a) => a.cancel());
    },
  };

  /** A little thing of its own (its tail, a wobble). */
  private readonly MICRO: Record<Who, () => Promise<void>> = {
    miko: () => this.move(this.part(".cyb-tail"), [{ transform: "rotate(0)" }, { transform: "rotate(25deg)" }, { transform: "rotate(-15deg)" }, { transform: "rotate(0)" }], { duration: 900 }),
    bulle: () => this.move(this.part(".cyb-breath"), [{ transform: "scale(1)" }, { transform: "scale(1.06,.94)" }, { transform: "scale(1)" }], { duration: 500 }),
    mochi: () => this.move(this.part(".cyb-breath"), [{ transform: "scale(1)" }, { transform: "scale(1.1,.9)" }, { transform: "scale(.95,1.05)" }, { transform: "scale(1)" }], { duration: 800 }),
    pip: () => this.move(this.part(".cyb-all"), [{ transform: "rotate(0)" }, { transform: "rotate(72deg)" }], { duration: 500 }),
    luna: () => this.move(this.part(".cyb-hang"), [{ transform: "rotate(-20deg)" }, { transform: "rotate(20deg)" }, { transform: "rotate(0)" }], { duration: 1200 }),
    nuage: () => this.move(this.part(".cyb-all"), [{ transform: "translateX(0)" }, { transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "translateX(0)" }], { duration: 1400 }),
  };

  /* ── With my living scene, its way (the scene answers where it is: scene/SceneLayer pokeScene) ── */
  private poke(type: "react" | "reply" | "typing" | "msg", at: P, more: { to?: P; on?: boolean } = {}) {
    const [x, y] = this.screen(at);
    const to = more.to ? this.screen(more.to) : undefined;
    pokeScene(type, { side: "me", x, y, x2: to?.[0], y2: to?.[1], on: more.on, k: 1 });
  }
  private readonly PLAY: Record<Who, () => Promise<void>> = {
    // Miko hunts: it bounds from spot to spot, the scene lighting up where it lands, then pounces.
    miko: async () => {
      this.face("wide", "cat");
      for (let i = 0; i < 3; i++) {
        await this.walkTo(this.spot());
        this.poke("react", this.pos);
      }
      await this.play("surprise");
    },
    // Bulle blows: a ring of little lights around it, one after the other.
    bulle: async () => {
      this.face("happy", "o");
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        this.poke("react", [this.pos[0] + Math.cos(a) * 60, this.pos[1] + Math.sin(a) * 60]);
        this.bit("glow", "○", this.pos, [[Math.cos(a) * 60, Math.sin(a) * 60, 1.2, 0]], 900);
        await wait(280);
      }
    },
    // Mochi bounces from bubble to bubble, each landing a ripple.
    mochi: async () => {
      const b = this.bubbles().sort(() => Math.random() - 0.5).slice(0, 3);
      for (const bubble of b) {
        await this.walkTo(this.perchOf(bubble));
        this.poke("react", this.pos);
        await this.move(this.part(".cyb-all"), [{ transform: "scale(1)" }, { transform: "scale(1.3,.7)" }, { transform: "scale(1)" }], { duration: 360 });
      }
    },
    // Pip links stars: a five-pointed star drawn in the scene's light, line by line.
    pip: async () => {
      this.face("star", "smile");
      const c = this.spot(), r = 70, pts: P[] = Array.from({ length: 5 }, (_, i) => {
        const a = ((i * 2) / 5) * Math.PI * 2 - Math.PI / 2;
        return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r];
      });
      await this.walkTo(c);
      for (let i = 0; i < 5; i++) {
        this.poke("reply", pts[i], { to: pts[(i + 1) % 5] });
        this.bit("glow", "✦", pts[i], [[0, 0, 1.3, 1], [0, 0, 0.3, 0]], 900);
        await wait(350);
      }
      await this.play("rire");
    },
    // Luna goes up to make the night: the scene gathers round her, up there.
    luna: async () => {
      this.face("closed", "smile");
      const back = this.pos;
      await this.walkTo([this.w() / 2, HALF + 30]);
      this.poke("typing", this.pos, { on: true });
      await wait(2600);
      this.poke("typing", this.pos, { on: false });
      await this.walkTo(back);
    },
    // Nuage drifts across the top and lets it rain on the messages.
    nuage: async () => {
      this.face("closed", "smile");
      await this.walkTo([HALF + 10, HALF + 20]);
      const steps = 6;
      for (let i = 0; i <= steps; i++) {
        await this.walkTo([HALF + 10 + ((this.w() - 2 * HALF - 20) * i) / steps, HALF + 20]);
        this.poke("msg", [this.pos[0], this.pos[1] + 200]);
        for (let k = 0; k < 3; k++) this.bit("drop", "", [this.pos[0] + rnd(-16, 16), this.pos[1] + 12], [[0, 60, 1, 0]], 700, k * 90);
      }
    },
  };

  /* ── Its life: one thing at a time, never the same twice in a row ── */
  private tick() {
    if (this.stopped || this.busy || this.asleep || document.hidden || !this.layer.isConnected) return;
    if (document.querySelector('[role="dialog"]')) return; // something open over the conversation
    const l = this.layer.getBoundingClientRect();
    if (l.bottom <= 0 || l.top >= innerHeight || l.width === 0) return;
    if (Date.now() - this.lastTouch > SLEEP_AFTER) return this.sleep();
    void this.doing(() => this.liveOnce());
  }
  private async liveOnce() {
    const opts = ([["walk", 3], ["warp", 2], ["morph", 2.5], ["play", sceneIsOn() ? 3 : 0], ["micro", 1.5]] as [string, number][]).filter(([k, w]) => w && k !== this.lastDo);
    let r = Math.random() * opts.reduce((a, [, w]) => a + w, 0), pick = opts[0][0];
    for (const [k, w] of opts) if ((r -= w) < 0) { pick = k; break; }
    this.lastDo = pick;
    if (pick === "walk") {
      const b = this.bubbles();
      await this.walkTo(Math.random() < 0.5 && b.length ? this.perchOf(b[Math.floor(rnd(0, b.length))]) : this.spot());
    } else if (pick === "warp") await this.warp(this.spot());
    else if (pick === "morph") await this.MORPH[this.who]();
    else if (pick === "play") await this.PLAY[this.who]();
    else await this.MICRO[this.who]();
  }

  /* ── What the conversation does to it ── */
  private newMessage(id: number) {
    this.wake();
    void this.doing(async () => {
      await wait(150); // (the bubble on the screen first)
      const b = document.getElementById(`msg-${id}`)?.querySelector(".msg-bubble");
      if (!b) return;
      this.face("wide", "o");
      await this.move(this.part(".cyb-all"), [{ transform: "translateY(0)" }, { transform: "translateY(-16px)" }, { transform: "translateY(0)" }], { duration: 380 });
      await this.warp(this.perchOf(b));
      await this.play("coucou");
    });
  }
  private typing() {
    this.wake();
    void this.doing(async () => {
      await this.walkTo([60, this.h() - HALF - 6]);
      this.face("wide", "o");
      for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) this.bit("glow cyb-pet-dot", "", [this.pos[0] - 12 + i * 12, this.pos[1] - 34], [[0, -6, 1.3, 1], [0, 0, 1, 0.3]], 600, r * 700 + i * 160);
      await wait(1600);
    });
  }
  private sleep() {
    if (this.asleep || this.busy) return;
    this.asleep = true;
    this.face("closed", "flat");
    void this.move(this.part(".cyb-all"), [{ transform: "scale(1)" }, { transform: "scale(1.06,.9) translateY(3px)" }], { duration: 800, fill: "forwards" });
    const zz = () => {
      if (!this.asleep || this.stopped) return;
      if (!document.hidden) this.bit("glow", "☾", [this.pos[0] + 14, this.pos[1] - 18], [[8, -18, 1, 1], [14, -34, 1.2, 0]], 1500);
      this.zT = window.setTimeout(zz, 1400);
    };
    zz();
  }
  private wake() {
    this.lastTouch = Date.now();
    if (!this.asleep) return;
    this.asleep = false;
    clearTimeout(this.zT);
    this.part(".cyb-all")?.getAnimations().forEach((a) => a.cancel());
    this.rest();
  }

  /* ── Touched: it laughs; carried; dropped on a message: its gesture there; shaken: dizzy ── */
  private wireTouch() {
    const el = this.host;
    let down: P | null = null, path: P[] = [], drag = false;
    el.addEventListener("pointerdown", (e) => {
      el.setPointerCapture(e.pointerId);
      down = [e.clientX, e.clientY];
      path = [down];
      drag = false;
    });
    el.addEventListener("pointermove", (e) => {
      if (!down) return;
      path.push([e.clientX, e.clientY]);
      if (!drag && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) {
        drag = true;
        this.wake();
        this.busy = true; // (held: nothing else happens to it)
        el.getAnimations({ subtree: true }).forEach((a) => a.cancel());
        el.classList.add("cyb-pet--held");
        this.face("wide", "o");
      }
      if (drag) {
        const l = this.layer.getBoundingClientRect();
        this.setPos(this.clamp([e.clientX - l.left, e.clientY - l.top]));
      }
    });
    const up = (e: PointerEvent) => {
      if (!down) return;
      const was = drag;
      down = null;
      drag = false;
      el.classList.remove("cyb-pet--held");
      if (!was) {
        if (this.busy) return;
        const sleeping = this.asleep;
        this.wake();
        if (!still()) void this.doing(() => this.play(sleeping ? "surprise" : "rire"));
        return;
      }
      this.busy = false;
      let turns = 0;
      for (let i = 2; i < path.length; i++) {
        const a = path[i - 1][0] - path[i - 2][0], b = path[i][0] - path[i - 1][0];
        if (a * b < 0 && Math.abs(b) > 4) turns++;
      }
      if (turns >= 4) {
        void this.doing(async () => {
          this.face("wide", "o");
          for (let i = 0; i < 5; i++) this.bit("glow", "✦", [this.pos[0] + Math.cos(i * 1.3) * 26, this.pos[1] - 26 + Math.sin(i * 1.3) * 6], [[Math.cos(i * 1.3 + 3) * 26 - Math.cos(i * 1.3) * 26, 0, 1, 0]], 1100);
          await this.move(this.part(".cyb-all"), [{ transform: "rotate(0)" }, { transform: "rotate(25deg)" }, { transform: "rotate(-20deg)" }, { transform: "rotate(12deg)" }, { transform: "rotate(0)" }], { duration: 1200 });
        });
        return;
      }
      // Dropped on a message: its own gesture there (no reaction is sent).
      const bubble = document.elementsFromPoint(e.clientX, e.clientY).find((x) => x !== el && !el.contains(x) && x.closest(".msg-bubble"))?.closest(".msg-bubble");
      if (bubble) {
        void this.doing(async () => {
          await this.walkTo(this.perchOf(bubble));
          this.poke("react", this.pos);
          await this.play(ownOf(this.who)[0]);
        });
      } else if (!this.free(this.pos)) void this.doing(() => this.walkTo(this.spot()));
    };
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  }
}
