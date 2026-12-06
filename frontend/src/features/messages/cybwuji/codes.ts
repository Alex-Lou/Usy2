/**
 * (✦) The Cybwuji: the app's own little neon characters, each with its gestures. A reaction is
 * written as a short code, « ✦ », who, « . », the gesture (« ✦miko.bisou »); the server keeps the
 * same list (backend chat/Cybwuji.java) and takes nothing else. This file is small and has no
 * drawing: the drawings come only when one is shown (draw.ts, loaded then).
 */

export const MARK = "✦";

export type Who = "miko" | "bulle" | "mochi" | "pip" | "luna" | "nuage";
export type Gesture = "coucou" | "bisou" | "rire" | "surprise" | "dodo" | "danse" | "triste" | "chasse" | "ecrit" | "ecrase" | "etoile" | "brille" | "pluie";

/** Who they are, in the order shown. */
export const CAST: { id: Who; name: string; own: Gesture; hue: number; theme: string }[] = [
  { id: "miko", name: "Miko", own: "chasse", hue: 330, theme: "le chat" },
  { id: "bulle", name: "Bulle", own: "ecrit", hue: 155, theme: "la bulle de texte" },
  { id: "mochi", name: "Mochi", own: "ecrase", hue: 38, theme: "le mochi tout doux" },
  { id: "pip", name: "Pip", own: "etoile", hue: 50, theme: "l'étoile" },
  { id: "luna", name: "Luna", own: "brille", hue: 265, theme: "la lune" },
  { id: "nuage", name: "Nuage", own: "pluie", hue: 195, theme: "le nuage" },
];

/** The gestures all of them make, in the order shown. */
export const SHARED: Gesture[] = ["coucou", "bisou", "rire", "surprise", "dodo", "danse", "triste"];

/** A gesture in words. */
export const GESTURE_WORDS: Record<Gesture, string> = {
  coucou: "coucou", bisou: "bisou", rire: "rire", surprise: "surprise", dodo: "dodo", danse: "danse", triste: "triste",
  chasse: "la queue", ecrit: "écrit", ecrase: "écrasé", etoile: "étoile", brille: "brille", pluie: "pluie",
};

/** A little shape by a face (never words): what it feels, at a glance. */
export type Accent = "heart" | "spark" | "drop" | "moon" | "wave";

/**
 * Our own emojis: my companion's faces (the row under the emojis), each with its little shape.
 * The same moods as the emojis (❤️ 😂 😮 😢), good night and hello.
 */
export const FACES: { gesture: Gesture; accent: Accent | null; word: string }[] = [
  { gesture: "bisou", accent: "heart", word: "Bisou" },
  { gesture: "rire", accent: null, word: "Rit" },
  { gesture: "surprise", accent: "spark", word: "Oh !" },
  { gesture: "triste", accent: "drop", word: "Triste" },
  { gesture: "dodo", accent: "moon", word: "Dodo" },
  { gesture: "coucou", accent: "wave", word: "Coucou" },
];

export const codeOf = (who: Who, gesture: Gesture) => `${MARK}${who}.${gesture}`;

/** Each one's gestures: the shared ones, then its own. */
export const gesturesOf = (who: Who): Gesture[] => [...SHARED, CAST.find((c) => c.id === who)!.own];

const CODES = new Map<string, { who: Who; gesture: Gesture }>();
for (const c of CAST) for (const g of gesturesOf(c.id)) CODES.set(codeOf(c.id, g), { who: c.id, gesture: g });

/** Who and which gesture, if it is one of their codes (null: an emoji, or anything else). */
export const parseCybwuji = (s: string): { who: Who; gesture: Gesture } | null => CODES.get(s) ?? null;

export const isCybwuji = (s: string) => CODES.has(s);

/** In words, for reading aloud and the notifications (« Miko, bisou »); an emoji stays itself. */
export function cybwujiWords(s: string): string {
  const c = CODES.get(s);
  if (!c) return s;
  return `${CAST.find((x) => x.id === c.who)!.name}, ${GESTURE_WORDS[c.gesture]}`;
}
