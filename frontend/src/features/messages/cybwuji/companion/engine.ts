import type { Who } from "../codes";
import { hueOf } from "../draw";
import { onScene } from "../../scene/sceneBus";
import { pokeScene } from "../../scene/SceneLayer";
import { patch } from "./patcher";
import { hover, touch } from "./bubbleTouch";
import { behind } from "./nav";
import { Spring, clamp, lerp, rnd, n, type Ctx, type FxKind, type Gen, type Make, type Me, type Perch, type PetDef, type World } from "./kit";

/*
 * (✦) My companion: one Cybwuji that lives in the conversation, a real little animal (the validated
 * mock-ups, docs/maquettes/compagnon-vivant). Always behind the bubbles: its layer is under the list,
 * the bubbles' tops are its perches. Each has its own body and physics, its toy, its character
 * (miko.ts … nuage.ts, only the chosen one loaded). A message arrives: it goes to it; she writes: it
 * waits by the box; left alone, it sleeps. Touched (where no bubble is), it answers its way; carried,
 * it follows the finger softly and swings; let go, it falls (or floats) its way.
 *
 * Light on the phone: one image every 1/30 s, only while the page is seen; a still one when the
 * phone asks for less motion.
 */

const LOAD: Record<Who, () => Promise<{ make: Make }>> = {
  miko: () => import("./miko"),
  bulle: () => import("./bulle"),
  mochi: () => import("./mochi"),
  pip: () => import("./pip"),
  luna: () => import("./luna"),
  nuage: () => import("./nuage"),
};

const STEP = 1 / 30;
/** Where a touch is not for it: on a bubble, its marks, anything that acts. */
const NOT_MINE = ".msg-bubble, .cyb-mark, button, a, input, textarea, [role='button']";

interface Fx {
  kind: FxKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
}

export async function startCompanion(layer: HTMLElement, who: Who): Promise<{ stop(): void }> {
  const { make } = await LOAD[who]();
  return new Companion(layer, who, make);
}

