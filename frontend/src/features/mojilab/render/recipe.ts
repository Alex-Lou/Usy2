/**
 * (⚗) A Mojilab creation is a recipe, never an image: what the phone draws (engine.ts) from a few
 * numbers and words. The same lists as the server's (backend mojilab/MojilabRecipes, which checks
 * each value and keeps nothing else). Points are whole numbers on a 0..4095 grid; widths are in
 * 4096ths of the side.
 * Version 2: a material stroke may carry its own material and colour (m, h); without them it takes
 * the sticker's (mat, hue), as every stroke of version 1 does. A recipe is written as version 1
 * whenever none of its strokes has its own ({@link stamp}): older phones still draw it.
 */

export const RECIPE_VERSION = 2;
export const GRID = 4095;

export const MATS = ["glass", "chrome", "brushed", "gummy", "nacre", "velvet", "holo", "chalk", "neon"] as const;
export const ANIMS = ["none", "breathe", "bounce", "blink", "wave", "sparkle", "draw", "float", "beat"] as const;
export const LOOKS = ["neon", "gummy", "chrome", "holo", "chalk", "plain"] as const;
export const INKS = ["ink", "white", "pink", "blush", "red"] as const;

export type Mat = (typeof MATS)[number];
export type Anim = (typeof ANIMS)[number];
export type Look = (typeof LOOKS)[number];
export type Ink = (typeof INKS)[number];

/** One stroke or shape: the material (inflated), the ink on it, or the eraser. */
export interface Item {
  k: "line" | "fill";
  l: "mat" | "ink" | "erase";
  /** x, y, x, y… on the 0..4095 grid. */
  p: number[];
  /** Line width, in 4096ths of the side (0 for a shape). */
  w: number;
  /** Ink only. */
  c?: Ink;
  /** An eye closes when it blinks. */
  part?: "eye" | null;
  /** Softened (blush), in pixels of a 512 side. */
  blur?: number;
  /** Opacity, in percent. */
  a?: number;
  /** Material only (version 2): its own material, else the sticker's. */
  m?: Mat;
  /** Material only (version 2): its own colour (hue), else the sticker's. */
  h?: number;
}

export interface StickerRecipe {
  v: 1 | 2;
  kind: "sticker";
  mat: Mat;
  hue: number;
  glow: boolean;
  /** Shapes drawn as lit outlines. */
  neon: boolean;
  shadow: boolean;
  anim: Anim;
  items: Item[];
}

export interface KaoRecipe {
  v: 1;
  kind: "kao";
  text: string;
  /** The workshop's pieces it was made of (to change it again), if it was. */
  sel?: number[];
  hue: number;
  life: string;
  exit: string | null;
  look: Look;
}

export type Recipe = StickerRecipe | KaoRecipe;

/** Limits, the same as the server's. */
export const MAX_ITEMS = 300;
export const MAX_POINTS = 6000;
/** Distinct looks of a sticker's material strokes (each costs a mask and a texture), the same as the server's. */
export const MAX_LOOKS = 8;

/** 0..1 → the grid. */
export const toGrid = (u: number): number => Math.max(0, Math.min(GRID, Math.round(u * GRID)));
/** The grid → 0..1. */
export const fromGrid = (g: number): number => g / GRID;

/** Points in 0..1 → an item's p. */
export const pack = (pts: [number, number][]): number[] => pts.flatMap(([x, y]) => [toGrid(x), toGrid(y)]);
/** An item's p → points in 0..1. */
export function unpack(p: number[]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < p.length; i += 2) out.push([fromGrid(p[i]), fromGrid(p[i + 1])]);
  return out;
}

/** Whether this phone can draw it (a newer version: the phone says to update instead). */
export const canDraw = (r: { v?: unknown }): boolean => r.v === 1 || r.v === RECIPE_VERSION;

/** A material stroke's look: its own material and colour, or the sticker's. */
export interface StrokeLook {
  mat: Mat;
  hue: number;
}
export const lookOf = (it: Item, r: { mat: Mat; hue: number }): StrokeLook => ({ mat: it.m ?? r.mat, hue: it.h ?? r.hue });

/** The distinct looks of a recipe's material strokes, in the order first drawn (by "mat:hue"). */
export function looksIn(r: { mat: Mat; hue: number; items: Item[] }): Map<string, StrokeLook> {
  const seen = new Map<string, StrokeLook>();
  for (const it of r.items) {
    if (it.l !== "mat") continue;
    const look = lookOf(it, r);
    const id = `${look.mat}:${look.hue}`;
    if (!seen.has(id)) seen.set(id, look);
  }
  return seen;
}

/** The item given this look: only what differs from the sticker's is written. */
export function withLook(it: Item, look: StrokeLook, r: { mat: Mat; hue: number }): Item {
  const rest = { ...it };
  delete rest.m;
  delete rest.h;
  return { ...rest, ...(look.mat !== r.mat ? { m: look.mat } : {}), ...(look.hue !== r.hue ? { h: look.hue } : {}) };
}

/** Written as version 1 when no stroke has its own look (older phones draw it), else 2. */
export function stamp(r: StickerRecipe): StickerRecipe {
  const v = r.items.some((it) => it.m != null || it.h != null) ? 2 : 1;
  return r.v === v ? r : { ...r, v };
}
