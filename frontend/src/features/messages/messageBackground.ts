import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../lib/api/client";
import { isPattern, type PatternId } from "../../lib/patterns";
import type { Tint } from "./messageColors";

/**
 * 🖼️ MemoChat's background, each person's own (behind their conversation only, kept on their
 * account): a base (a photo, darkened and a little blurred; a gradient of two colours; one plain
 * colour; none: MemoChat's own) and, over it or not, faint patterns. Shown by ChatBackdrop;
 * chosen in Options › Fond. null: neither (MemoChat's own, no patterns).
 */
// The patterns, the same in both apps (see lib/patterns.ts).
export { PATTERNS, type PatternId } from "../../lib/patterns";

/** {@code lum} (gradient, plain colour): its own clarity, 0 the darkest to 100 the lightest; none (or 50): as MemoChat's clarity draws it. */
export type BackgroundBase =
  | { kind: "photo"; assetId: number }
  | { kind: "gradient"; from: Tint; to: Tint; lum?: number }
  | { kind: "plain"; color: Tint; lum?: number };

export interface MessageBackground {
  base: BackgroundBase | null;
  pattern: PatternId | null;
}

/** A base and patterns together (neither: null, MemoChat's own). */
export function backgroundOf(base: BackgroundBase | null, pattern: PatternId | null): MessageBackground | null {
  return base || pattern ? { base, pattern } : null;
}


/** Where the wheel starts for a new gradient or plain colour (the maquette's). */
export const START = { from: { hue: 268, sat: 90 }, to: { hue: 188, sat: 100 }, plain: { hue: 338, sat: 80 } };

export function sameBackground(a: MessageBackground | null, b: MessageBackground | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** As the server keeps it (all null: MemoChat's own, no patterns). */
interface BackgroundDto {
  kind: string | null;
  assetId: number | null;
  hue1: number | null;
  sat1: number | null;
  hue2: number | null;
  sat2: number | null;
  pattern: string | null;
  lum?: number | null; // (not from a server older than the background's own clarity)
}

function baseFromDto(d: BackgroundDto): BackgroundBase | null {
  const tint = (hue: number | null, sat: number | null): Tint => ({ hue: hue ?? 0, sat: sat ?? 100 });
  const lum = typeof d.lum === "number" && d.lum >= 0 && d.lum <= 100 ? { lum: d.lum } : {};
  switch (d.kind) {
    case "photo":
      return d.assetId ? { kind: "photo", assetId: d.assetId } : null;
    case "gradient":
      return { kind: "gradient", from: tint(d.hue1, d.sat1), to: tint(d.hue2, d.sat2), ...lum };
    case "plain":
      return { kind: "plain", color: tint(d.hue1, d.sat1), ...lum };
    default:
      return null;
  }
}


function fromDto(d: BackgroundDto): MessageBackground | null {
  return backgroundOf(baseFromDto(d), isPattern(d.pattern) ? d.pattern : null);
}

function baseToDto(b: BackgroundBase | null): Partial<BackgroundDto> {
  if (!b) return {};
  if (b.kind === "photo") return { kind: "photo", assetId: b.assetId };
  if (b.kind === "gradient") return { kind: "gradient", hue1: b.from.hue, sat1: b.from.sat, hue2: b.to.hue, sat2: b.to.sat, lum: b.lum ?? null };
  return { kind: "plain", hue1: b.color.hue, sat1: b.color.sat, lum: b.lum ?? null };
}

function toDto(b: MessageBackground | null): Partial<BackgroundDto> {
  return b ? { ...baseToDto(b.base), pattern: b.pattern } : {};
}

/** This device's copy, so MemoChat opens with it before the server answers. */
const cacheKey = (userId: number) => `memocat.messageBackground.${userId}`;

function cached(userId: number | undefined): MessageBackground | null {
  if (userId === undefined) return null;
  try {
    const b = JSON.parse(localStorage.getItem(cacheKey(userId)) ?? "null") as MessageBackground | null;
    const baseOk = b?.base === null || ["photo", "gradient", "plain"].includes(b?.base?.kind ?? "");
    return b && baseOk && (b.pattern === null || isPattern(b.pattern)) ? b : null;
  } catch {
    return null;
  }
}

function remember(userId: number, b: MessageBackground | null): void {
  try {
    localStorage.setItem(cacheKey(userId), JSON.stringify(b));
  } catch {
    // private browsing: the server's copy still comes each time
  }
}

// One shared copy for the screen and Options, so a save or a try shows at once.
let current: { userId: number; background: MessageBackground | null } | null = null;
/** Being tried in Options, not saved yet (undefined: none). */
let trying: MessageBackground | null | undefined;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
const mineOf = (userId: number | undefined) => (userId !== undefined && current?.userId === userId ? current.background : cached(userId));

export function tryMessageBackground(b: MessageBackground | null | undefined): void {
  trying = b;
  notify();
}

/**
 * My MemoChat background: this device's copy at once, then the server's (every device agrees).
 * `shown`: the one being tried, else mine. `save` keeps a new one on my account (null: none).
 */
/** My MemoChat background as the server keeps it, without showing it (« Reprendre mon look MemoChat » in MemoCat). */
export async function fetchMyMessageBackground(): Promise<MessageBackground | null> {
  return fromDto(await apiRequest<BackgroundDto>("/api/me/message-background"));
}

export function useMessageBackground(userId: number | undefined) {
  const [background, setBackground] = useState<MessageBackground | null>(() => mineOf(userId));
  const [tried, setTried] = useState(trying);

  useEffect(() => {
    const listener = () => {
      setBackground(mineOf(userId));
      setTried(trying);
    };
    listeners.add(listener);
    listener();
    return () => void listeners.delete(listener);
  }, [userId]);

  useEffect(() => {
    if (userId === undefined) return;
    let alive = true;
    apiRequest<BackgroundDto>("/api/me/message-background")
      .then((dto) => {
        if (!alive) return;
        current = { userId, background: fromDto(dto) };
        remember(userId, current.background);
        notify();
      })
      .catch(() => {}); // offline: this device's copy
    return () => {
      alive = false;
    };
  }, [userId]);

  const save = useCallback(
    async (next: MessageBackground | null) => {
      const b = fromDto(await apiRequest<BackgroundDto>("/api/me/message-background", { method: "PUT", body: toDto(next) }));
      if (userId === undefined) return;
      current = { userId, background: b };
      remember(userId, b);
      notify();
    },
    [userId],
  );

  return { background, shown: tried !== undefined ? tried : background, save };
}