class Companion {
  private g: World = { W: 0, H: 0, GROUND: 0, PR: [], T: 0 };
  private me: Me = {
    x: 200, y: 300, vx: 0, vy: 0, face: 1, fv: new Spring(1, 200, 24), look: { x: 200, y: 300 }, eyes: "open", mouth: "smile",
    blinkAt: 2, blinking: 0, blinkOpen: 1, held: false, blush: new Spring(0, 60, 12), sleepy: 0,
  };
  private hold = { x: 0, y: 0 };
  private fxs: Fx[] = [];
  /** Its drawing: its shadow, then (under one glow) its toy behind it, itself, what is in front, what it gives off. */
  private gs: Record<"shadow" | "back" | "rig" | "front" | "fx", SVGGElement>;
  /** Seen through a message: its outline, faint and dotted, over the bubbles (only while one hides it). */
  private ghost: HTMLElement;
  private ghostG: SVGGElement;
  private ghostA = 0;
  private C: PetDef;
  private current: Gen | null = null;
  private last = "";
  /** Asleep: it is drawn one image in two (it hardly moves; its physics keep their 30 steps). */
  private asleep = false;
  private tick = 0;
  private raf = 0;
  private acc = 0;
  private lastT = performance.now();
  /** The bubbles followed, and those on the screen now (only these are read: a long conversation has hundreds). */
  private followed = new Set<Element>();
  private seen = new Set<Element>();
  private io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) this.seen.add(e.target);
      else this.seen.delete(e.target);
    }
    this.placesStale = true;
  });
  /** The bubbles' places are read again only when something moved (a scroll, a change, a size), and every half second anyway. */
  private listStale = true;
  private placesStale = true;
  private placesAge = 0;
  private timers = new Set<number>();
  private grab: { x: number; y: number; lx: number; ly: number; lt: number; vx: number; vy: number; moved: boolean; id: number } | null = null;
  private off: (() => void)[] = [];
  private readonly still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /** The message it is carried over (it can be set down there). */
  private over: HTMLElement | null = null;

  constructor(private layer: HTMLElement, private who: Who, make: Make) {
    const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), glow = document.createElementNS(ns, "g");
    svg.setAttribute("class", "cyb-pet-svg");
    glow.setAttribute("class", "cyb-pet-glow");
    const gs = {} as Companion["gs"];
    for (const k of ["back", "rig", "front", "fx"] as const) glow.appendChild((gs[k] = document.createElementNS(ns, "g")));
    svg.append((gs.shadow = document.createElementNS(ns, "g")), glow);
    this.gs = gs;
    layer.appendChild(svg);
    this.ghost = document.createElement("div");
    this.ghost.setAttribute("aria-hidden", "true");
    const gsvg = document.createElementNS(ns, "svg");
    gsvg.setAttribute("class", "cyb-pet-svg");
    gsvg.appendChild((this.ghostG = document.createElementNS(ns, "g")));
    this.ghost.appendChild(gsvg);
    layer.parentElement?.appendChild(this.ghost);
    layer.style.setProperty("--h", String(hueOf(who)));
    this.measure();
    this.g.PR = this.perches();
    this.C = make(this.ctx());
    layer.style.setProperty("--th", String(this.C.toyHue));
    for (const k of ["--h", "--th"]) this.ghost.style.setProperty(k, layer.style.getPropertyValue(k));
    this.wire();
    this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    this.timers.forEach((t) => clearTimeout(t));
    this.io.disconnect();
    this.setOver(null);
    this.off.forEach((f) => f());
    this.layer.replaceChildren();
    this.ghost.remove();
  }

  /* ── The world: its layer's size, the bubbles' tops ── */
  /** Its size. */
  private measure() {
    this.g.W = this.layer.clientWidth;
    this.g.H = this.layer.clientHeight;
    this.g.GROUND = this.g.H - 10;
    this.placesStale = true;
  }
  private perches(): Perch[] {
    if (!this.placesStale && ++this.placesAge < 15) return this.g.PR;
    this.placesStale = false;
    this.placesAge = 0;
    if (this.listStale) {
      this.listStale = false;
      const now = new Set((this.layer.parentElement ?? document).querySelectorAll(".msg-bubble"));
      for (const b of now) if (!this.followed.has(b)) this.io.observe(b);
      for (const b of this.followed) if (!now.has(b)) {
        this.io.unobserve(b);
        this.seen.delete(b);
      }
      this.followed = now;
    }
    const l = this.layer.getBoundingClientRect(), out: Perch[] = [];
    for (const b of this.seen) {
      const r = b.getBoundingClientRect(), y = r.top - l.top;
      if (!r.height || y < 12 || y > this.g.GROUND - 24) continue; // only those I see (one scrolled away is no more a floor)
      const L = r.left - l.left, R = r.right - l.left;
      out.push({ x0: L + 10, x1: R - 10, left: L + 4, right: R - 4, y, bottom: r.bottom - l.top, el: b });
    }
    return out;
  }
  private perchOf = (el: Element | null) => (el ? this.g.PR.find((p) => p.el === el) ?? null : null);
  private surfaceBelow = (x: number, y: number) => {
    let s = this.g.GROUND;
    for (const p of this.g.PR) if (x > p.left && x < p.right && p.y >= y - 2 && p.y < s) s = p.y;
    return s;
  };
  private landY = (x: number, py: number, y: number, r: number) => {
    for (const q of this.g.PR) if (x > q.left && x < q.right && py + r <= q.y + 7 && y + r >= q.y) return { y: q.y, el: q.el };
    return y + r >= this.g.GROUND ? { y: this.g.GROUND, el: null } : null;
  };

  /* ── What each of them is given ── */
  private ctx(): Ctx {
    const me = this.me, g = this.g, hold = this.hold;
    const wait = function* (s: number): Gen {
      let t = 0;
      while (t < s) t += yield;
    };
    const until = function* (fn: () => boolean, max = 10): Gen {
      let t = 0;
      while (!fn() && t < max) t += yield;
    };
    return {
      g, me, hold,
      follow(dt, k, d) {
        me.vx += ((hold.x - me.x) * k - me.vx * d) * dt;
        me.vy += ((hold.y - me.y) * k - me.vy * d) * dt;
        me.x += me.vx * dt;
        me.y += me.vy * dt;
      },
      face(e, m = "smile") {
        me.eyes = e;
        me.mouth = m;
      },
      wait, until,
      bit: (txt, x, y) => this.bit(txt, x, y),
      fx: (kind, x, y, vx = 0, vy = 0, life = 0.8, size = 1) => {
        if (this.fxs.length >= 90) this.fxs.shift(); // (never more than that at once)
        this.fxs.push({ kind, x, y, vx, vy, life, max: life, size });
      },
      faceSVG: (cx, cy, o = {}) => this.faceSVG(cx, cy, o),
      shadow: (x, y, w) => {
        const s = this.surfaceBelow(x, y), air = clamp((s - y) / 120, 0, 1);
        return `<ellipse class="shadow" cx="${n(x)}" cy="${n(s + 1)}" rx="${n(w * (1 - air * 0.5))}" ry="${n(2.4 * (1 - air * 0.5))}" opacity="${n(0.35 * (1 - air))}"/>`;
      },
      perchOf: this.perchOf,
      landY: this.landY,
      poke: (x, y) => this.poke(x, y),
    };
  }

  /** A face at (cx, cy): two soft ovals that blink (∩ when shut or happy), a mouth, cheeks when moved. */
  private faceSVG(cx: number, cy: number, o: { s?: number; gap?: number; fx?: number; rot?: number; cheeks?: number; ref?: [number, number] }): string {
    const me = this.me, s = o.s ?? 1, gap = (o.gap ?? 4.2) * s;
    const [rx0, ry0] = o.ref ?? [cx, cy];
    const lx = clamp((me.look.x - rx0) / 60, -1, 1), ly = clamp((me.look.y - ry0) / 60, -1, 1), fx = (o.fx ?? 0) + lx * 1.2 * s, fy = ly * 0.9 * s;
    const open = clamp((me.eyes === "wide" ? 1.15 : 1) * me.blinkOpen, 0, 1.15), sw = n(1.5 * s);
    let e = "";
    for (const side of [-1, 1]) {
      const x = side * gap + fx, y = fy;
      if (me.eyes === "happy") e += `<path class="ln" stroke-width="${sw}" d="M${n(x - 2.1 * s)} ${n(y + 0.5 * s)} q${n(2.1 * s)} ${n(-2.5 * s)} ${n(4.2 * s)} 0"/>`;
      else if (me.eyes === "closed" || open < 0.2) e += `<path class="ln" stroke-width="${sw}" d="M${n(x - 1.7 * s)} ${n(y)} q${n(1.7 * s)} ${n(-1.7 * s)} ${n(3.4 * s)} 0"/>`;
      else if (me.eyes === "dizzy") {
        const a = this.g.T * 9 * side, r = 1.8 * s;
        e += `<path class="ln" stroke-width="${n(1.1 * s)}" d="M${n(x + Math.cos(a) * r)} ${n(y + Math.sin(a) * r)} A${n(r)} ${n(r)} 0 1 1 ${n(x + Math.cos(a + 2.4) * r)} ${n(y + Math.sin(a + 2.4) * r)}"/>`;
      } else e += `<ellipse class="ey" cx="${n(x)}" cy="${n(y)}" rx="${n(1.5 * s)}" ry="${n(1.9 * s * open)}"/>`;
    }
    const mx = fx * 0.8, my = 4.4 * s + fy * 0.4, k = s, w1 = n(1.3 * k);
    const M: Record<string, string> = {
      smile: `<path class="ln" stroke-width="${w1}" d="M${n(mx - 2.4 * k)} ${n(my)} q${n(2.4 * k)} ${n(2.3 * k)} ${n(4.8 * k)} 0"/>`,
      cat: `<path class="ln" stroke-width="${w1}" d="M${n(mx - 3 * k)} ${n(my)} q${n(1.5 * k)} ${n(1.6 * k)} ${n(3 * k)} 0 q${n(1.5 * k)} ${n(1.6 * k)} ${n(3 * k)} 0"/>`,
      o: `<ellipse class="ln gl" stroke-width="${n(1.2 * k)}" cx="${n(mx)}" cy="${n(my + 0.8 * k)}" rx="${n(1.6 * k)}" ry="${n(2 * k)}"/>`,
      flat: `<path class="ln" stroke-width="${n(1.2 * k)}" d="M${n(mx - 2 * k)} ${n(my + 0.6 * k)} h${n(4 * k)}"/>`,
      sad: `<path class="ln" stroke-width="${n(1.2 * k)}" d="M${n(mx - 2.4 * k)} ${n(my + 1.6 * k)} q${n(2.4 * k)} ${n(-2 * k)} ${n(4.8 * k)} 0"/>`,
      laugh: `<path class="fl" d="M${n(mx - 3 * k)} ${n(my - 0.4 * k)} h${n(6 * k)} q0 ${n(4.4 * k)} ${n(-3 * k)} ${n(4.4 * k)} q${n(-3 * k)} 0 ${n(-3 * k)} ${n(-4.4 * k)} z"/>`,
      chomp: `<path class="ln gl" stroke-width="${n(1.2 * k)}" d="M${n(mx - 2.8 * k)} ${n(my - 0.4 * k)} q${n(2.8 * k)} ${n(4.6 * k)} ${n(5.6 * k)} 0 z"/>`,
    };
    const bl = Math.max(me.blush.v, me.eyes === "happy" || me.eyes === "closed" ? 0.6 : 0, o.cheeks ?? 0);
    const ck = bl > 0.05 ? [-1, 1].map((sd) => `<ellipse class="ck" opacity="${n(Math.min(1, bl))}" cx="${n(sd * (gap + 2.8 * s) + fx * 0.8)}" cy="${n(2.6 * s + fy)}" rx="${n(2.3 * s)}" ry="${n(1.3 * s)}"/>`).join("") : "";
    return `<g transform="translate(${n(cx)} ${n(cy)}) rotate(${n(o.rot ?? 0)})">${ck}${e}${M[me.mouth] ?? M.smile}</g>`;
  }

  /** A word it says (« rrr », « z », « miam »): a little text that rises and goes, behind the bubbles too. */
  private bit(txt: string, x: number, y: number) {
    if (this.still) return;
    const e = document.createElement("span");
    e.className = "cyb-pet-bit";
    e.textContent = txt;
    e.style.left = `${x}px`;
    e.style.top = `${y}px`;
    this.layer.appendChild(e);
    e.animate(
      [{ transform: "translate(-50%,0) scale(.6)", opacity: 0 }, { transform: "translate(-50%,-14px) scale(1)", opacity: 1, offset: 0.3 }, { transform: "translate(-50%,-34px) scale(1.1)", opacity: 0 }],
      { duration: 1300, easing: "ease-out" },
    ).finished.then(() => e.remove(), () => e.remove());
  }

  /* ── What it gives off: sparks, rain, splashes ── */
  private stepFx(dt: number) {
    const f = this.fxs;
    for (let i = f.length - 1; i >= 0; i--) {
      const p = f[i];
      p.life -= dt;
      if (p.kind === "rain") {
        const py = p.y;
        p.vy += 600 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const s = this.landY(p.x, py, p.y, 0);
        if (s) {
          f.splice(i, 1);
          for (const d of [-1, 1]) this.fxs.push({ kind: "splash", x: p.x, y: s.y - 1, vx: d * rnd(10, 30), vy: -rnd(40, 90), life: 0.35, max: 0.35, size: 0.7 });
          continue;
        }
      } else if (p.kind === "splash") {
        p.vy += 500 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.96;
        p.vy *= 0.96;
      }
      if (p.life <= 0) f.splice(i, 1);
    }
  }
  private drawFx(): string {
    return this.fxs.map((p) => {
      const o = n(clamp(p.life / p.max, 0, 1)), r = 3.2 * p.size, x = p.x, y = p.y;
      if (p.kind === "spark") return `<path class="fl" opacity="${o}" d="M${n(x)} ${n(y - r)} L${n(x + r * 0.28)} ${n(y - r * 0.28)} L${n(x + r)} ${n(y)} L${n(x + r * 0.28)} ${n(y + r * 0.28)} L${n(x)} ${n(y + r)} L${n(x - r * 0.28)} ${n(y + r * 0.28)} L${n(x - r)} ${n(y)} L${n(x - r * 0.28)} ${n(y - r * 0.28)} Z"/>`;
      if (p.kind === "rain") return `<path class="ln thin" opacity="${o}" d="M${n(x)} ${n(y - 4)} v4"/>`;
      if (p.kind === "bolt") return `<path class="ln" opacity="${o}" d="M${n(x)} ${n(y)} l-3.5 8 h5 l-3.5 9"/>`;
      const d = 1.1 * p.size; // (a dot, as a path too: all of them the same element, reused from one image to the next)
      return `<path class="fl" opacity="${o}" d="M${n(x - d)} ${n(y)} a${n(d)} ${n(d)} 0 1 0 ${n(2 * d)} 0 a${n(d)} ${n(d)} 0 1 0 ${n(-2 * d)} 0"/>`;
    }).join("");
  }

  /* ── Its life: one little program after another ── */
  private choose(): Gen {
    const C = this.C, me = this.me;
    me.sleepy += 1;
    this.asleep = false;
    if (me.sleepy > 9 && Math.random() < 0.5) {
      me.sleepy = 0;
      this.asleep = true;
      return C.B.sleep();
    }
    const opts = C.life.filter(([k]) => k !== this.last);
    let r = Math.random() * opts.reduce((a, [, w]) => a + w, 0);
    for (const [k, w] of opts) if ((r -= w) < 0) {
      this.last = k;
      return C.B[k]();
    }
    return C.B[C.life[0][0]]();
  }
  private interrupt(gen: Gen | null) {
    this.C.calm();
    this.current = gen;
    this.me.sleepy = 0;
    this.asleep = false;
  }

  /* ── The clock: one image every 1/30 s, nothing while the page is hidden ── */
  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    if (document.hidden) {
      this.lastT = now;
      return;
    }
    this.acc += Math.min(0.1, (now - this.lastT) / 1000);
    this.lastT = now;
    if (this.acc < STEP) return;
    const dt = STEP, me = this.me;
    this.acc = 0;
    this.g.T += dt;
    this.g.PR = this.perches();
    if (this.still) { // a still companion
      this.render();
      return;
    }
    if (!me.held) {
      if (!this.current) this.current = this.choose();
      try {
        if (this.current.next(dt).done) this.current = null;
      } catch {
        this.current = null; // (one that goes wrong is simply left: the next one starts)
      }
    }
    me.blinkAt -= dt;
    if (me.blinkAt <= 0) {
      me.blinking = 0.18;
      me.blinkAt = rnd(2, 6);
    }
    if (me.blinking > 0) {
      me.blinking -= dt;
      me.blinkOpen = Math.abs(Math.max(0, me.blinking) - 0.09) / 0.09;
    } else me.blinkOpen = 1;
    if (me.face) me.fv.t = me.face;
    me.fv.step(dt);
    me.blush.step(dt);
    this.C.step(dt, this.g.T);
    this.stepFx(dt);
    if (!this.asleep || ++this.tick % 2 === 0) this.render();
  };
  private render() {
    const r = this.C.draw(this.g.T);
    patch(this.gs.shadow, r.shadow);
    patch(this.gs.back, r.back);
    patch(this.gs.rig, r.rig);
    patch(this.gs.front, r.front);
    patch(this.gs.fx, this.drawFx());
    // behind a message: its outline shows through (fading in and out), nothing drawn otherwise
    const me = this.me, [w, up, down] = this.C.extent, hidden = !me.held && behind(this.g, me.x, me.y + down, w, up + down);
    const a = hidden ? Math.min(1, this.ghostA + 0.2) : Math.max(0, this.ghostA - 0.12);
    if (a > 0) {
      if (!this.ghostA) this.ghost.className = `${this.layer.className.replace("-z-[1]", "")} cyb-pet-ghost`;
      patch(this.ghostG, r.rig + r.front);
      this.ghost.style.opacity = a.toFixed(2);
    } else if (this.ghostA) patch(this.ghostG, "");
    this.ghostA = a;
  }

  /** The message under a point (its layer's px), from the perches read. */
  private bubbleAt(x: number, y: number): HTMLElement | null {
    const p = this.g.PR.find((q) => x > q.left - 6 && x < q.right + 6 && y > q.y - 6 && y < q.bottom + 6);
    return (p?.el as HTMLElement | undefined) ?? null;
  }
  private setOver(b: HTMLElement | null) {
    if (b === this.over) return;
    if (this.over) hover(this.over, this.layer, false);
    this.over = b;
    if (b) hover(b, this.layer, true);
  }

  /* ── Touch: its layer is under the list, so the list's own touches are read, and taken only when on it ── */
  private wire() {
    const box = this.layer.parentElement;
    if (!box) return;
    const at = (e: { clientX: number; clientY: number }): [number, number] => {
      const l = this.layer.getBoundingClientRect();
      return [e.clientX - l.left, e.clientY - l.top];
    };
    const onIt = (e: Event & { clientX: number; clientY: number }) => {
      const t = e.target as Element | null;
      if (t?.closest(NOT_MINE)) return false;
      const [x, y] = at(e);
      return this.C.hit(x, y);
    };
    const touchStart = (e: TouchEvent) => { // on it: no scrolling for this touch (it is carried instead)
      const t = e.touches[0];
      if (e.touches.length === 1 && t && onIt(Object.assign(e, { clientX: t.clientX, clientY: t.clientY }))) e.preventDefault();
    };
    const down = (e: PointerEvent) => {
      if (this.grab || !e.isPrimary || !onIt(e)) return;
      e.preventDefault();
      const [x, y] = at(e);
      this.grab = { x, y, lx: x, ly: y, lt: performance.now(), vx: 0, vy: 0, moved: false, id: e.pointerId };
      try {
        box.setPointerCapture(e.pointerId);
      } catch {
        /* (already gone) */
      }
    };
    const move = (e: PointerEvent) => {
      const gr = this.grab;
      if (!gr || e.pointerId !== gr.id) return;
      const [x, y] = at(e), now = performance.now(), dtp = Math.max(0.008, (now - gr.lt) / 1000);
      gr.vx = lerp(gr.vx, (x - gr.lx) / dtp, 0.5);
      gr.vy = lerp(gr.vy, (y - gr.ly) / dtp, 0.5);
      gr.lx = x;
      gr.ly = y;
      gr.lt = now;
      if (!gr.moved && Math.hypot(x - gr.x, y - gr.y) > 8) {
        gr.moved = true;
        this.interrupt(null);
        this.me.held = true;
        this.me.vx = this.me.vy = 0;
        this.C.grab(x, y);
      }
      if (gr.moved) {
        this.C.drag(x, y, gr.vx, gr.vy);
        this.setOver(this.bubbleAt(x, y));
      }
    };
    const up = (e: PointerEvent) => {
      const gr = this.grab;
      if (!gr || e.pointerId !== gr.id) return;
      this.grab = null;
      if (this.still) return;
      if (!gr.moved) {
        this.interrupt(this.C.petted(gr.x, gr.y));
        this.poke(gr.x, gr.y);
      } else {
        this.me.held = false;
        const b = this.over;
        this.setOver(null);
        if (b) { // set down on a message: the message feels it, and it goes onto it
          touch(b, this.layer, this.who);
          this.poke(gr.lx, gr.ly);
          this.current = this.C.droppedOn(b);
        } else this.current = this.C.drop(gr.vx, gr.vy);
      }
    };
    box.addEventListener("touchstart", touchStart, { passive: false, capture: true });
    box.addEventListener("pointerdown", down, true);
    box.addEventListener("pointermove", move, true);
    box.addEventListener("pointerup", up, true);
    box.addEventListener("pointercancel", up, true);
    const ro = new ResizeObserver(() => this.measure());
    ro.observe(this.layer);
    // The bubbles' places: stale when the list scrolls or changes (not for my own words, in my layer).
    const scrolled = () => (this.placesStale = true);
    box.addEventListener("scroll", scrolled, { capture: true, passive: true });
    const mo = new MutationObserver((records) => {
      if (records.some((m) => !this.layer.contains(m.target))) this.listStale = this.placesStale = true;
    });
    mo.observe(box, { childList: true, subtree: true });
    // The conversation: a message of hers (it goes to it), her writing (it waits by the box).
    const offScene = onScene((ev) => {
      if (this.still || this.me.held) return;
      if (ev.type === "msg" && ev.side === "her") {
        const t = window.setTimeout(() => {
          this.timers.delete(t);
          const b = document.getElementById(`msg-${ev.id}`)?.querySelector(".msg-bubble");
          if (b) {
            this.listStale = this.placesStale = true;
            this.interrupt(this.C.message(b));
          }
        }, 160);
        this.timers.add(t);
      } else if (ev.type === "typing" && ev.side === "her" && ev.on) this.interrupt(this.C.typing());
    });
    this.off.push(
      () => box.removeEventListener("touchstart", touchStart, { capture: true }),
      () => box.removeEventListener("pointerdown", down, true),
      () => box.removeEventListener("pointermove", move, true),
      () => box.removeEventListener("pointerup", up, true),
      () => box.removeEventListener("pointercancel", up, true),
      () => ro.disconnect(),
      () => box.removeEventListener("scroll", scrolled, { capture: true }),
      () => mo.disconnect(),
      offScene,
    );
  }
  private poke(x: number, y: number) {
    const l = this.layer.getBoundingClientRect();
    pokeScene("react", { side: "me", x: l.left + x, y: l.top + y, k: 1 });
  }
}
