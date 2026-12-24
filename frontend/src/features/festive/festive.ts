import { useEffect, useState } from "react";
import { apiRequest } from "../../lib/api/client";
import { onCoupleActivity } from "../couple/activity";

/**
 * 🎄 The Christmas look of MemoCat and MemoChat, for both (server: couple/FestiveService):
 * switched by account n°1 alone in Réglages › Ambiance de Noël, then on both phones at once.
 */
export interface Festive {
  christmas: boolean;
  snow: boolean;
  lights: boolean;
  colors: boolean;
}

export const FESTIVE_OFF: Festive = { christmas: false, snow: true, lights: true, colors: true };

const KEY = "memocat.festive";

/** As last seen on this phone, so it shows from the first image (the server's word follows). */
function remembered(): Festive {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...FESTIVE_OFF, ...(JSON.parse(raw) as Partial<Festive>) };
  } catch {
    /* nothing kept, or unreadable: off */
  }
  return FESTIVE_OFF;
}

function remember(f: Festive) {
  try {
    localStorage.setItem(KEY, JSON.stringify(f));
  } catch {
    /* private browsing: for this time only */
  }
}

export function fetchFestive(): Promise<Festive> {
  return apiRequest<Festive>("/api/couple/festive");
}

/** Account n°1 alone; anyone else: « not found » (404). */
export async function saveFestive(f: Festive): Promise<Festive> {
  const saved = await apiRequest<Festive>("/api/couple/festive", { method: "PUT", body: f });
  remember(saved);
  window.dispatchEvent(new CustomEvent<Festive>(LOCAL, { detail: saved }));
  return saved;
}

/** Tells this page at once when it is switched here (before the broadcast comes back). */
const LOCAL = "memocat:festive";

/** The look as it is now: read again when either of us switches it, and when the app comes back. */
export function useFestive(): Festive {
  const [festive, setFestive] = useState<Festive>(remembered);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetchFestive()
        .then((f) => {
          if (!alive) return;
          remember(f);
          setFestive(f);
        })
        .catch(() => {
          /* unreachable for now: keep what is shown */
        });
    void load();
    const offActivity = onCoupleActivity((a) => {
      if (a.kind === "festive") void load();
    });
    const onLocal = (e: Event) => setFestive((e as CustomEvent<Festive>).detail);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    window.addEventListener(LOCAL, onLocal);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      offActivity();
      window.removeEventListener(LOCAL, onLocal);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return festive;
}
