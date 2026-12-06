import { pack, type Anim, type Ink, type Item, type Mat, type StickerRecipe } from "./render/recipe";

/**
 * (⚗) The ready pieces of the drawing workshop (validated mock-up): base shapes, eyes, mouths,
 * cheeks, hearts and stars, ears, and complete ideas. Drawn on a head centred at (0.5, 0.53), its
 * radius 0.3, in the 0..1 square; packed to the recipe's grid.
 */

type Pt = [number, number];
const TAU = Math.PI * 2;

export const circ = (cx: number, cy: number, rx: number, ry = rx, n = 40): Pt[] =>
  Array.from({ length: n }, (_, i) => [cx + rx * Math.cos((i / n) * TAU), cy + ry * Math.sin((i / n) * TAU)]);
export const heart = (cx: number, cy: number, s: number, n = 60): Pt[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU;
    const x = 16 * Math.sin(a) ** 3, y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
    return [cx + (x * s) / 17, cy - (y * s) / 17];
  });
/** Its corners sharp: each point twice (the smoothing goes through it). */
export const star = (cx: number, cy: number, r: number, ri = r * 0.47, n = 5): Pt[] => {
  const o: Pt[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * TAU - Math.PI / 2, rr = i % 2 ? ri : r;
    o.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
  }
  return o.flatMap((p) => [p, p]);
};
const drop = (cx: number, cy: number, s: number): Pt[] =>
  Array.from({ length: 60 }, (_, i) => {
    const a = (i / 60) * TAU;
    return [cx + s * Math.sin(a) * Math.sin(a / 2) ** 1.3, cy - s * 1.25 * Math.cos(a)];
  });
const rrect = (x: number, y: number, w: number, h: number, r: number): Pt[] => {
  const o: Pt[] = [];
  const corners: [number, number, number][] = [[x + w - r, y + r, -90], [x + w - r, y + h - r, 0], [x + r, y + h - r, 90], [x + r, y + r, 180]];
  for (const [cx, cy, a0] of corners) {
    for (let i = 0; i <= 8; i++) {
      const a = ((a0 + (i * 90) / 8) * Math.PI) / 180;
      o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  }
  return o;
};
const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n = 14): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
const sharp = (pts: Pt[]): Pt[] => pts.flatMap((p) => [p, p, p]);
const moved = (items: Item[], dx: number, dy: number): Item[] =>
  items.map((it) => ({ ...it, p: it.p.map((v, i) => Math.max(0, Math.min(4095, v + Math.round((i % 2 ? dy : dx) * 4095)))) }));

const fill = (pts: Pt[], extra: Partial<Item> = {}): Item => ({ k: "fill", l: "mat", p: pack(pts), w: 0, ...extra });
const ink = (k: Item["k"], pts: Pt[], c: Ink = "ink", extra: Partial<Item> = {}): Item => ({ k, l: "ink", p: pack(pts), w: 90, c, ...extra });
const line = (pts: Pt[], w: number): Item => ({ k: "line", l: "mat", p: pack(pts), w });

const L = 0.405, R = 0.595, Y = 0.49;

export interface Part {
  name: string;
  make: () => Item[];
}

