/**
 * (✦) The Cybwuji: the app's own little neon characters, each with its gestures (the shared ones, each
 * its own way, and a few of its own). A reaction is
 * written as a short code, « ✦ », who, « . », the gesture (« ✦miko.bisou »); the server keeps the
 * same list (backend chat/Cybwuji.java) and takes nothing else. This file is small and has no
 * drawing: the drawings come only when one is shown (draw.ts, loaded then).
 */

export const MARK = "✦";

export type Who = "miko" | "bulle" | "mochi" | "pip" | "luna" | "nuage";
export type Gesture =
  | "coucou" | "bisou" | "rire" | "surprise" | "dodo" | "danse"
  | "chasse" | "griffe" | "ronronne" | "ecrit" | "crie" | "ecrase" | "miam" | "calin"
  | "etoile" | "voeu" | "artifice" | "brille" | "phases" | "nuit" | "pluie" | "soleil" | "neige" | "orage";

/**
 * Who they are, in the order shown, and their own gestures (tied to what they are: the cat, the
 * speech bubble, the soft mochi, the star, the moon, the cloud). The first of each was its only one
 * before: its code is unchanged. Bulle's « coucou » is everyone's, but it is its own way of saying hello.
 */
export const CAST: { id: Who; name: string; own: Gesture[] }[] = [
  { id: "miko", name: "Miko", own: ["chasse", "griffe", "ronronne"] },
  { id: "bulle", name: "Bulle", own: ["ecrit", "crie", "coucou"] },
  { id: "mochi", name: "Mochi", own: ["ecrase", "miam", "calin"] },
  { id: "pip", name: "Pip", own: ["etoile", "voeu", "artifice"] },
  { id: "luna", name: "Luna", own: ["brille", "phases", "nuit"] },
  { id: "nuage", name: "Nuage", own: ["pluie", "soleil", "neige", "orage"] },
];

/** The gestures all of them make, in the order shown. */
export const SHARED: Gesture[] = ["coucou", "bisou", "rire", "surprise", "dodo", "danse"];

/** A gesture in words. */
export const GESTURE_WORDS: Record<Gesture, string> = {
  coucou: "coucou", bisou: "bisou", rire: "rire", surprise: "surprise", dodo: "dodo", danse: "danse",
  chasse: "la queue", griffe: "griffe", ronronne: "ronronne", ecrit: "écrit", crie: "crie", ecrase: "écrasé", miam: "miam", calin: "câlin",
  etoile: "étoile", voeu: "vœu", artifice: "feu d'artifice", brille: "brille", phases: "phases", nuit: "nuit étoilée",
  pluie: "pluie", soleil: "soleil", neige: "neige", orage: "orage",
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

/** Its own gestures. */
export const ownOf = (who: Who): Gesture[] => CAST.find((c) => c.id === who)!.own;

/** The shared ones it plays too (each its own way), those it has as its own aside. */
export const sharedOf = (who: Who): Gesture[] => SHARED.filter((g) => !ownOf(who).includes(g));

/** Each one's gestures: its own first, then the shared ones. */
export const gesturesOf = (who: Who): Gesture[] => [...ownOf(who), ...sharedOf(who)];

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
