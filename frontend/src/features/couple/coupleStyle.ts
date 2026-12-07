import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../lib/api/client";
import { isPattern, PATTERNS, type PatternId } from "../../lib/patterns";
import type { BackgroundBase } from "../messages/messageBackground";
import { lumOf, withLum, type AppColors } from "../profile/appColors";
import { onCoupleActivity } from "./activity";
import type { NeonName } from "../../components/ui/Neon";

/**
 * 🎨 MemoCat's style, for both (Notre profil › Réglages communs › Style de MemoCat; see
 * CoupleStyleService.java): its colours, as « Mes couleurs » (each person's own still win on their
 * screens), and its background, as MemoChat's (a base, faint patterns over it or not). Shown by
 * SharedLook; null parts: MemoCat's own.
 */
export type StylePattern = PatternId;
/** How thick and warm the cards, buttons and tags are (null: glass, fine and light). */
export type StyleMaterial = "cushion" | "pebble" | "sewn";
export const MATERIALS: { id: StyleMaterial | null; label: string; sign: NeonName; hint: string }[] = [
  { id: null, label: "Verre", sign: "verre", hint: "fin et léger" },
  { id: "cushion", label: "Coussin", sign: "coussin", hint: "épais, moelleux, boutons bombés" },
  { id: "pebble", label: "Galet", sign: "galet", hint: "la pierre de MemoChat" },
  { id: "sewn", label: "Cousu", sign: "cousu", hint: "tissu chaud, couture en pointillé" },
];

export interface StyleBackground {
  base: BackgroundBase | null;
  pattern: StylePattern | null;
}

export interface CoupleStyle {
  colors: AppColors | null;
  background: StyleBackground | null;
  material: StyleMaterial | null;
}

export const NO_STYLE: CoupleStyle = { colors: null, background: null, material: null };

/** Its patterns: the same as MemoChat's (see lib/patterns.ts). */
export const STYLE_PATTERNS = PATTERNS;

/** The CSS variables tokens.css reads for these colours (on the page, or on a profile's .mc-look). */
export function styleVars(c: AppColors): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const part of ["accent", "tint", "glint"] as const) {
    vars[`--style-hue-${part}`] = String(c[part].hue);
    vars[`--style-sat-${part}`] = String(c[part].sat / 100);
  }
  vars["--style-lum"] = String(lumOf(c));
  return vars;
}

export function applyStyleColors(c: AppColors | null): () => void {
  const root = document.documentElement;
  if (!c) return () => {};
  root.dataset.styleColors = String(c.count);
  const vars = styleVars(c);
  for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
  return () => {
    delete root.dataset.styleColors;
    for (const name of Object.keys(vars)) root.style.removeProperty(name);
  };
}

export function sameStyle(a: CoupleStyle, b: CoupleStyle): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** As the server keeps it (all null: MemoCat's own); a profile's look too (Theme.style, the Nous theme). */
export interface StyleDto {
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
  material: string | null;
  lum?: number | null; // (not from a server older than the lightness)
}

const tint = (hue: number | null, sat: number | null) => ({ hue: hue ?? 0, sat: sat ?? 100 });
const isMaterial = (m: unknown): m is StyleMaterial => MATERIALS.some((x) => x.id !== null && x.id === m);

export function fromDto(d: StyleDto): CoupleStyle {
  const hues: AppColors | null =
    d.colors === 1 || d.colors === 2 || d.colors === 3
      ? { count: d.colors, accent: tint(d.accentHue, d.accentSat), tint: tint(d.tintHue, d.tintSat), glint: tint(d.glintHue, d.glintSat) }
      : null;
  const colors = hues && typeof d.lum === "number" ? withLum(hues, d.lum) : hues;
  const base: BackgroundBase | null =
    d.kind === "photo" && d.assetId ? { kind: "photo", assetId: d.assetId }
      : d.kind === "gradient" ? { kind: "gradient", from: tint(d.hue1, d.sat1), to: tint(d.hue2, d.sat2) }
        : d.kind === "plain" ? { kind: "plain", color: tint(d.hue1, d.sat1) }
          : null;
  const pattern = isPattern(d.pattern) ? d.pattern : null;
  return { colors, background: base || pattern ? { base, pattern } : null, material: isMaterial(d.material) ? d.material : null };
}

export function toDto(s: CoupleStyle): Partial<StyleDto> {
  const c = s.colors;
  const b = s.background?.base ?? null;
  return {
    ...(c && { colors: c.count, accentHue: c.accent.hue, accentSat: c.accent.sat, tintHue: c.tint.hue, tintSat: c.tint.sat, glintHue: c.glint.hue, glintSat: c.glint.sat, lum: c.lum ?? null }),
    ...(b?.kind === "photo" && { kind: "photo", assetId: b.assetId }),
    ...(b?.kind === "gradient" && { kind: "gradient", hue1: b.from.hue, sat1: b.from.sat, hue2: b.to.hue, sat2: b.to.sat }),
    ...(b?.kind === "plain" && { kind: "plain", hue1: b.color.hue, sat1: b.color.sat }),
    pattern: s.background?.pattern ?? null,
    material: s.material,
  };
}

/** This device's copy, so MemoCat opens in its style before the server answers. */
const CACHE = "memocat.coupleStyle";
function cached(): CoupleStyle {
  try {
    const s = JSON.parse(localStorage.getItem(CACHE) ?? "null") as CoupleStyle | null;
    return s && "colors" in s && "background" in s ? { ...s, material: isMaterial(s.material) ? s.material : null } : NO_STYLE;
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
