import { useEffect, useSyncExternalStore } from "react";
import { apiRequest } from "../../../lib/api/client";
import { isCybwuji, type Who } from "./codes";
import { liteOn } from "../../../lib/lite";

/**
 * (✦) My way with the Cybwuji, on my account (the same on all my devices): offered or not (in the
 * reactions, the « + » and the stickers; those received always show), how their row under the emojis opens, and
 * their colours. The row's last state ( « comme la dernière fois ») is kept on this phone.
 */
export interface CybwujiSettings {
  enabled: boolean;
  row: "last" | "open" | "closed";
  colours: "theirs" | "theme";
  /** The one that lives in my conversation (Options › Expression), or none. */
  companion: Who | "none";
  /** Whether my account may have one at all (the server says: account n°1 alone). */
  companionAllowed: boolean;
}

const PATH = "/api/me/cybwuji";
export const CYBWUJI_DEFAULTS: CybwujiSettings = { enabled: true, row: "last", colours: "theirs", companion: "none", companionAllowed: false };

let current: CybwujiSettings = CYBWUJI_DEFAULTS;
const listeners = new Set<() => void>();
const set = (next: CybwujiSettings) => {
  current = next;
  listeners.forEach((l) => l());
};

/** Read again from the server (MemoChat opening). Failed: the ones known stay. */
export function refreshCybwuji(): Promise<void> {
  return apiRequest<CybwujiSettings>(PATH)
    .then((s) => set({ ...CYBWUJI_DEFAULTS, ...s })) // (a server from before the companion says none)
    .catch(() => {});
}

/** Kept on my account; shown at once, back as before if the server says no. */
export async function saveCybwuji(next: CybwujiSettings): Promise<void> {
  const before = current;
  set(next);
  try {
    set({ ...CYBWUJI_DEFAULTS, ...(await apiRequest<CybwujiSettings>(PATH, { method: "PUT", body: next })) });
  } catch (e) {
    set(before);
    throw e;
  }
}

/** My settings, kept up to date; read again when MemoChat opens (one account at a time). */
export function useCybwuji(userId?: number): CybwujiSettings {
  useEffect(() => {
    if (userId) void refreshCybwuji();
  }, [userId]);
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => current,
  );
}

/** (🔋) Whether they are offered here: as I chose, except on this phone while it saves its battery (none at all). */
export const cybwujiOn = (s: CybwujiSettings): boolean => s.enabled && !liteOn();

/* ── The row under the emojis, as I left it (this phone) ── */
const ROW_KEY = "memochat.cybwuji.rowOpen";
export function writeRowOpen(open: boolean): void {
  try {
    localStorage.setItem(ROW_KEY, open ? "1" : "0");
  } catch {
    /* private mode: it opens closed next time, nothing else lost */
  }
}
function readRowOpen(): boolean {
  try {
    return localStorage.getItem(ROW_KEY) === "1";
  } catch {
    return false;
  }
}
/** Whether the row starts open when the bar opens. */
export const rowStartsOpen = (s: CybwujiSettings): boolean => cybwujiOn(s) && (s.row === "open" || (s.row === "last" && readRowOpen()));

/* ── The stickers I sent lately, newest first (this phone, like the reactions' recents) ── */
const STICKERS_KEY = "memochat.cybwuji.recentStickers";
const MAX_RECENT_STICKERS = 8;
export function readStickerRecents(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(STICKERS_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && isCybwuji(x)).slice(0, MAX_RECENT_STICKERS) : [];
  } catch {
    return [];
  }
}
export function rememberSticker(code: string): void {
  const next = [code, ...readStickerRecents().filter((c) => c !== code)].slice(0, MAX_RECENT_STICKERS);
  try {
    localStorage.setItem(STICKERS_KEY, JSON.stringify(next));
  } catch {
    /* private mode: no recents, nothing else lost */
  }
}
