import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../lib/api/client";
import { PATTERNS as CHAT_PATTERNS, type BackgroundBase } from "../messages/messageBackground";
import type { AppColors } from "../profile/appColors";
import { onCoupleActivity } from "./activity";

/**
 * 🎨 MemoCat's style, for both (Notre profil › Réglages communs › Style de MemoCat; see
 * CoupleStyleService.java): its colours, as « Mes couleurs » (each person's own still win on their
 * screens), and its background, as MemoChat's (a base, faint patterns over it or not). Shown by
 * SharedLook; null parts: MemoCat's own.
 */
export type StylePattern = "paws" | "hearts" | "stars" | "mix" | "moons" | "flowers" | "clouds";

export interface StyleBackground {
  base: BackgroundBase | null;
  pattern: StylePattern | null;
}

export interface CoupleStyle {
  colors: AppColors | null;
  background: StyleBackground | null;
}

export const NO_STYLE: CoupleStyle = { colors: null, background: null };

/** The patterns' shapes (masks): MemoChat's four, then three of MemoCat's own. */
const MOON = '<path d="M6 -9 A10 10 0 1 0 9 6 A8 8 0 1 1 6 -9Z"/>';
const FLOWER = '<circle cx="0" cy="-6" r="4"/><circle cx="5.7" cy="-1.9" r="4"/><circle cx="3.5" cy="4.9" r="4"/><circle cx="-3.5" cy="4.9" r="4"/><circle cx="-5.7" cy="-1.9" r="4"/>';
const CLOUD = '<path d="M-12 4 a6 6 0 0 1 2 -11 a8 8 0 0 1 15 -1 a6 6 0 0 1 7 12 z"/>';
const tile = (shapes: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">${shapes}</svg>`)}")`;
export const STYLE_PATTERNS: { id: StylePattern; label: string; mask: string; fresh?: boolean }[] = [
  ...CHAT_PATTERNS,
  { id: "moons", label: "Lunes", fresh: true, mask: tile(`<g transform="translate(28 32)">${MOON}</g><g transform="translate(86 84) scale(.7) rotate(30)">${MOON}</g>`) },
  { id: "flowers", label: "Fleurs", fresh: true, mask: tile(`<g transform="translate(28 30)">${FLOWER}</g><g transform="translate(88 86) scale(.75)">${FLOWER}</g>`) },
  { id: "clouds", label: "Nuages", fresh: true, mask: tile(`<g transform="translate(34 34)">${CLOUD}</g><g transform="translate(90 88) scale(.7)">${CLOUD}</g>`) },
];

/** MemoCat in these colours for both (null: its own), until the returned function puts it back. */
export function applyStyleColors(c: AppColors | null): () => void {
  const root = document.documentElement;
  if (!c) return () => {};
  root.dataset.styleColors = String(c.count);
  const vars: Record<string, string> = {};
  for (const part of ["accent", "tint", "glint"] as const) {
    vars[`--style-hue-${part}`] = String(c[part].hue);
    vars[`--style-sat-${part}`] = String(c[part].sat / 100);
  }
  for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
  return () => {
    delete root.dataset.styleColors;
    for (const name of Object.keys(vars)) root.style.removeProperty(name);
  };
}

export function sameStyle(a: CoupleStyle, b: CoupleStyle): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** As the server keeps it (all null: MemoCat's own). */
interface StyleDto {
  colors: number | null;
  accentHue: number | null;
  accentSat: number | null;
  tintHue: number | null;
  tintSat: number | null;
  glintHue: number | null;
  glintSat: number | null;
  kind: string | null;
  assetId: number | null;
  hue1: number | null;
  sat1: number | null;
  hue2: number | null;
  sat2: number | null;
  pattern: string | null;
}

const tint = (hue: number | null, sat: number | null) => ({ hue: hue ?? 0, sat: sat ?? 100 });
const isPattern = (id: unknown): id is StylePattern => STYLE_PATTERNS.some((p) => p.id === id);

function fromDto(d: StyleDto): CoupleStyle {
  const colors: AppColors | null =
    d.colors === 1 || d.colors === 2 || d.colors === 3
      ? { count: d.colors, accent: tint(d.accentHue, d.accentSat), tint: tint(d.tintHue, d.tintSat), glint: tint(d.glintHue, d.glintSat) }
      : null;
  const base: BackgroundBase | null =
    d.kind === "photo" && d.assetId ? { kind: "photo", assetId: d.assetId }
      : d.kind === "gradient" ? { kind: "gradient", from: tint(d.hue1, d.sat1), to: tint(d.hue2, d.sat2) }
        : d.kind === "plain" ? { kind: "plain", color: tint(d.hue1, d.sat1) }
          : null;
  const pattern = isPattern(d.pattern) ? d.pattern : null;
  return { colors, background: base || pattern ? { base, pattern } : null };
}

function toDto(s: CoupleStyle): Partial<StyleDto> {
  const c = s.colors;
  const b = s.background?.base ?? null;
  return {
    ...(c && { colors: c.count, accentHue: c.accent.hue, accentSat: c.accent.sat, tintHue: c.tint.hue, tintSat: c.tint.sat, glintHue: c.glint.hue, glintSat: c.glint.sat }),
    ...(b?.kind === "photo" && { kind: "photo", assetId: b.assetId }),
    ...(b?.kind === "gradient" && { kind: "gradient", hue1: b.from.hue, sat1: b.from.sat, hue2: b.to.hue, sat2: b.to.sat }),
    ...(b?.kind === "plain" && { kind: "plain", hue1: b.color.hue, sat1: b.color.sat }),
    pattern: s.background?.pattern ?? null,
  };
}

/** This device's copy, so MemoCat opens in its style before the server answers. */
const CACHE = "memocat.coupleStyle";
function cached(): CoupleStyle {
  try {
    const s = JSON.parse(localStorage.getItem(CACHE) ?? "null") as CoupleStyle | null;
    return s && "colors" in s && "background" in s ? s : NO_STYLE;
  } catch {
    return NO_STYLE;
  }
}
function remember(s: CoupleStyle): void {
  try {
    localStorage.setItem(CACHE, JSON.stringify(s));
  } catch {
    // private browsing: the server's copy still comes each time
  }
}

// One shared copy for the layout and the Style page, so a save or a try shows everywhere at once.
let current: CoupleStyle | null = null;
let loading: Promise<void> | null = null;
/** Being tried on the Style page, not saved yet (undefined: none). */
let trying: CoupleStyle | undefined;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
const publish = (s: CoupleStyle) => {
  current = s;
  remember(s);
  notify();
};
function load(): Promise<void> {
  loading ??= apiRequest<StyleDto>("/api/couple/style")
    .then((d) => publish(fromDto(d)))
    .catch(() => {}) // offline: this device's copy
    .finally(() => (loading = null));
  return loading;
}

export function tryCoupleStyle(s: CoupleStyle | undefined): void {
  trying = s;
  notify();
}

/**
 * MemoCat's style for both: this device's copy at once, then the server's, again when either of us
 * changes it. `shown`: the one being tried, else the saved one. `save` keeps a new one for both.
 */
export function useCoupleStyle() {
  const [style, setStyle] = useState<CoupleStyle>(() => current ?? cached());
  const [tried, setTried] = useState(trying);

  useEffect(() => {
    const listener = () => {
      setStyle(current ?? cached());
      setTried(trying);
    };
    listeners.add(listener);
    listener();
    if (!current) void load();
    const off = onCoupleActivity((a) => a.kind === "style" && void load());
    return () => {
      listeners.delete(listener);
      off();
    };
  }, []);

  const save = useCallback(async (next: CoupleStyle) => {
    publish(fromDto(await apiRequest<StyleDto>("/api/couple/style", { method: "PUT", body: toDto(next) })));
  }, []);

  return { style, shown: tried ?? style, save };
}
