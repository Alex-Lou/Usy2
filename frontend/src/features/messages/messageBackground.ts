import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../lib/api/client";
import type { Tint } from "./messageColors";

/**
 * 🖼️ MemoChat's background, each person's own (behind their conversation only, kept on their
 * account): a base (a photo, darkened and a little blurred; a gradient of two colours; one plain
 * colour; none: MemoChat's own) and, over it or not, faint patterns. Shown by ChatBackdrop;
 * chosen in Options › Fond. null: neither (MemoChat's own, no patterns).
 */
export type PatternId = "paws" | "hearts" | "stars" | "mix";

export type BackgroundBase =
  | { kind: "photo"; assetId: number }
  | { kind: "gradient"; from: Tint; to: Tint }
  | { kind: "plain"; color: Tint };

export interface MessageBackground {
  base: BackgroundBase | null;
  pattern: PatternId | null;
}

/** A base and patterns together (neither: null, MemoChat's own). */
export function backgroundOf(base: BackgroundBase | null, pattern: PatternId | null): MessageBackground | null {
  return base || pattern ? { base, pattern } : null;
}

/** The patterns' shapes, as masks (no colour of their own: tokens.css gives the ink). */
const PAW = '<ellipse cx="0" cy="6" rx="7" ry="6"/><circle cx="-7" cy="-4" r="2.6"/><circle cx="-2" cy="-8" r="2.6"/><circle cx="4" cy="-8" r="2.6"/><circle cx="8.5" cy="-3.5" r="2.6"/>';
const HEART = '<path d="M0 6 C0 -2 12 -2 12 6 C12 -2 24 -2 24 6 C24 14 12 20 12 24 C12 20 0 14 0 6Z"/>';
const STAR = '<path d="M0 -7 L2 -2 L7 -2 L3 1.5 L4.5 7 L0 4 L-4.5 7 L-3 1.5 L-7 -2 L-2 -2Z"/>';
const tile = (shapes: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">${shapes}</svg>`)}")`;
export const PATTERNS: { id: PatternId; label: string; mask: string }[] = [
  {
    id: "paws",
    label: "Pattes",
    mask: tile(`<g transform="translate(26 30) rotate(-18)">${PAW}</g><g transform="translate(88 88) rotate(20) scale(.8)">${PAW}</g>`),
  },
  {
    id: "hearts",
    label: "Cœurs",
    mask: tile(`<g transform="translate(18 20) scale(.6)">${HEART}</g><g transform="translate(78 76) scale(.5)">${HEART}</g>`),
  },
  {
    id: "stars",
    label: "Étoiles",
    mask: tile(`<g transform="translate(28 30)">${STAR}</g><g transform="translate(90 86) scale(.8)">${STAR}</g><g transform="translate(92 26) scale(.5)">${STAR}</g>`),
  },
  {
    id: "mix",
    label: "Mélange",
    mask: tile(
      `<g transform="translate(22 26) rotate(-18)">${PAW}</g><g transform="translate(84 30) scale(.55)">${HEART}</g>` +
        `<g transform="translate(40 86)">${STAR}</g><g transform="translate(92 92) rotate(20) scale(.8)">${PAW}</g>`,
    ),
  },
];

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
}

function baseFromDto(d: BackgroundDto): BackgroundBase | null {
  const tint = (hue: number | null, sat: number | null): Tint => ({ hue: hue ?? 0, sat: sat ?? 100 });
  switch (d.kind) {
    case "photo":
      return d.assetId ? { kind: "photo", assetId: d.assetId } : null;
    case "gradient":
      return { kind: "gradient", from: tint(d.hue1, d.sat1), to: tint(d.hue2, d.sat2) };
    case "plain":
      return { kind: "plain", color: tint(d.hue1, d.sat1) };
    default:
      return null;
  }
}

const isPattern = (id: unknown): id is PatternId => PATTERNS.some((p) => p.id === id);

function fromDto(d: BackgroundDto): MessageBackground | null {
  return backgroundOf(baseFromDto(d), isPattern(d.pattern) ? d.pattern : null);
}

function baseToDto(b: BackgroundBase | null): Partial<BackgroundDto> {
  if (!b) return {};
  if (b.kind === "photo") return { kind: "photo", assetId: b.assetId };
  if (b.kind === "gradient") return { kind: "gradient", hue1: b.from.hue, sat1: b.from.sat, hue2: b.to.hue, sat2: b.to.sat };
  return { kind: "plain", hue1: b.color.hue, sat1: b.color.sat };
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
