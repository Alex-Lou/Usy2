import { useCallback, useEffect, useState } from "react";

/** The living scenes behind the conversation (Options → Scène vivante), in the order shown. */
export const SCENE_LIST = [
  { id: "abysse", name: "Abysse", hint: "plancton" },
  { id: "fils", name: "Fils", hint: "rideau de lumière" },
  { id: "duo", name: "Duo", hint: "vos deux astres" },
  { id: "constellation", name: "Constellation", hint: "votre ciel" },
  { id: "nuee", name: "Nuée", hint: "deux nuées" },
  { id: "resonance", name: "Résonance", hint: "vos ondes" },
  { id: "circuit", name: "Circuit", hint: "le signal" },
] as const;
export type SceneId = (typeof SCENE_LIST)[number]["id"];

const isSceneId = (v: unknown): v is SceneId => SCENE_LIST.some((s) => s.id === v);

/**
 * My living scene: on this phone only (a strong phone may run one while a weaker one keeps it off),
 * null when off, which is how MemoChat starts: nothing changes until it is chosen.
 */
const storageKey = (userId: number | undefined) => `memocat.messageScene.${userId ?? "anon"}`;

function stored(userId: number | undefined): SceneId | null {
  try {
    const v = localStorage.getItem(storageKey(userId));
    return isSceneId(v) ? v : null;
  } catch {
    return null; // private browsing: off
  }
}

/** Being tried in Options, not saved yet (undefined: none). */
let trying: SceneId | null | undefined;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function tryMessageScene(id: SceneId | null | undefined): void {
  trying = id;
  notify();
}

/** `shown`: the one being tried, else mine. `save` keeps it on this phone (null: off). */
export function useMessageScene(userId: number | undefined) {
  const [scene, setScene] = useState<SceneId | null>(() => stored(userId));
  const [tried, setTried] = useState(trying);

  useEffect(() => {
    const listener = () => {
      setScene(stored(userId));
      setTried(trying);
    };
    listeners.add(listener);
    listener();
    return () => void listeners.delete(listener);
  }, [userId]);

  const save = useCallback(
    async (next: SceneId | null) => {
      try {
        if (next) localStorage.setItem(storageKey(userId), next);
        else localStorage.removeItem(storageKey(userId));
      } catch {
        throw new Error("Ce téléphone ne garde pas les réglages (navigation privée ?).");
      }
      notify();
    },
    [userId],
  );

  return { scene, shown: tried !== undefined ? tried : scene, save };
}