export const PARTS: { name: string; parts: Part[] }[] = [
  {
    name: "Formes",
    parts: [
      { name: "Rond", make: () => [fill(circ(0.5, 0.53, 0.3))] },
      { name: "Cœur", make: () => [fill(heart(0.5, 0.52, 0.34))] },
      { name: "Étoile", make: () => [fill(star(0.5, 0.54, 0.36))] },
      { name: "Goutte", make: () => [fill(drop(0.5, 0.58, 0.27))] },
      { name: "Nuage", make: () => [fill(circ(0.36, 0.58, 0.15)), fill(circ(0.52, 0.47, 0.19)), fill(circ(0.67, 0.58, 0.15)), fill(rrect(0.24, 0.55, 0.55, 0.17, 0.08))] },
      { name: "Mochi", make: () => [fill(rrect(0.2, 0.3, 0.6, 0.48, 0.22))] },
      { name: "Bulle", make: () => [fill(rrect(0.18, 0.25, 0.64, 0.44, 0.14)), fill(sharp([[0.34, 0.62], [0.48, 0.62], [0.3, 0.8]]))] },
      { name: "Lune", make: () => [fill(circ(0.5, 0.52, 0.3)), { k: "fill", l: "erase", p: pack(circ(0.66, 0.42, 0.24)), w: 0 }] },
      { name: "Éclair", make: () => [fill(sharp([[0.56, 0.14], [0.28, 0.55], [0.47, 0.55], [0.38, 0.88], [0.72, 0.42], [0.53, 0.42], [0.64, 0.14]]))] },
      { name: "Fleur", make: () => [...[0, 1, 2, 3, 4].map((i) => fill(circ(0.5 + 0.17 * Math.cos((i / 5) * TAU - 1.57), 0.53 + 0.17 * Math.sin((i / 5) * TAU - 1.57), 0.13))), fill(circ(0.5, 0.53, 0.14))] },
    ],
  },
  {
    name: "Yeux",
    parts: [
      { name: "Ronds", make: () => [ink("fill", circ(L, Y, 0.03, 0.042), "ink", { part: "eye" }), ink("fill", circ(R, Y, 0.03, 0.042), "ink", { part: "eye" })] },
      { name: "Brillants", make: () => [
        ink("fill", circ(L, Y, 0.04, 0.05), "ink", { part: "eye" }), ink("fill", circ(R, Y, 0.04, 0.05), "ink", { part: "eye" }),
        ink("fill", circ(L + 0.012, Y - 0.018, 0.012), "white", { part: "eye" }), ink("fill", circ(R + 0.012, Y - 0.018, 0.012), "white", { part: "eye" }),
      ] },
      { name: "^ ^", make: () => [ink("line", [[L - 0.035, Y + 0.015], [L, Y - 0.025], [L + 0.035, Y + 0.015]]), ink("line", [[R - 0.035, Y + 0.015], [R, Y - 0.025], [R + 0.035, Y + 0.015]])] },
      { name: "Fermés", make: () => [ink("line", arc(L, Y - 0.015, 0.035, 0.3, 2.84)), ink("line", arc(R, Y - 0.015, 0.035, 0.3, 2.84))] },
      { name: "Cœurs", make: () => [ink("fill", heart(L, Y, 0.045), "red", { part: "eye" }), ink("fill", heart(R, Y, 0.045), "red", { part: "eye" })] },
      { name: "Étoiles", make: () => [ink("fill", star(L, Y, 0.045), "ink", { part: "eye" }), ink("fill", star(R, Y, 0.045), "ink", { part: "eye" })] },
      { name: "> <", make: () => [ink("line", [[L - 0.03, Y - 0.03], [L + 0.03, Y], [L - 0.03, Y + 0.03]]), ink("line", [[R + 0.03, Y - 0.03], [R - 0.03, Y], [R + 0.03, Y + 0.03]])] },
    ],
  },
  {
    name: "Bouches",
    parts: [
      { name: "Sourire", make: () => [ink("line", arc(0.5, 0.55, 0.055, 0.5, 2.64))] },
      { name: "ω", make: () => [ink("line", [...arc(0.47, 0.585, 0.03, 0, Math.PI), ...arc(0.53, 0.585, 0.03, 0, Math.PI)].reverse())] },
      { name: "O", make: () => [ink("fill", circ(0.5, 0.6, 0.028, 0.036))] },
      { name: "Rire", make: () => [ink("fill", arc(0.5, 0.57, 0.06, 0, Math.PI)), ink("fill", circ(0.5, 0.61, 0.025, 0.015), "pink")] },
      { name: "Langue", make: () => [ink("line", arc(0.5, 0.56, 0.05, 0.4, 2.74)), ink("fill", circ(0.52, 0.61, 0.018, 0.024), "pink")] },
      { name: "Chat", make: () => [ink("line", [...arc(0.475, 0.575, 0.025, 0, Math.PI), ...arc(0.525, 0.575, 0.025, 0, Math.PI)].reverse())] },
    ],
  },
  {
    name: "Joues",
    parts: [
      { name: "Rosées", make: () => [ink("fill", circ(0.34, 0.57, 0.05, 0.03), "blush", { blur: 6, a: 75 }), ink("fill", circ(0.66, 0.57, 0.05, 0.03), "blush", { blur: 6, a: 75 })] },
      { name: "Traits", make: () => [0, 1, 2].flatMap((i) => [
        ink("line", [[0.31 + i * 0.025, 0.58], [0.325 + i * 0.025, 0.555]], "blush", { w: 40 }),
        ink("line", [[0.645 + i * 0.025, 0.58], [0.66 + i * 0.025, 0.555]], "blush", { w: 40 }),
      ]) },
    ],
  },
  {
    name: "Cœurs, étoiles",
    parts: [
      { name: "Petit cœur", make: () => [fill(heart(0.8 - Math.random() * 0.05, 0.2 + Math.random() * 0.05, 0.08))] },
      { name: "Étoile", make: () => [fill(star(0.2 + Math.random() * 0.05, 0.2 + Math.random() * 0.05, 0.07))] },
      { name: "Étincelle", make: () => [fill(star(0.82, 0.78, 0.06, 0.015, 4))] },
      { name: "Cœurs ×3", make: () => [fill(heart(0.82, 0.2, 0.06)), fill(heart(0.9, 0.32, 0.04)), fill(heart(0.74, 0.12, 0.035))] },
    ],
  },
  {
    name: "Oreilles",
    parts: [
      { name: "Chat", make: () => [fill(sharp([[0.26, 0.36], [0.29, 0.12], [0.46, 0.26]])), fill(sharp([[0.74, 0.36], [0.71, 0.12], [0.54, 0.26]]))] },
      { name: "Ours", make: () => [fill(circ(0.27, 0.27, 0.09)), fill(circ(0.73, 0.27, 0.09))] },
      { name: "Lapin", make: () => [fill(circ(0.4, 0.17, 0.05, 0.15)), fill(circ(0.6, 0.17, 0.05, 0.15))] },
      { name: "Antennes", make: () => [line([[0.42, 0.26], [0.37, 0.14], [0.32, 0.08]], 80), fill(circ(0.31, 0.07, 0.03)), line([[0.58, 0.26], [0.63, 0.14], [0.68, 0.08]], 80), fill(circ(0.69, 0.07, 0.03))] },
    ],
  },
];

