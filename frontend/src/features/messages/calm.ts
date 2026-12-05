import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../lib/api/client";
import { listen } from "../../lib/api/live";

/**
 * 🕊️ « Calmer le jeu » (server: chat/CalmService). The guardian alone starts it (⋮ › Options), off
 * unless he does; meanwhile the conversation is paused both ways (nobody writes, reacts or calls).
 * She sees nothing of it otherwise: only, while it lasts, the question (« Oui, d'accord » /
 * « Non, je préfère attendre »), the wait before it comes back, or « … a besoin d'un moment de calme. ».
 */
export type CalmPhase = "NONE" | "ASKED" | "WAITING" | "QUIET";

export interface CalmView {
  phase: CalmPhase;
  /** WAITING: when the question comes back. */
  retryAt: string | null;
  /** His screen only, once: she just said yes. */
  accepted: boolean;
  /** His screen (he started it), else hers. */
  mine: boolean;
}

const NONE: CalmView = { phase: "NONE", retryAt: null, accepted: false, mine: false };
const PATH = "/api/calm";

/** The question, in his name (never written in the app: it is his display name). */
export const calmQuestion = (name: string) => `${name} ne veut plus se disputer ou se faire disputer sans raison, voudrais-tu parler calmement ?`;
export const calmQuiet = (name: string) => `${name} a besoin d'un moment de calme.`;

/** « HH:MM », when the question comes back. */
export const calmTime = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "");

/**
 * What this account's screen shows now, live (/user/queue/calm), read again when the app comes back,
 * and the question back by itself once its wait is over. {@code onAccepted}: she just said yes (his).
 */
export function useCalm(userId: number | undefined, onAccepted?: () => void) {
  const [view, setView] = useState<CalmView>(NONE);

  const refresh = useCallback(() => {
    apiRequest<CalmView>(PATH)
      .then((v) => setView({ ...v, accepted: false }))
      .catch(() => {
        /* offline: keep what was known */
      });
  }, []);

  useEffect(() => {
    if (!userId) return;
    setView(NONE);
    refresh();
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    const stop = listen<CalmView>("/user/queue/calm", (v) => {
      setView({ ...v, accepted: false });
      if (v.accepted) onAccepted?.();
    });
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      stop();
    };
    // onAccepted: read when it happens (a new function each render must not reconnect)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, refresh]);

  // Waiting: the question comes back by itself, at its time (the server says the same then).
  useEffect(() => {
    if (view.phase !== "WAITING" || !view.retryAt) return;
    const wait = new Date(view.retryAt).getTime() - Date.now();
    const t = window.setTimeout(refresh, Math.max(0, wait) + 500);
    return () => window.clearTimeout(t);
  }, [view, refresh]);

  const send = useCallback(async (request: Promise<CalmView>) => {
    const v = await request;
    setView({ ...v, accepted: false });
  }, []);

  return {
    view,
    /** Paused: nobody writes, reacts or calls (both screens). */
    on: view.phase !== "NONE",
    start: (ask: boolean) => send(apiRequest<CalmView>(PATH, { method: "POST", body: { ask } })),
    reopen: () => send(apiRequest<CalmView>(PATH, { method: "DELETE" })),
    answer: (yes: boolean) => send(apiRequest<CalmView>(`${PATH}/answer`, { method: "POST", body: { yes } })),
  };
}
