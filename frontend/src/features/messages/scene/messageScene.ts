import { useCallback, useEffect, useState } from "react";

/** The living scenes behind the conversation (Options → Scène vivante), in the order shown. */
export const SCENE_LIST = [
  { id: "abysse", name: "Abysse", hint: "plancton" },
  { id: "fils", name: "Fils", hint: "rideau de lumière" },
  { id: "duo", name: "Duo", hint: "nos deux astres" },
  { id: "constellation", name: "Constellation", hint: "notre ciel" },
  { id: "belier", name: "Bélier", hint: "le Bélier se trace" },
  { id: "nuee", name: "Nuée", hint: "deux nuées" },
  { id: "resonance", name: "Résonance", hint: "nos ondes" },
  { id: "circuit", name: "Circuit", hint: "le signal" },
] as const;
export type SceneId = (typeof SCENE_LIST)[number]["id"];

const isSceneId = (v: unknown): v is SceneId => SCENE_LIST.some((s) => s.id === v);

/**
 * A setting of this phone only (a strong phone may run a scene while a weaker one keeps it off),
 * tried in Options before it is kept, like the colours and the background: `shown` is the one
 * being tried, else the kept one; `save` keeps it.
 */
function phoneSetting<T>(name: string, parse: (raw: string | null) => T, write: (value: T) => string | null) {
  const storageKey = (userId: number | undefined) => `memocat.${name}.${userId ?? "anon"}`;
  const stored = (userId: number | undefined): T => {
    try {
      return parse(localStorage.getItem(storageKey(userId)));
    } catch {
      return parse(null); // private browsing: as MemoChat starts
    }
  };
  let trying: T | undefined; // being tried in Options, not kept yet (undefined: none)
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((l) => l());

  const tryIt = (value: T | undefined) => {
    trying = value;
    notify();
  };
  function useIt(userId: number | undefined) {
    const [value, setValue] = useState<T>(() => stored(userId));
    const [tried, setTried] = useState(trying);
    useEffect(() => {
      const listener = () => {
        setValue(stored(userId));
        setTried(trying);
      };
      listeners.add(listener);
      listener();
      return () => void listeners.delete(listener);
    }, [userId]);
    const save = useCallback(
      async (next: T) => {
        const raw = write(next);
        try {
          if (raw === null) localStorage.removeItem(storageKey(userId));
          else localStorage.setItem(storageKey(userId), raw);
        } catch {
          throw new Error("Ce téléphone ne garde pas les réglages (navigation privée ?).");
        }
        notify();
      },
      [userId],
    );
    return { value, shown: tried !== undefined ? tried : value, save };
  }
  return { tryIt, useIt };
}

// My living scene: null (off) unless chosen, which is how MemoChat starts.
const sceneSetting = phoneSetting<SceneId | null>("messageScene", (raw) => (isSceneId(raw) ? raw : null), (v) => v);
export const tryMessageScene = sceneSetting.tryIt;
export function useMessageScene(userId: number | undefined) {
  const { value, shown, save } = sceneSetting.useIt(userId);
  return { scene: value, shown, save };
}

// Sparks of colour round a new bubble, kept for each living scene apart: the scenes they are on for
// (« Non » everywhere unless chosen, which is how MemoChat starts).
const sparksSetting = phoneSetting<SceneId[]>(
  "messageSparks",
  (raw) => (raw ?? "").split(",").filter((v, i, all): v is SceneId => isSceneId(v) && all.indexOf(v) === i),
  (v) => (v.length ? v.join(",") : null),
);
export const tryMessageSparks = sparksSetting.tryIt;
export function useMessageSparks(userId: number | undefined) {
  const { value, shown, save } = sparksSetting.useIt(userId);
  return { sparks: value, shown, save };
}

// The effects on the bubbles (a light around a new one, the typing paws, the read orb…): off unless chosen.
const fxSetting = phoneSetting<boolean>("messageFx", (raw) => raw === "1", (v) => (v ? "1" : null));
export const tryMessageFx = fxSetting.tryIt;
export function useMessageFx(userId: number | undefined) {
  const { value, shown, save } = fxSetting.useIt(userId);
  return { fx: value, shown, save };
}

// The « Constellation » scenes: which figure (the Bélier unless chosen; « Constellation » itself is
// drawn by the conversation) and how bright (SKY_LEVELS: 0 soft, 1 normal, 2 bright).
export interface SkySetting {
  fig: string;
  level: number;
}
export const DEFAULT_SKY: SkySetting = { fig: "belier", level: 1 };
const skySetting = phoneSetting<SkySetting>(
  "messageSky",
  (raw) => {
    const [fig, level] = (raw ?? "").split("|");
    const n = Number(level);
    return { fig: /^[\w-]{1,40}$/.test(fig ?? "") ? fig : DEFAULT_SKY.fig, level: Number.isInteger(n) && n >= 0 && n <= 2 ? n : DEFAULT_SKY.level };
  },
  (v) => (v.fig === DEFAULT_SKY.fig && v.level === DEFAULT_SKY.level ? null : `${v.fig}|${v.level}`),
);
export const tryMessageSky = skySetting.tryIt;
export function useMessageSky(userId: number | undefined) {
  const { value, shown, save } = skySetting.useIt(userId);
  return { sky: value, shown, save };
}
