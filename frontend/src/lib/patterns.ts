/**
 * 🐾 The faint patterns a background can have, the same in both apps (MemoChat › Options › Fond,
 * Style de MemoCat; the server checks the same list, see BackgroundPatterns.java). Each a tile of
 * shapes used as a mask: no colour of its own, the app gives the ink.
 */
export type PatternId =
  | "paws" | "hearts" | "stars" | "mix" | "moons" | "flowers" | "clouds"
  | "shells" | "duckfeet" | "henfeet" | "feathers" | "fishbones" | "starfish" | "leaves";

const PAW = '<ellipse cx="0" cy="6" rx="7" ry="6"/><circle cx="-7" cy="-4" r="2.6"/><circle cx="-2" cy="-8" r="2.6"/><circle cx="4" cy="-8" r="2.6"/><circle cx="8.5" cy="-3.5" r="2.6"/>';
const HEART = '<path d="M0 6 C0 -2 12 -2 12 6 C12 -2 24 -2 24 6 C24 14 12 20 12 24 C12 20 0 14 0 6Z"/>';
const STAR = '<path d="M0 -7 L2 -2 L7 -2 L3 1.5 L4.5 7 L0 4 L-4.5 7 L-3 1.5 L-7 -2 L-2 -2Z"/>';
const MOON = '<path d="M6 -9 A10 10 0 1 0 9 6 A8 8 0 1 1 6 -9Z"/>';
const FLOWER = '<circle cx="0" cy="-6" r="4"/><circle cx="5.7" cy="-1.9" r="4"/><circle cx="3.5" cy="4.9" r="4"/><circle cx="-3.5" cy="4.9" r="4"/><circle cx="-5.7" cy="-1.9" r="4"/>';
const CLOUD = '<path d="M-12 4 a6 6 0 0 1 2 -11 a8 8 0 0 1 15 -1 a6 6 0 0 1 7 12 z"/>';
// A scallop shell (ribs fanning from the hinge), a duck's webbed foot, a hen's three toes.
const SHELL = [-56, -28, 0, 28, 56].map((a) => `<ellipse cx="0" cy="-3" rx="3.1" ry="9.5" transform="rotate(${a} 0 8)"/>`).join("") + '<rect x="-4.5" y="7" width="9" height="4.5" rx="1.5"/>';
const DUCK = '<path d="M0 9 L-11 -7 Q-7.5 -4.5 -5.5 -9.5 Q-2 -5 0 -10.5 Q2 -5 5.5 -9.5 Q7.5 -4.5 11 -7 Z"/><rect x="-1.6" y="8" width="3.2" height="6" rx="1.5"/>';
const HEN = '<g fill="none" stroke="black" stroke-width="2.6" stroke-linecap="round"><path d="M0 4 L-8 -8"/><path d="M0 4 L0 -11"/><path d="M0 4 L8 -8"/><path d="M0 4 L0 12"/></g>';
const FEATHER = '<path d="M2 -12 C10 -6 6 6 -2 10 C-6 3 -5 -6 2 -12Z"/><path d="M-2 10 L-5 15" fill="none" stroke="black" stroke-width="1.6" stroke-linecap="round"/>';
const FISHBONE = '<g fill="none" stroke="black" stroke-width="1.8" stroke-linecap="round"><path d="M-11 0 H8"/><path d="M-6 -4 V4 M-2 -5 V5 M2 -5 V5"/></g><path d="M8 0 L13 -5 L14 0 L13 5Z"/><path d="M-11 0 L-15 -4 L-15 4Z"/>';
const STARFISH = '<path d="M0 -11 C1.5 -4 3 -3 10 -3.5 C4.5 0 4 1.5 6.5 9 C1 4.5 -1 4.5 -6.5 9 C-4 1.5 -4.5 0 -10 -3.5 C-3 -3 -1.5 -4 0 -11Z"/>';
const LEAF = '<path d="M0 -11 C8 -6 8 5 0 10 C-8 5 -8 -6 0 -11Z"/><path d="M0 10 L0 14" fill="none" stroke="black" stroke-width="1.6" stroke-linecap="round"/>';

const tile = (shapes: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">${shapes}</svg>`)}")`;
/** Two of a shape across the tile, the second turned and smaller. */
const two = (shape: string, turn1: number, turn2: number, size2: number) =>
  tile(`<g transform="translate(28 30) rotate(${turn1})">${shape}</g><g transform="translate(88 86) rotate(${turn2}) scale(${size2})">${shape}</g>`);

/** In the order they are offered; `fresh`: the newest (a « nouveau » on MemoCat's Style page). */
export const PATTERNS: { id: PatternId; label: string; mask: string; fresh?: boolean }[] = [
  { id: "paws", label: "Pattes", mask: tile(`<g transform="translate(26 30) rotate(-18)">${PAW}</g><g transform="translate(88 88) rotate(20) scale(.8)">${PAW}</g>`) },
  { id: "hearts", label: "Cœurs", mask: tile(`<g transform="translate(18 20) scale(.6)">${HEART}</g><g transform="translate(78 76) scale(.5)">${HEART}</g>`) },
  { id: "stars", label: "Étoiles", mask: tile(`<g transform="translate(28 30)">${STAR}</g><g transform="translate(90 86) scale(.8)">${STAR}</g><g transform="translate(92 26) scale(.5)">${STAR}</g>`) },
  {
    id: "mix",
    label: "Mélange",
    mask: tile(
      `<g transform="translate(22 26) rotate(-18)">${PAW}</g><g transform="translate(84 30) scale(.55)">${HEART}</g>` +
        `<g transform="translate(40 86)">${STAR}</g><g transform="translate(92 92) rotate(20) scale(.8)">${PAW}</g>`,
    ),
  },
  { id: "moons", label: "Lunes", mask: tile(`<g transform="translate(28 32)">${MOON}</g><g transform="translate(86 84) scale(.7) rotate(30)">${MOON}</g>`) },
  { id: "flowers", label: "Fleurs", mask: tile(`<g transform="translate(28 30)">${FLOWER}</g><g transform="translate(88 86) scale(.75)">${FLOWER}</g>`) },
  { id: "clouds", label: "Nuages", mask: tile(`<g transform="translate(34 34)">${CLOUD}</g><g transform="translate(90 88) scale(.7)">${CLOUD}</g>`) },
  { id: "shells", label: "Coquillages", fresh: true, mask: two(SHELL, -12, 18, 0.8) },
  { id: "duckfeet", label: "Pattes de canard", fresh: true, mask: two(DUCK, -15, 20, 0.85) },
  { id: "henfeet", label: "Pattes de poule", fresh: true, mask: two(HEN, -10, 18, 0.85) },
  { id: "feathers", label: "Plumes", fresh: true, mask: two(FEATHER, -20, 25, 0.8) },
  { id: "fishbones", label: "Arêtes de poisson", fresh: true, mask: two(FISHBONE, -15, 15, 0.85) },
  { id: "starfish", label: "Étoiles de mer", fresh: true, mask: two(STARFISH, -10, 20, 0.8) },
  { id: "leaves", label: "Feuilles", fresh: true, mask: two(LEAF, -25, 30, 0.8) },
];

export const isPattern = (id: unknown): id is PatternId => PATTERNS.some((p) => p.id === id);
