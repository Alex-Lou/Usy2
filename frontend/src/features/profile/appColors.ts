import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { apiRequest } from "../../lib/api/client";
import type { Tint } from "../messages/messageColors";

/**
 * 🎨 MemoCat's colours, each person's own (their screens only, kept on their account; they win
 * over the shared accent of « Réglages communs »): the accent (title, buttons, links), the tint
 * of the background and cards, the glint (the title's gradient, badges), each a hue with its
 * strength. tokens.css (:root[data-app-colors]) turns them into MemoCat's colours. The same idea
 * as MemoChat's (messages/messageColors.ts), kept apart: each app's colours change on their own.
 */

/**
 * How many count: 1, the accent only (the background stays the app's); 2, the background takes
 * the tint; 3, the glint too. The three tints are kept anyway: going from 3 to 1 and back loses nothing.
 */
export interface AppColors {
  count: 1 | 2 | 3;
  accent: Tint;
  tint: Tint;
  glint: Tint;
  /** The colours a little darker or lighter: 0 to 100; absent, 50, as they always were (the background stays dark). */
  lum?: number;
}

/** As they always were: neither darker nor lighter. */
export const LUM_AS_ALWAYS = 50;
export const lumOf = (c: AppColors | null) => c?.lum ?? LUM_AS_ALWAYS;

/** These colours at this lightness (50: the key left out, so the same colours compare the same). */
export function withLum(c: AppColors, lum: number): AppColors {
  const { lum: _old, ...rest } = c;
  return lum === LUM_AS_ALWAYS ? rest : { ...rest, lum };
}

/** Where the wheel starts when none are chosen: the app's turquoise on its slate. */
export const APP_LOOK: AppColors = { count: 1, accent: { hue: 187, sat: 100 }, tint: { hue: 215, sat: 40 }, glint: { hue: 187, sat: 100 } };

const two = (accent: number, tint: number): AppColors => ({
  count: 2,
  accent: { hue: accent, sat: 100 },
  tint: { hue: tint, sat: 100 },
  glint: { hue: accent, sat: 100 },
});

/** The ready-made palettes; the first, the app's own look (nothing kept). */
export const PALETTES: { name: string; colors: AppColors | null }[] = [
  { name: "Turquoise", colors: null },
  { name: "Rose poudré", colors: two(335, 330) },
  { name: "Lavande", colors: two(262, 255) },
  { name: "Ambre", colors: two(36, 25) },
  { name: "Océan", colors: two(205, 212) },
  { name: "Forêt", colors: two(150, 160) },
  { name: "Aurore", colors: { count: 3, accent: { hue: 318, sat: 100 }, tint: { hue: 250, sat: 100 }, glint: { hue: 196, sat: 100 } } },
];

/** The tints that count, in the wheel's order (1 to 3 handles). */
export function inUse(c: AppColors): Tint[] {
  return [c.accent, c.tint, c.glint].slice(0, c.count);
}

/** The same hues (a palette), whatever their lightness. */
export function sameHues(a: AppColors | null, b: AppColors | null): boolean {
  if (!a || !b) return a === b;
  const x = inUse(a);
  const y = inUse(b);
  return a.count === b.count && x.every((t, i) => t.hue === y[i].hue && t.sat === y[i].sat);
}

/** The same colours: the same hues, as light. */
export function sameColors(a: AppColors | null, b: AppColors | null): boolean {
  return sameHues(a, b) && lumOf(a) === lumOf(b);
}

/** The CSS variables tokens.css reads (on the page, or on an .app-colors sample). */
function colorVars(c: AppColors): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const part of ["accent", "tint", "glint"] as const) {
    vars[`--app-hue-${part}`] = String(c[part].hue);
    vars[`--app-sat-${part}`] = String(c[part].sat / 100);
  }
  vars["--app-lum"] = String(lumOf(c));
  return vars;
}

/** For a sample element's style (a palette, the count tiles). */
export const sampleStyle = (c: AppColors | null) => colorVars(c ?? APP_LOOK) as CSSProperties;

/** MemoCat in these colours (null: its own look), until the returned function puts it back. */
export function applyAppColors(c: AppColors | null): () => void {
  const root = document.documentElement;
  if (!c) return () => {};
  root.dataset.appColors = String(c.count);
  const vars = colorVars(c);
  for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
  return () => {
    delete root.dataset.appColors;
    for (const name of Object.keys(vars)) root.style.removeProperty(name);
  };
}

