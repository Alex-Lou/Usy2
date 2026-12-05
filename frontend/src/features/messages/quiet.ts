import { useEffect, useSyncExternalStore } from "react";
import { ApiError, apiRequest } from "../../lib/api/client";
import { listen } from "../../lib/api/live";

/**
 * 🔕 The sourdine, the guardian's alone (server: chat/ChatQuietService), off unless he turns it on.
 * On, the conversation (messages, their reactions, « je pense à toi ») notifies him nowhere, on
 * none of his devices (the server keeps quiet), and does not buzz or burst on screen either; calls
 * still ring. null: it does not exist for this account (or is not known yet): nothing shows.
 */
let muted: boolean | null = null;
/** The account it was read for; "absent": the server said it does not exist for it (asked once). */
let readFor: { userId: number; absent: boolean } | null = null;
const listeners = new Set<() => void>();

function set(next: boolean | null) {
  if (next === muted) return;
  muted = next;
  listeners.forEach((l) => l());
}

/** The conversation must stay silent on this screen too. */
export function isMuted(): boolean {
  return muted === true;
}

function refresh(userId: number) {
  if (readFor?.userId === userId && readFor.absent) return;
  apiRequest<{ muted: boolean }>("/api/messages/quiet")
    .then((r) => {
      if (readFor?.userId !== userId) return; // another account since
      set(r.muted);
    })
    .catch((e) => {
      if (readFor?.userId !== userId) return;
      if (e instanceof ApiError && e.status === 404) {
        readFor = { userId, absent: true };
        set(null);
      } // offline: keep what was known
    });
}

/** Turns it on or off at once; back as it was if the server refuses. */
export async function setMuted(next: boolean): Promise<void> {
  const before = muted;
  set(next);
  try {
    const r = await apiRequest<{ muted: boolean }>("/api/messages/quiet", { method: "PUT", body: { muted: next } });
    set(r.muted);
  } catch (e) {
    set(before);
    throw e;
  }
}

/**
 * The sourdine for this account (null where it does not exist), read again when the app comes back,
 * and changed live when he turns it on or off on another screen.
 */
export function useQuiet(userId: number | undefined): boolean | null {
  const value = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => muted,
  );
  useEffect(() => {
    if (!userId) return;
    if (readFor?.userId !== userId) {
      readFor = { userId, absent: false };
      set(null);
    }
    refresh(userId);
    const onVisible = () => document.visibilityState === "visible" && refresh(userId);
    document.addEventListener("visibilitychange", onVisible);
    const stop = listen<{ muted: boolean }>("/user/queue/quiet", (r) => {
      if (readFor?.userId === userId && !readFor.absent) set(r.muted);
    });
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      stop();
    };
  }, [userId]);
  return value;
}
