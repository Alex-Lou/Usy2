/*
 * (✦) The companion's small tools, shared by all six (engine.ts runs them; miko.ts … nuage.ts are
 * their bodies). No drawing, no colour here: their colours are the layer's (cybwuji.css).
 */

/** A little program of its life: one step per image; `yield` gives back the time gone (s). */
export type Gen = Generator<undefined, void, number>;

/** A follower with a spring: it goes to `t`, overshoots a little, settles. */
export class Spring {
  v: number;
  t: number;
  vel = 0;
  constructor(v: number, public k = 90, public d = 16) {
    this.v = v;
    this.t = v;
  }
  step(dt: number): number {
    const a = this.k * (this.t - this.v) - this.d * this.vel;
    this.vel += a * dt;
    this.v += this.vel * dt;
    return this.v;
  }
  kick(v: number): void {
    this.vel += v;
  }
}

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export const pick = <T>(l: T[]): T => l[Math.floor(Math.random() * l.length)];
/** A number for the drawing (one decimal). */
export const n = (v: number) => v.toFixed(1);
export const DEG = Math.PI / 180;
/** Weight (px/s²). */
export const G = 1100;

/** Two bones from (ax, ay) to (tx, ty): the joint, and the end (kept within reach). */
export function ik(ax: number, ay: number, tx: number, ty: number, l1: number, l2: number, bend: number): [number, number, number, number] {
  let dx = tx - ax, dy = ty - ay, d = Math.hypot(dx, dy);
  const max = l1 + l2 - 0.01;
  if (d > max) {
    tx = ax + (dx / d) * max;
    ty = ay + (dy / d) * max;
    dx = tx - ax;
    dy = ty - ay;
    d = max;
  }
  d = Math.max(d, 0.01);
  const a = Math.atan2(dy, dx), c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), ang = a + bend * Math.acos(c);
  return [ax + Math.cos(ang) * l1, ay + Math.sin(ang) * l1, tx, ty];
}

export function inPoly(x: number, y: number, pts: { x: number; y: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** A bubble's top edge, a perch (px in the layer): x0–x1 to stand on, left–right its whole width. */
export interface Perch {
  x0: number;
  x1: number;
  left: number;
  right: number;
  y: number;
  bottom: number;
  el: Element;
}

/** What all of them share: where it is, where it looks, its eyes and mouth, held or not. */
export interface Me {
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: number;
  fv: Spring;
  look: { x: number; y: number };
  eyes: string;
  mouth: string;
  blinkAt: number;
  blinking: number;
  blinkOpen: number;
  held: boolean;
  blush: Spring;
  sleepy: number;
}

/** The world it lives in, read again each image. */
export interface World {
  W: number;
  H: number;
  GROUND: number;
  PR: Perch[];
  T: number;
}

export type FxKind = "spark" | "rain" | "splash" | "dot" | "bolt";

/** What the engine gives each of them. */
export interface Ctx {
  g: World;
  me: Me;
  hold: { x: number; y: number };
  follow(dt: number, k: number, d: number): void;
  face(e: string, m?: string): void;
  wait(s: number): Gen;
  until(fn: () => boolean, max?: number): Gen;
  bit(txt: string, x: number, y: number): void;
  fx(kind: FxKind, x: number, y: number, vx?: number, vy?: number, life?: number, size?: number): void;
  faceSVG(cx: number, cy: number, o?: { s?: number; gap?: number; fx?: number; rot?: number; cheeks?: number; ref?: [number, number] }): string;
  shadow(x: number, y: number, w: number): string;
  perchOf(el: Element | null): Perch | null;
  landY(x: number, py: number, y: number, r: number): { y: number; el: Element | null } | null;
  /** It touches my living scene there (if one is on). */
  poke(x: number, y: number): void;
}

export interface Drawn {
  shadow: string;
  back: string;
  rig: string;
  front: string;
}

/** One of them: its life, its body, its ways with me. */
export interface PetDef {
  life: [string, number][];
  B: Record<string, () => Gen>;
  calm(): void;
  step(dt: number, t: number): void;
  draw(t: number): Drawn;
  hit(x: number, y: number): boolean;
  message(b: Element): Gen;
  typing(): Gen;
  petted(x: number, y: number): Gen;
  grab(x: number, y: number): void;
  drag(x: number, y: number, vx: number, vy: number): void;
  drop(vx: number, vy: number): Gen;
  /** Let go over a message: it goes onto it, its way (the message itself is touched by the engine). */
  droppedOn(b: Element): Gen;
  /** Its toy's hue (the layer's --th). */
  toyHue: number;
  /** Its size around (me.x, me.y): width, height above, height below (to know when a message hides it). */
  extent: [number, number, number];
}

export type Make = (c: Ctx) => PetDef;
