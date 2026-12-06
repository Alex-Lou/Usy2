/**
 * (✦) The Cybwuji: the app's own little neon characters, each with its gestures. A reaction is
 * written as a short code, « ✦ », who, « . », the gesture (« ✦miko.bisou »); the server keeps the
 * same list (backend chat/Cybwuji.java) and takes nothing else. This file is small and has no
 * drawing: the drawings come only when one is shown (draw.ts, loaded then).
 */

export const MARK = "✦";

export type Who = "miko" | "bulle" | "mochi" | "pip" | "luna" | "nuage";
export type Gesture = "coucou" | "bisou" | "rire" | "surprise" | "dodo" | "danse" | "chasse" | "ecrit" | "ecrase" | "etoile" | "brille" | "pluie";

/** Who they are, in the order shown. */
export const CAST: { id: Who; name: string; own: Gesture }[] = [
  { id: "miko", name: "Miko", own: "chasse" },
  { id: "bulle", name: "Bulle", own: "ecrit" },
  { id: "mochi", name: "Mochi", own: "ecrase" },
  { id: "pip", name: "Pip", own: "etoile" },
  { id: "luna", name: "Luna", own: "brille" },
  { id: "nuage", name: "Nuage", own: "pluie" },
];

/** The gestures all of them make, in the order shown. */
export const SHARED: Gesture[] = ["coucou", "bisou", "rire", "surprise", "dodo", "danse"];

/** A gesture in words. */
export const GESTURE_WORDS: Record<Gesture, string> = {
  coucou: "coucou", bisou: "bisou", rire: "rire", surprise: "surprise", dodo: "dodo", danse: "danse",
  chasse: "la queue", ecrit: "écrit", ecrase: "écrasé", etoile: "étoile", brille: "brille", pluie: "pluie",
};

/** The row under the emojis: the same moods (❤️ 😂 😮 😢 👍), and good night. */
export const REACTION_ROW: { who: Who; gesture: Gesture; word: string }[] = [
  { who: "miko", gesture: "bisou", word: "Bisou" },
  { who: "mochi", gesture: "rire", word: "Rit" },
  { who: "pip", gesture: "surprise", word: "Oh !" },
  { who: "nuage", gesture: "pluie", word: "Triste" },
  { who: "bulle", gesture: "coucou", word: "Coucou" },
  { who: "luna", gesture: "dodo", word: "Dodo" },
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