/** As the server keeps them (all null: the app's own look). */
interface ColorsDto {
  colors: number | null;
  accentHue: number | null;
  accentSat: number | null;
  tintHue: number | null;
  tintSat: number | null;
  glintHue: number | null;
  glintSat: number | null;
  lum?: number | null; // (not from a server older than the lightness)
}

function fromDto(d: ColorsDto): AppColors | null {
  if (d.colors !== 1 && d.colors !== 2 && d.colors !== 3) return null;
  const c: AppColors = {
    count: d.colors,
    accent: { hue: d.accentHue ?? 0, sat: d.accentSat ?? 100 },
    tint: { hue: d.tintHue ?? 0, sat: d.tintSat ?? 100 },
    glint: { hue: d.glintHue ?? 0, sat: d.glintSat ?? 100 },
  };
  return typeof d.lum === "number" ? withLum(c, d.lum) : c;
}

function toDto(c: AppColors | null): Partial<ColorsDto> {
  if (!c) return {}; // the app's own look: nothing kept
  return {
    colors: c.count,
    accentHue: c.accent.hue,
    accentSat: c.accent.sat,
    tintHue: c.tint.hue,
    tintSat: c.tint.sat,
    glintHue: c.glint.hue,
    glintSat: c.glint.sat,
    lum: c.lum ?? null,
  };
}

/** This device's copy, so MemoCat opens in the right colours before the server answers. */
const cacheKey = (userId: number) => `memocat.appColors.${userId}`;

function cached(userId: number | undefined): AppColors | null {
  if (userId === undefined) return null;
  try {
    const c = JSON.parse(localStorage.getItem(cacheKey(userId)) ?? "null") as AppColors | null;
    return c && [1, 2, 3].includes(c.count) && c.accent && c.tint && c.glint ? c : null;
  } catch {
    return null;
  }
}

function remember(userId: number, c: AppColors | null): void {
  try {
    localStorage.setItem(cacheKey(userId), JSON.stringify(c));
  } catch {
    // private browsing: the server's copy still comes each time
  }
}

// One shared copy for the page and the settings, so a save shows everywhere at once.
let current: { userId: number; colors: AppColors | null } | null = null;
const listeners = new Set<() => void>();
const publish = (userId: number, colors: AppColors | null) => {
  current = { userId, colors };
  remember(userId, colors);
  listeners.forEach((l) => l());
};
const colorsOf = (userId: number | undefined) => (userId !== undefined && current?.userId === userId ? current.colors : cached(userId));

/** Being tried in « Mes couleurs », not saved yet: shown on the whole page meanwhile (undefined: none). */
let trying: AppColors | null | undefined;
export function tryAppColors(c: AppColors | null | undefined): void {
  trying = c;
  listeners.forEach((l) => l());
}

/**
 * My MemoCat colours: this device's copy at once, then the server's (every device agrees).
 * `save` keeps new ones on my account (null: back to the app's own look).
 */
export function useAppColors(userId: number | undefined) {
  const [colors, setColors] = useState<AppColors | null>(() => colorsOf(userId));
  const [tried, setTried] = useState(trying);

  useEffect(() => {
    const listener = () => {
      setColors(colorsOf(userId));
      setTried(trying);
    };
    listeners.add(listener);
    listener();
    return () => void listeners.delete(listener);
  }, [userId]);

  useEffect(() => {
    if (userId === undefined || current?.userId === userId) return;
    let alive = true;
    apiRequest<ColorsDto>("/api/me/app-colors")
      .then((dto) => alive && publish(userId, fromDto(dto)))
      .catch(() => {}); // offline: this device's copy
    return () => {
      alive = false;
    };
  }, [userId]);

  const save = useCallback(
    async (next: AppColors | null) => {
      const c = fromDto(await apiRequest<ColorsDto>("/api/me/app-colors", { method: "PUT", body: toDto(next) }));
      if (userId !== undefined) publish(userId, c);
    },
    [userId],
  );

  /** What the page shows: the ones being tried, else mine. */
  const shown = tried !== undefined ? tried : colors;
  return { colors, shown, save };
}
