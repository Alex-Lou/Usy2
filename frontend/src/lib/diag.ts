/*
 * ⏱ What was slow on this phone, kept on it (never sent): the readings that took long or failed, and
 * the freezes (lags.ts). Shown in Réglages to account n°1 alone (DiagSetting), to see what really lags
 * instead of guessing. The last 40, kept across launches (the app is often restarted when it lags).
 */
export interface DiagEntry {
  at: number;
  kind: "request" | "freeze";
  what: string;
  ms: number;
  /** A request's answer (HTTP status), or « coupée » when none came. */
  result?: string;
}

const KEY = "memocat.diag";
const MAX = 40;
/** A request is noted from this long (or when it fails). */
export const SLOW_MS = 1500;

const listeners = new Set<() => void>();

export function readDiag(): DiagEntry[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? (v as DiagEntry[]) : [];
  } catch {
    return [];
  }
}

export function noteDiag(e: DiagEntry): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([e, ...readDiag()].slice(0, MAX)));
  } catch {
    /* private storage: nothing kept */
  }
  listeners.forEach((l) => l());
}

export function clearDiag(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
  listeners.forEach((l) => l());
}

export function onDiag(l: () => void): () => void {
  listeners.add(l);
  return () => void listeners.delete(l);
}

/** An address without what identifies (numbers, query): « /api/assets/42?v=2 » → « /api/assets/:id ». */
export function pathOf(url: string): string {
  const path = url.replace(/^https?:\/\/[^/]+/, "").split("?")[0];
  return path.replace(/\/\d+(?=\/|$)/g, "/:id").slice(0, 60);
}
