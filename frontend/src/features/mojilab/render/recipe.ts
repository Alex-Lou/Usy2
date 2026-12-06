/**
 * (⚗) A Mojilab creation is a recipe, never an image: what the phone draws (engine.ts) from a few
 * numbers and words. Version 1, the same lists as the server's (backend mojilab/MojilabRecipes,
 * which checks each value and keeps nothing else). Points are whole numbers on a 0..4095 grid;
 * widths are in 4096ths of the side.
 */

export const RECIPE_VERSION = 1;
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
}

export interface StickerRecipe {
  v: 1;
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
export const canDraw = (r: { v?: unknown }): boolean => r.v === RECIPE_VERSION;
