import type { Who } from "../codes";
import { hueOf } from "../draw";
import { onScene } from "../../scene/sceneBus";
import { pokeScene } from "../../scene/SceneLayer";
import { patch } from "./patcher";
import { hover, touch } from "./bubbleTouch";
import { Stage } from "./stage";
import { behind } from "./nav";
import { Spring, clamp, lerp, rnd, pick, n, type Ctx, type FxKind, type Gen, type GlassKind, type Make, type Me, type Pal, type Perch, type PetDef, type PrankKind, type World } from "./kit";
import { liteOn } from "../../../../lib/lite";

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

/** One image every STEP s: 30 a second, 20 when the phone saves its battery (lib/lite.ts). */
const STEP = liteOn() ? 1 / 20 : 1 / 30;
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

/** (✦) Its trips to the other phone (voyage.ts says where it is): what the engine is told and tells. */
export interface CompanionTrips {
  /** The edge toward the other phone, and whether it is open now (null: no one there). */
  edge?: () => { side: "left" | "right"; open: boolean } | null;
  /** Thrown out by that edge (or gone home by it), at height y (0 top … 1 bottom); « visit »: it went by itself. */
  onLeave?: (y: number, trip: "toss" | "visit") => void;
  /** Coming in by an edge, with its word on arriving: back home (« home », or « shut »: her edge was shut),
   *  thrown here (« toss »: bumped, it tries to go back, gives up), or by itself (« visit »: hands on the edge, a peek). */
  enter?: { side: "left" | "right"; y: number; hello: string; how: "home" | "shut" | "toss" | "visit" };
  /** It is a guest here (it plays its tricks on the messages of the one it visits). */
  guest?: boolean;
}
export interface CompanionHandle {
  stop(): void;
  /** Goes out by its edge (« à plus ! »): called back, or its visit is over. */
  leave(): void;
  /** Goes to see the other one by itself (the way out of a visit: to the edge, a wave, over it). */
  visit(): void;
}

export async function startCompanion(layer: HTMLElement, who: Who, trips: CompanionTrips = {}): Promise<CompanionHandle> {
  const { make } = await LOAD[who]();
  return new Companion(layer, who, make, trips);
}