const part = (group: string, name: string) => PARTS.find((g) => g.name === group)!.parts.find((p) => p.name === name)!.make();

/** A complete idea: shape, face, material, colour, animation. */
export interface Idea {
  name: string;
  make: () => StickerRecipe;
}
const idea = (name: string, mat: Mat, hue: number, anim: Anim, items: () => Item[], extra: Partial<StickerRecipe> = {}): Idea => ({
  name,
  make: () => ({ v: 1, kind: "sticker", mat, hue, glow: false, neon: false, shadow: true, anim, items: items(), ...extra }),
});

export const IDEAS: Idea[] = [
  idea("Cœur gelée", "gummy", 345, "beat", () => [...part("Formes", "Cœur"), ...part("Yeux", "Brillants"), ...part("Bouches", "Sourire"), ...part("Joues", "Rosées")]),
  idea("Étoile chrome", "chrome", 210, "sparkle", () => [...part("Formes", "Étoile"), ...moved([...part("Yeux", "^ ^"), ...part("Bouches", "Sourire")], 0, 0.04)]),
  idea("Chat néon", "neon", 300, "blink", () => [
    ...part("Formes", "Rond"), ...part("Oreilles", "Chat"),
    fill(circ(L, Y, 0.025, 0.035), { part: "eye" }), fill(circ(R, Y, 0.025, 0.035), { part: "eye" }),
    line([...arc(0.475, 0.575, 0.025, 0, Math.PI), ...arc(0.525, 0.575, 0.025, 0, Math.PI)].reverse(), 74),
    line([[0.12, 0.55], [0.28, 0.57]], 50), line([[0.88, 0.55], [0.72, 0.57]], 50),
  ], { glow: true, neon: true }),
  idea("Goutte de verre", "glass", 195, "float", () => [...part("Formes", "Goutte"), ...moved([...part("Yeux", "Ronds"), ...part("Bouches", "Sourire")], 0, 0.1)]),
  idea("Mochi velours", "velvet", 25, "breathe", () => [...part("Oreilles", "Ours"), ...part("Formes", "Mochi"), ...part("Yeux", "Ronds"), ...part("Bouches", "Chat"), ...part("Joues", "Rosées")]),
  idea("Lune nacre", "nacre", 262, "float", () => [...part("Formes", "Lune"), ink("line", arc(0.33, 0.5, 0.03, 0.3, 2.84)), ink("line", arc(0.43, 0.56, 0.03, 0.3, 2.84)), ink("line", arc(0.37, 0.63, 0.03, 0.5, 2.64))]),
  idea("Éclair holo", "holo", 50, "wave", () => part("Formes", "Éclair")),
  idea("Fleur craie", "chalk", 48, "bounce", () => [...part("Formes", "Fleur"), ...moved(part("Yeux", "^ ^"), 0, 0.03), ...moved(part("Bouches", "Sourire"), 0, 0.01)]),
  idea("Bulle métal", "brushed", 200, "bounce", () => [
    ...part("Formes", "Bulle"),
    ink("line", [[0.36, 0.4], [0.36, 0.52]], "ink", { w: 120 }), ink("fill", circ(0.36, 0.59, 0.018)),
    ink("line", [[0.46, 0.4], [0.46, 0.52]], "ink", { w: 120 }), ink("fill", circ(0.46, 0.59, 0.018)),
    ...moved(part("Cœurs, étoiles", "Petit cœur"), -0.1, 0.3),
  ]),
];

/** The materials, as named on screen. */
export const MAT_NAMES: Record<Mat, string> = {
  glass: "Verre", chrome: "Chrome", brushed: "Métal brossé", gummy: "Gelée", nacre: "Nacre", velvet: "Velours", holo: "Holo", chalk: "Craie", neon: "Néon",
};
export const ANIM_NAMES: Record<Anim, string> = {
  none: "Aucune", breathe: "Respire", bounce: "Rebondit", blink: "Cligne", wave: "Onde", sparkle: "Scintille", draw: "Se dessine", float: "Flotte", beat: "Bat ♡",
};
export const HUES = [155, 330, 48, 262, 200, 15, 345, 285, 120, 185, 30, 0];