/** The companions in each layer (mine, and a visitor): they find each other when one arrives. */
const TOGETHER = new WeakMap<HTMLElement, Set<Companion>>();
/** How fast a throw toward the other phone must be (px/s) to go through the edge. */
const THROW = 650, FLY = 1100;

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
  private svg: SVGSVGElement;
  private bits = new Set<HTMLElement>();
  /** An invisible hand that carries it (out through its edge, or in from it): from, to, in how long, then. */
  private hand: { x0: number; y0: number; x1: number; y1: number; t: number; dur: number; then: () => void } | null = null;
  /** Gone (out by its edge): nothing more until it is stopped. */
  private gone = false;
  private friend: Companion | null = null;
  private leaveAfter = false;
  /** What it is given (made once). */
  private cx!: Ctx;
  /** A little scene played over its life (a peek at the edge, a gentle way out): it may hold it. */
  private script: Gen | null = null;
  /** Its two hands on the edge of the screen while it peeks (k: how much they show). */
  private paws: { x: number; y: number; dir: number; k: number; kt: number } | null = null;
  /** The bump on its head (thrown here), s left. */
  private bumpT = 0;
  /** Marks on the glass (they fade). */
  private marks: { kind: GlassKind; x: number; y: number; x2: number; y2: number; t: number; life: number }[] = [];
  /** A guest: its next trick on their messages, its next game with the other one (its clock, s). */
  private nextPrank = rnd(10, 18);
  private nextPlay = rnd(40, 60);
  /** The message it is playing a trick on (taken off if it is caught). */
  private prankEl: { el: HTMLElement; kind: PrankKind; t: number } | null = null;
  private pranking = false;
  /** Its stunts on the conversation itself (tints, words written again, the header). */
  private stage!: Stage;
  /** Over the header (its drawing moved to a layer over the whole conversation), while it sits up there. */
  private top: HTMLElement | null = null;

  constructor(private layer: HTMLElement, private who: Who, make: Make, private trips: CompanionTrips = {}) {
    const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), glow = document.createElementNS(ns, "g");
    svg.setAttribute("class", "cyb-pet-svg");
    glow.setAttribute("class", "cyb-pet-glow");
    const gs = {} as Companion["gs"];
    for (const k of ["back", "rig", "front", "fx"] as const) glow.appendChild((gs[k] = document.createElementNS(ns, "g")));
    svg.append((gs.shadow = document.createElementNS(ns, "g")), glow);
    this.gs = gs;
    this.svg = svg;
    layer.appendChild(svg);
    this.ghost = document.createElement("div");
    this.ghost.setAttribute("aria-hidden", "true");
    const gsvg = document.createElementNS(ns, "svg");
    gsvg.setAttribute("class", "cyb-pet-svg");
    gsvg.appendChild((this.ghostG = document.createElementNS(ns, "g")));
    this.ghost.appendChild(gsvg);
    layer.parentElement?.appendChild(this.ghost);
    // Its colours on its own drawing (a visitor has its own beside mine), unless the theme's are wanted.
    const theme = layer.classList.contains("cyb-host--theme");
    this.measure();
    this.g.PR = this.perches();
    this.stage = new Stage(layer, () => getComputedStyle(this.svg).getPropertyValue("--h").trim());
    this.cx = this.ctx();
    this.C = make(this.cx);
    for (const el of [svg, this.ghost]) {
      if (!theme) el.style.setProperty("--h", String(hueOf(who)));
      el.style.setProperty("--th", String(this.C.toyHue));
    }
    let all = TOGETHER.get(layer);
    if (!all) TOGETHER.set(layer, (all = new Set()));
    all.add(this);
    this.wire();
    if (trips.enter) this.comeIn(trips.enter);
    this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    this.timers.forEach((t) => clearTimeout(t));
    this.io.disconnect();
    this.setOver(null);
    this.off.forEach((f) => f());
    this.unprank();
    this.stage.clear();
    this.top?.remove();
    this.svg.remove();
    this.bits.forEach((b) => b.remove());
    this.ghost.remove();
    TOGETHER.get(this.layer)?.delete(this);
    if (this.friend?.friend === this) this.friend.friend = null;
  }

  /* ── Trips: carried by an invisible hand out through its edge, or in from it ── */
  /** Out by its edge, fast, sparks behind; then it is gone (the other phone takes it). */
  private launch(dir: number) {
    const me = this.me, x1 = dir < 0 ? -70 : this.g.W + 70;
    this.interrupt(null);
    this.setOver(null);
    me.held = true;
    this.C.grab(me.x, me.y);
    this.hand = {
      x0: me.x, y0: me.y, x1, y1: clamp(me.y, 40, this.g.GROUND - 40), t: 0, dur: Math.max(0.2, Math.abs(x1 - me.x) / FLY),
      then: () => {
        this.gone = true;
        this.svg.style.opacity = "0";
        this.trips.onLeave?.(clamp(me.y / Math.max(1, this.g.H), 0, 1), "toss");
      },
    };
  }
  /** Carried by the invisible hand to (x, y) in dur s (from where it is). */
  private *carry(x: number, y: number, dur: number): Gen {
    let done = false;
    const me = this.me;
    this.hand = { x0: this.hand ? lerp(this.hand.x0, this.hand.x1, 1) : me.x, y0: this.hand ? this.hand.y1 : me.y, x1: x, y1: y, t: 0, dur, then: () => (done = true) };
    while (!done) yield;
  }
  private letGo(next: Gen | null) {
    this.hand = null;
    this.me.held = false;
    this.current = next;
  }
  /** In from an edge: held out of sight a moment (its body gathers there), then in, its way (see enter). */
  private comeIn(e: NonNullable<CompanionTrips["enter"]>) {
    const me = this.me, dir = e.side === "left" ? 1 : -1, x0 = dir > 0 ? -40 : this.g.W + 40, y = clamp(e.y * this.g.H, 90, this.g.GROUND - 90);
    me.held = true;
    this.svg.style.opacity = "0";
    this.C.grab(x0, y);
    this.hand = { x0, y0: y, x1: x0, y1: y, t: 0, dur: 0.4, then: () => {} };
    this.script = e.how === "visit" ? this.peekIn(dir, y, e.hello) : this.flyIn(dir, x0, y, e);
  }
  /** Thrown in (or back home): fast through the edge, let go, it falls its way. */
  private *flyIn(dir: number, x0: number, y: number, e: NonNullable<CompanionTrips["enter"]>): Gen {
    yield* this.cx.wait(0.4);
    this.svg.style.opacity = "";
    yield* this.carry(x0 + dir * 130, y - 20, 0.28);
    this.bit(e.hello, this.me.x, this.me.y - 40);
    const self = this, dropped = this.C.drop(dir * 420, -160);
    this.letGo(
      (function* (): Gen {
        if (e.how === "toss") { // (not all its landing: it is in a hurry to go back)
          let step = 0;
          for (let t = 0; t < 2.4; t += step) {
            if (dropped.next(step).done) break;
            step = yield;
          }
        }
        else yield* dropped;
        if (e.how === "toss") { // bumped by the trip; it wants to go back: the edge it came by is shut from this side
          self.bumpT = 7;
          self.me.blush.t = 0;
          yield* self.cx.wait(0.5);
          yield* self.C.stuck(dir > 0 ? -1 : 1);
        }
        yield* self.greet();
      })(),
    );
  }
  /** By itself: two hands on the edge, its head peeks out, it blinks, looks, hides, peeks again, climbs over: « coucou ». */
  private *peekIn(dir: number, y: number, hello: string): Gen {
    const me = this.me, [w] = this.C.extent, edge = dir > 0 ? 0 : this.g.W, out = edge - dir * w, wait = this.cx.wait;
    yield* wait(0.4);
    this.hand = { x0: out, y0: y, x1: out, y1: y, t: 0, dur: 0.1, then: () => {} };
    this.svg.style.opacity = "";
    this.paws = { x: edge, y: y - 6, dir, k: 0, kt: 1 };
    yield* wait(rnd(0.6, 1));
    me.look = { x: this.g.W / 2, y };
    yield* this.carry(edge + dir * w * 0.08, y, 0.5); // one eye…
    yield* wait(0.5);
    me.blinking = 0.18;
    yield* wait(0.5);
    me.look = { x: this.g.W / 2, y: y - 120 };
    yield* wait(0.6);
    yield* this.carry(out, y + 4, 0.25); // shy: back behind the edge
    this.paws.kt = 0.55;
    yield* wait(rnd(0.8, 1.4));
    this.paws.kt = 1;
    this.cx.face("wide", "o");
    yield* this.carry(edge + dir * w * 0.25, y - 10, 0.4); // again, a little more
    me.blinking = 0.18;
    yield* wait(0.35);
    me.blinking = 0.18;
    yield* wait(0.5);
    this.cx.face("happy", "laugh");
    this.paws.kt = 0;
    yield* this.carry(edge + dir * w * 1.3, y - 24, 0.32); // over the edge
    this.paws = null;
    this.bit(hello, me.x, me.y - 40);
    const self = this, dropped = this.C.drop(dir * 90, -140);
    this.letGo(
      (function* (): Gen {
        yield* dropped;
        yield* self.greet();
      })(),
    );
  }
  private other(): Companion | null {
    return [...(TOGETHER.get(this.layer) ?? [])].find((c) => c !== this && !c.gone) ?? null;
  }
  private pal(of: Companion): Pal {
    return { who: of.who, me: of.me, reach: (kind) => !of.gone && !of.me.held && of.interrupt(of.C.playedWith(kind, this.me)) };
  }
  /** Another one lives here: it goes to it, they look at each other, a heart, and one of them starts its game. */
  private *greet(): Gen {
    const other = this.other();
    if (!other) return;
    this.friend = other;
    other.friend = this;
    const a = this.me, b = other.me, side = a.x < b.x ? -1 : 1;
    yield* this.C.goTo(clamp(b.x + side * 52, 30, this.g.W - 30), b.y);
    if (other.gone) return;
    a.look = { x: b.x, y: b.y };
    b.look = { x: a.x, y: a.y };
    a.face = Math.sign(b.x - a.x) || 1;
    b.face = -a.face;
    const mx = (a.x + b.x) / 2, my = Math.min(a.y, b.y);
    this.bit("♡", mx, my - 46);
    for (let i = 0; i < 10; i++) this.spark(mx + rnd(-20, 20), my - 10 + rnd(-14, 14), rnd(-50, 50), rnd(-60, 10), 0.8, rnd(0.6, 1));
    yield* this.cx.wait(0.8);
    this.nextPlay = this.g.T + rnd(45, 70);
    if (Math.random() < 0.5) yield* this.C.play(this.pal(other));
    else {
      other.interrupt(other.C.play(other.pal(this)));
      yield* this.cx.wait(3);
    }
  }
  private spark(x: number, y: number, vx: number, vy: number, life: number, size: number) {
    if (this.fxs.length >= 90) this.fxs.shift();
    this.fxs.push({ kind: "spark", x, y, vx, vy, life, max: life, size });
  }
  /** Goes out by its edge: called back, or its visit is over (thrown here: out fast; come by itself: the way it came). */
  leave(): void {
    const e = this.trips.edge?.();
    if (!e || this.gone) return;
    if (this.hand || this.script) { // (busy arriving or greeting: right after)
      this.leaveAfter = true;
      return;
    }
    const dir = e.side === "left" ? -1 : 1;
    if (this.trips.enter?.how === "visit") {
      this.interrupt(null);
      this.script = this.peekOut(dir);
      return;
    }
    this.bit("à plus !", this.me.x, this.me.y - 40);
    const t = window.setTimeout(() => {
      this.timers.delete(t);
      if (!this.gone && !this.hand) this.launch(dir);
    }, 600);
    this.timers.add(t);
  }
  /** Back the way it came: to the edge, a wave, over it; its hands last, then nothing. */
  private *peekOut(dir: number): Gen {
    const me = this.me, [w] = this.C.extent, edge = dir < 0 ? 0 : this.g.W;
    this.unprank();
    yield* this.C.goTo(edge - dir * 40, clamp(me.y, 90, this.g.GROUND - 40));
    me.face = -dir;
    this.bit("à plus !", me.x, me.y - 40);
    yield* this.C.petted(me.x, me.y);
    me.held = true;
    this.C.grab(me.x, me.y);
    this.hand = { x0: me.x, y0: me.y, x1: me.x, y1: me.y, t: 0, dur: 0.1, then: () => {} };
    this.paws = { x: edge, y: me.y - 6, dir: -dir, k: 0, kt: 1 };
    yield* this.carry(edge + dir * w, me.y + 6, 0.45);
    yield* this.cx.wait(0.5);
    this.paws.kt = 0;
    yield* this.cx.wait(0.5);
    this.paws = null;
    this.gone = true;
    this.svg.style.opacity = "0";
    this.trips.onLeave?.(clamp(me.y / Math.max(1, this.g.H), 0, 1), "visit");
  }
  /** Goes to see the other one by itself. */
  visit(): void {
    const e = this.trips.edge?.();
    if (!e?.open || this.gone || this.hand || this.script || this.me.held) return;
    this.interrupt(null);
    this.script = this.peekOut(e.side === "left" ? -1 : 1);
  }

  /* ── Its tricks on their messages (a guest), and being caught ── */
  private unprank() {
    const p = this.prankEl;
    if (!p) return;
    p.el.classList.remove("cyb-prank", `cyb-prank--${p.kind}`);
    this.prankEl = null;
  }
  private *trick(b: Element | null, name?: string): Gen {
    this.pranking = true;
    try {
      yield* (b ? this.C.prank(b) : this.C.tricks[name!]());
    } finally {
      this.pranking = false;
    }
  }
  /** Over the header or back: its drawing moves to a layer over the whole conversation (and back). */
  private setFree(on: boolean) {
    const app = this.layer.closest(".msg-app") as HTMLElement | null;
    if (!app) return;
    if (on) {
      if (!this.top) {
        this.top = document.createElement("div");
        this.top.className = "cyb-pet-top";
        this.top.setAttribute("aria-hidden", "true");
        app.appendChild(this.top);
      }
      const l = this.layer.getBoundingClientRect(), a = app.getBoundingClientRect();
      this.svg.style.setProperty("--h", getComputedStyle(this.svg).getPropertyValue("--h").trim());
      this.svg.style.transform = `translate(${l.left - a.left}px, ${l.top - a.top}px)`;
      this.svg.style.contain = "none"; // (its drawing goes above its own box, over the header: not cut off)
      this.top.appendChild(this.svg);
    } else if (this.svg.parentElement !== this.layer) {
      this.svg.style.transform = "";
      this.svg.style.contain = "";
      this.layer.appendChild(this.svg);
    }
  }
  /** Up on the header: to below it, a hop up onto the photo (or the name), a while there, and back down. */
  private *onHeader(which: "photo" | "name", how: "sit" | "hat" | "eclipse", sec: number, then?: () => void): Gen {
    const spot = this.stage.header()[which];
    if (!spot) return;
    const me = this.me, [, up, down] = this.C.extent, cx = clamp(spot.x + spot.width / 2, 24, this.g.W - 24);
    yield* this.C.goTo(cx, 46);
    const self = this;
    let done = false;
    this.script = (function* (): Gen {
      self.setFree(true);
      me.held = true;
      self.C.grab(me.x, me.y);
      self.hand = { x0: me.x, y0: me.y, x1: me.x, y1: me.y, t: 0, dur: 0.05, then: () => {} };
      const ty = how === "hat" ? spot.y + Math.max(4, down * 0.5) : spot.y + spot.height / 2 + (up - down) / 2; // (its middle on the photo, or on top of it)
      yield* self.carry(cx, Math.min(me.y, ty) - 34, 0.32);
      yield* self.carry(cx, ty, 0.26);
      const el = self.stage.headerEl(which);
      if (which === "photo") self.stage.mark(el, how === "eclipse" ? "cyb-photo-eclipse" : how === "hat" ? "cyb-photo-hat" : "cyb-photo-taken", sec);
      then?.();
      for (let t = 0; t < sec; t += yield) if (self.hand) self.hand.y1 = ty + Math.sin(t * 3) * 1.5; // (it settles, breathes)
      yield* self.carry(cx, ty - 26, 0.25);
      yield* self.carry(cx, 60, 0.35);
      self.hand = null;
      me.held = false;
      self.setFree(false);
      done = true;
    })();
    while (!done) yield;
  }

  /* ── The world: its layer's size, the bubbles' tops ── */
  /** Its size. */
  private measure() {
    this.g.W = this.layer.clientWidth;
    this.g.H = this.layer.clientHeight;
    this.g.GROUND = this.g.H - 10;
    this.placesStale = true;
    // Against the floor as it was before the keyboard started moving: it may slide in several steps.
    if (!this.settled) this.settled = this.g.GROUND;
    else if (Math.abs(this.g.GROUND - this.settled) >= 80) {
      const before = this.settled;
      this.settled = this.g.GROUND;
      this.floorMoved(before);
    }
  }
  /** The floor last reacted to (see measure). */
  private settled = 0;
  /**
   * The keyboard came or went (the conversation shrank or grew a lot under it): it is never left
   * under the keys. Up: a startled leap to stay above it. Down: it falls to the new floor. Not while
   * held, arriving or leaving, nor when it is still.
   */
  private floorMoved(before: number) {
    const d = this.g.GROUND - before, me = this.me;
    if (this.still || me.held || this.script || this.gone) return;
    if (d < 0 && me.y > this.g.GROUND - 40) {
      me.y = Math.min(me.y, this.g.GROUND);
      this.bit(pick(["oh !", "hop !", "ouh là"]), me.x, me.y - 40);
      this.interrupt(this.C.drop(rnd(-80, 80), -380));
    } else if (d > 0 && me.y >= before - 40) this.interrupt(this.C.drop(0, 0));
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
      glass: (kind, x, y, x2 = 0, y2 = 0) => {
        if (this.marks.length >= 40) this.marks.shift();
        this.marks.push({ kind, x, y, x2, y2, t: 0, life: kind === "knock" ? 0.6 : kind === "palm" ? 3.5 : kind === "fog" ? 3 : kind === "drop" ? rnd(2, 3.5) : kind === "line" || kind === "rainbow" ? 4.5 : kind === "heart" ? 4 : 4.5 });
      },
      screen: (kind, sec) => this.stage.screen(kind, sec),
      mark: (el, cls, sec) => this.stage.mark(el ?? this.layer.parentElement, cls, sec),
      rewrite: (el, font, sec, how) => {
        const at = this.stage.rewrite(el, font, sec, how);
        if (!at) return null;
        const l = this.layer.getBoundingClientRect(), b = (this.layer.parentElement ?? this.layer).getBoundingClientRect();
        return { x: at.x + b.left - l.left, y: at.y + b.top - l.top };
      },
      onHeader: (which, how, sec, then) => this.onHeader(which, how, sec, then),
      headerEl: (which) => this.stage.headerEl(which),
      prankOn: (b, kind, sec) => {
        const el = b as HTMLElement;
        this.unprank();
        el.style.setProperty("--cyb-pet-h", getComputedStyle(this.svg).getPropertyValue("--h").trim());
        el.classList.add("cyb-prank", `cyb-prank--${kind}`);
        this.prankEl = { el, kind, t: sec };
      },
      theirs: () => this.g.PR.filter((p) => p.el.closest(this.trips.guest ? ".msg-out" : ".msg-in")),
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
    for (const k of ["--h", "--th"]) if (this.svg.style.getPropertyValue(k)) e.style.setProperty(k, this.svg.style.getPropertyValue(k));
    this.layer.appendChild(e);
    this.bits.add(e);
    e.animate(
      [{ transform: "translate(-50%,0) scale(.6)", opacity: 0 }, { transform: "translate(-50%,-14px) scale(1)", opacity: 1, offset: 0.3 }, { transform: "translate(-50%,-34px) scale(1.1)", opacity: 0 }],
      { duration: 1300, easing: "ease-out" },
    ).finished.then(() => (e.remove(), this.bits.delete(e)), () => (e.remove(), this.bits.delete(e)));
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

  /** Marks on the glass: palms pressed, knocks (a ring that opens), breath, a smear of jelly. */
  private drawMarks(): string {
    return this.marks.map((m) => {
      const k = m.t / m.life, o = 1 - k, x = m.x, y = m.y;
      if (m.kind === "knock") return `<circle class="ln thin" cx="${n(x)}" cy="${n(y)}" r="${n(3 + k * 14)}" opacity="${n(o * 0.9)}"/>`;
      if (m.kind === "fog") return `<ellipse class="gl" cx="${n(x)}" cy="${n(y)}" rx="${n(13 + k * 3)}" ry="${n(9 + k * 2)}" opacity="${n(o * 0.9)}"/>`;
      if (m.kind === "smear") return `<rect class="gl" x="${n(x - 5)}" y="${n(y)}" width="10" height="${n(10 + k * 34)}" rx="5" opacity="${n(o * 0.8)}"/>`;
      if (m.kind === "drop") { const yy = y + k * k * 60; return `<path class="ln thin" opacity="${n(o * 0.9)}" d="M${n(x)} ${n(yy - 10 - k * 14)} L${n(x)} ${n(yy)}"/><circle class="gl" cx="${n(x)}" cy="${n(yy)}" r="2.2" opacity="${n(o)}"/>`; }
      if (m.kind === "line") { const g2 = clamp(m.t / 0.6, 0, 1); return `<path class="ln thin" stroke-dasharray="2 3" opacity="${n(o * 0.8)}" d="M${n(x)} ${n(y)} L${n(lerp(x, m.x2, g2))} ${n(lerp(y, m.y2, g2))}"/>`; }
      if (m.kind === "heart") { const g2 = clamp(m.t / 0.9, 0, 1); return `<path class="ln" stroke-width="1.6" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${n(1 - g2)}" opacity="${n(o)}" d="M${n(x)} ${n(y + 6)} C${n(x - 12)} ${n(y - 2)} ${n(x - 7)} ${n(y - 11)} ${n(x)} ${n(y - 5)} C${n(x + 7)} ${n(y - 11)} ${n(x + 12)} ${n(y - 2)} ${n(x)} ${n(y + 6)} Z"/>`; }
      if (m.kind === "rainbow") { const g2 = clamp(m.t / 1, 0, 1), r = m.x2; return [1, 2, 3, 4].map((a, i) => `<path class="arc-${a}" fill="none" stroke-width="3" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${n(1 - g2)}" opacity="${n(o * 0.7)}" d="M${n(x - r + i * 4)} ${n(y)} A${n(r - i * 4)} ${n(r - i * 4)} 0 0 1 ${n(x + r - i * 4)} ${n(y)}"/>`).join(""); }
      const fingers = [-4.5, -1.5, 1.5, 4.5].map((dx, i) => `<ellipse cx="${n(x + dx)}" cy="${n(y - 8 - (i === 1 || i === 2 ? 1.5 : 0))}" rx="1.5" ry="2.6"/>`).join("");
      return `<g class="gl" opacity="${n(o * 0.95)}"><ellipse cx="${n(x)}" cy="${n(y)}" rx="5.5" ry="6.5"/>${fingers}</g>`;
    }).join("");
  }
  /** The bump on its head after being thrown here, and the little stars that turn round it. */
  private drawBump(): string {
    if (this.bumpT <= 0) return "";
    const me = this.me, [, up] = this.C.extent, x = me.x + me.face * 4, y = me.y - up + 3, o = clamp(this.bumpT, 0, 1), t = this.g.T * 4;
    const stars = [0, 1, 2].map((i) => {
      const a = t + (i * Math.PI * 2) / 3, sx = x + Math.cos(a) * 12, sy = y - 6 + Math.sin(a) * 3.5, r = 2.2;
      return `<path class="fl" d="M${n(sx)} ${n(sy - r)} L${n(sx + r * 0.3)} ${n(sy - r * 0.3)} L${n(sx + r)} ${n(sy)} L${n(sx + r * 0.3)} ${n(sy + r * 0.3)} L${n(sx)} ${n(sy + r)} L${n(sx - r * 0.3)} ${n(sy + r * 0.3)} L${n(sx - r)} ${n(sy)} L${n(sx - r * 0.3)} ${n(sy - r * 0.3)} Z"/>`;
    }).join("");
    return `<g opacity="${n(o)}"><circle class="ln bd" stroke-width="1.6" cx="${n(x)}" cy="${n(y)}" r="3.6"/><circle class="gl" cx="${n(x)}" cy="${n(y)}" r="3.6"/>${stars}</g>`;
  }
  /** Its two little hands holding the edge of the screen while it peeks. */
  private drawPaws(): string {
    const p = this.paws;
    if (!p || p.k < 0.02) return "";
    return [-1, 1].map((s) => {
      const y = p.y + s * 9, w = 9 * p.k, x0 = p.dir > 0 ? p.x : p.x - w, d = `M${n(x0)} ${n(y - 3.2)} h${n(w)} a3.2 3.2 0 0 1 0 6.4 h${n(-w)} z`;
      const knuckles = [1, 2].map((i) => `<path class="ln thin" d="M${n(p.dir > 0 ? x0 + w - i * 2.6 : x0 + i * 2.6)} ${n(y - 2.4)} v4.8"/>`).join("");
      return `<path class="ln bd" stroke-width="1.6" d="${d}"/><path class="gl" d="${d}"/>${p.k > 0.6 ? knuckles : ""}`;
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
    if (this.g.T > this.nextPrank) { // one of its tricks, now and then (a guest more often than the one who lives here)
      this.nextPrank = this.g.T + (this.trips.guest ? rnd(25, 40) : rnd(60, 100));
      const names = Object.keys(C.tricks), theirs = this.cx.theirs().filter((p) => p.y > 60 && p.y < this.g.GROUND - 60);
      if (names.length && (Math.random() < 0.65 || !theirs.length)) return this.trick(null, pick(names));
      if (theirs.length) return this.trick(pick(theirs).el);
    }
    const friend = this.friend && !this.friend.gone ? this.friend : null;
    if (friend && this.g.T > this.nextPlay) { // with the other one: its game, now and then
      this.nextPlay = this.g.T + rnd(45, 70);
      return C.play(this.pal(friend));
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
    this.pranking = false;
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
    if (this.gone) return;
    this.g.PR = this.perches();
    if (this.still) { // a still companion
      this.render();
      return;
    }
    if (this.script) {
      try {
        if (this.script.next(dt).done) this.script = null;
      } catch {
        this.script = null;
      }
    }
    const h = this.hand;
    if (h) { // carried by the invisible hand
      h.t += dt;
      const u = clamp(h.t / h.dur, 0, 1), x = lerp(h.x0, h.x1, u), y = lerp(h.y0, h.y1, u);
      this.C.drag(x, y, (h.x1 - h.x0) / h.dur, (h.y1 - h.y0) / h.dur);
      if (Math.abs(h.x1 - h.x0) > 200 && Math.random() < 0.8) this.spark(me.x + rnd(-6, 6), me.y + rnd(-6, 6), rnd(-20, 20), rnd(-20, 20), 0.5, rnd(0.6, 1));
      if (u >= 1) h.then();
    }
    if (this.paws) this.paws.k = lerp(this.paws.k, this.paws.kt, 0.25);
    if (this.bumpT > 0) this.bumpT -= dt;
    for (let i = this.marks.length - 1; i >= 0; i--) if ((this.marks[i].t += dt) > this.marks[i].life) this.marks.splice(i, 1);
    if (this.prankEl && (this.prankEl.t -= dt) <= 0) this.unprank();
    this.stage.step(dt);
    if (this.leaveAfter && !this.hand && !this.script) {
      this.leaveAfter = false;
      this.leave();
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
    patch(this.gs.front, r.front + this.drawBump() + this.drawPaws());
    patch(this.gs.fx, this.drawMarks() + this.drawFx());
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
    if (this.over) hover(this.over, this.svg, false);
    this.over = b;
    if (b) hover(b, this.svg, true);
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
      if (this.grab || this.gone || this.hand || this.script || !e.isPrimary || !onIt(e)) return;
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
        if (this.pranking) { // caught in the middle of a trick!
          this.unprank();
          this.stage.clear();
          this.pranking = false;
          this.nextPrank = this.g.T + rnd(40, 60);
          this.interrupt(this.C.caught());
          return;
        }
        this.interrupt(this.C.petted(gr.x, gr.y));
        this.poke(gr.x, gr.y);
      } else {
        this.me.held = false;
        const b = this.over;
        this.setOver(null);
        const edge = this.trips.edge?.(), dir = edge ? (edge.side === "left" ? -1 : 1) : 0;
        if (!b && edge && Math.sign(gr.vx) === dir && Math.abs(gr.vx) > THROW && Math.abs(gr.vx) > Math.abs(gr.vy)) {
          if (edge.open) { // thrown to the other phone: through the edge
            this.launch(dir);
            return;
          }
          this.bit("toc toc", dir < 0 ? 34 : this.g.W - 34, gr.ly - 30); // no one there now: the edge stays shut
        }
        if (b) { // set down on a message: the message feels it, and it goes onto it
          touch(b, this.svg, this.who);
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
