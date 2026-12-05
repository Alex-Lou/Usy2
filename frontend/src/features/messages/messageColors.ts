import { useCallback, useEffect, useLayoutEffect, useState, type CSSProperties } from "react";
import { apiRequest } from "../../lib/api/client";
import { setBarsLight } from "./systemBars";

/**
 * 🎨 MemoChat's colours, each person's own (their screens only, kept on their account): the stone
 * (buttons, paws), the glass (bubbles, fields, the screen) and the glow inside the glass, each a
 * hue with its strength, and how clear it all is (from the deepest night to the brightest light).
 * tokens.css turns them into every colour of MemoChat, always glassy.
 */

/** One colour of the wheel: its hue (0 to 359) and its strength (0: grey, 100: full). */
export interface Tint {
  hue: number;
  sat: number;
}

/**
 * How many count: 1, the stone everywhere; 2, the glass apart; 3, the glow apart too.
 * The three tints are kept anyway, so going from 3 to 1 and back loses nothing.
 * lum: how clear, 0 (the deepest night) to 100 (the brightest light); under 50 dark, from 50
 * light; 25 is MemoChat's own dark.
 */
export interface MessageColors {
  count: 1 | 2 | 3;
  stone: Tint;
  glass: Tint;
  glow: Tint;
  lum: number;
}

/** MemoChat's own dark. */
export const OWN_DARK = 25;

export const EMERALD: MessageColors = { count: 2, stone: { hue: 156, sat: 100 }, glass: { hue: 177, sat: 100 }, glow: { hue: 177, sat: 100 }, lum: OWN_DARK };

const two = (stone: number, glass: number): MessageColors => ({
  count: 2,
  stone: { hue: stone, sat: 100 },
  glass: { hue: glass, sat: 100 },
  glow: { hue: glass, sat: 100 },
  lum: OWN_DARK,
});

/** The ready-made palettes. */
export const PALETTES: { name: string; colors: MessageColors }[] = [
  { name: "Émeraude", colors: EMERALD },
  { name: "Saphir", colors: two(218, 206) },
  { name: "Améthyste", colors: two(272, 262) },
  { name: "Rubis", colors: two(350, 342) },
  { name: "Ambre", colors: two(32, 26) },
  { name: "Aurore", colors: { count: 3, stone: { hue: 318, sat: 100 }, glass: { hue: 196, sat: 100 }, glow: { hue: 268, sat: 100 }, lum: OWN_DARK } },
  { name: "Graphite", colors: { count: 1, stone: { hue: 200, sat: 12 }, glass: { hue: 200, sat: 12 }, glow: { hue: 200, sat: 12 }, lum: OWN_DARK } },
];

/** The three colours as shown: with 1, the stone is the glass and the glow; with 2, the glass is the glow. */
function shown(c: MessageColors): { stone: Tint; glass: Tint; glow: Tint } {
  const glass = c.count >= 2 ? c.glass : c.stone;
  return { stone: c.stone, glass, glow: c.count === 3 ? c.glow : glass };
}

/** The tints that count, in the wheel's order (1 to 3 handles). */
export function inUse(c: MessageColors): Tint[] {
  return [c.stone, c.glass, c.glow].slice(0, c.count);
}

/** The same hues (a palette, whatever the clarity). */
export function sameColors(a: MessageColors, b: MessageColors): boolean {
  const x = inUse(a);
  const y = inUse(b);
  return a.count === b.count && x.every((t, i) => t.hue === y[i].hue && t.sat === y[i].sat);
}

/** The same hues and the same clarity. */
export const sameLook = (a: MessageColors, b: MessageColors) => sameColors(a, b) && a.lum === b.lum;

/**
 * The clarity as tokens.css takes it: light or dark, and how far from MemoChat's own (--msg-k,
 * 1: as it was; the lightnesses of the dark, or how far each light colour is from white, times it).
 * Under 50: from the deepest night (0.55) to MemoChat's own dark (1, at 25) to a soft dark (1.9);
 * from 50: from a soft light (2) to the light (1.3, at 75) to the brightest it goes (1, never glaring).
 */
export function clarity(lum: number): { light: boolean; k: number } {
  const v = Math.max(0, Math.min(100, lum));
  if (v < 50) return { light: false, k: v <= 25 ? 0.55 + (0.45 * v) / 25 : 1 + (0.9 * (v - 25)) / 25 };
  return { light: true, k: v <= 75 ? 2 - (0.7 * (v - 50)) / 25 : 1.3 - (0.3 * (v - 75)) / 25 };
}

/** The CSS variables tokens.css reads (on the page, or on a .msg-colors sample). */
export function colorVars(c: MessageColors): Record<string, string> {
  const s = shown(c);
  const vars: Record<string, string> = {};
  for (const part of ["stone", "glass", "glow"] as const) {
    vars[`--msg-hue-${part}`] = String(s[part].hue);
    vars[`--msg-sat-${part}`] = String(s[part].sat / 100);
  }
  return vars;
}

/** For a sample element's style (a palette, the count tiles). */
export const sampleStyle = (c: MessageColors) => colorVars(c) as CSSProperties;

/** MemoChat in these colours and this clarity (the page, the phone's status bar), until clearColors(). */
export function applyColors(c: MessageColors): void {
  const root = document.documentElement;
  for (const [name, value] of Object.entries(colorVars(c))) root.style.setProperty(name, value);
  const { light, k } = clarity(c.lum);
  root.style.setProperty("--msg-k", k.toFixed(3));
  root.classList.toggle("msg-light", light);
  setBarsLight(light);
}

function clearColors(): void {
  const root = document.documentElement;
  for (const name of Object.keys(colorVars(EMERALD))) root.style.removeProperty(name);
  root.style.removeProperty("--msg-k");
  root.classList.remove("msg-light");
  setBarsLight(null);
}

/** As the server keeps them (all null: the emerald, in MemoChat's own dark). */
interface ColorsDto {
  colors: number | null;
  stoneHue: number | null;
  stoneSat: number | null;
  glassHue: number | null;
  glassSat: number | null;
  glowHue: number | null;
  glowSat: number | null;
  lum?: number | null; // (not from a server older than the clarity)
}

const lumOf = (v: unknown) => (typeof v === "number" && v >= 0 && v <= 100 ? Math.round(v) : OWN_DARK);

function fromDto(d: ColorsDto): MessageColors {
  if (d.colors !== 1 && d.colors !== 2 && d.colors !== 3) return { ...EMERALD, lum: lumOf(d.lum) };
  return {
    count: d.colors,
    stone: { hue: d.stoneHue ?? 0, sat: d.stoneSat ?? 100 },
    glass: { hue: d.glassHue ?? 0, sat: d.glassSat ?? 100 },
    glow: { hue: d.glowHue ?? 0, sat: d.glowSat ?? 100 },
    lum: lumOf(d.lum),
  };
}

function toDto(c: MessageColors): Partial<ColorsDto> {
  if (sameLook(c, EMERALD)) return {}; // the emerald in MemoChat's own dark: nothing kept
  return {
    colors: c.count,
    stoneHue: c.stone.hue,
    stoneSat: c.stone.sat,
    glassHue: c.glass.hue,
    glassSat: c.glass.sat,
    glowHue: c.glow.hue,
    glowSat: c.glow.sat,
    lum: c.lum === OWN_DARK ? null : c.lum,
  };
}

/** This device's copy, so MemoChat opens in the right colours before the server answers. */
const cacheKey = (userId: number) => `memocat.messageColors.${userId}`;

function cached(userId: number | undefined): MessageColors {
  if (userId === undefined) return EMERALD;
  try {
    const c = JSON.parse(localStorage.getItem(cacheKey(userId)) ?? "null") as MessageColors | null;
    return c && [1, 2, 3].includes(c.count) && c.stone && c.glass && c.glow ? { ...c, lum: lumOf(c.lum) } : EMERALD;
  } catch {
    return EMERALD;
  }
}

function remember(userId: number, c: MessageColors): void {
  try {
    localStorage.setItem(cacheKey(userId), JSON.stringify(c));
  } catch {
    // private browsing: the server's copy still comes each time
  }
}

/**
 * My MemoChat colours, on the page while MemoChat is open: this device's copy at once, then the
 * server's (every device agrees). `save` keeps new ones on my account.
 */
/** My MemoChat colours as the server keeps them, without putting them on the page (« Reprendre mon look MemoChat » in MemoCat). */
export async function fetchMyMessageColors(): Promise<MessageColors> {
  return fromDto(await apiRequest<ColorsDto>("/api/me/message-colors"));
}

export function useMessageColors(userId: number | undefined) {
  const [colors, setColors] = useState<MessageColors>(() => cached(userId));

  useLayoutEffect(() => applyColors(colors), [colors]);
  useEffect(() => clearColors, []); // leaving MemoChat: MemoCat keeps its own look

  useEffect(() => {
    if (userId === undefined) return;
    setColors(cached(userId));
    let alive = true;
    apiRequest<ColorsDto>("/api/me/message-colors")
      .then((dto) => {
        if (!alive) return;
        const c = fromDto(dto);
        setColors(c);
        remember(userId, c);
      })
      .catch(() => {}); // offline: this device's copy
    return () => {
      alive = false;
    };
  }, [userId]);

  const save = useCallback(
    async (next: MessageColors) => {
      const c = fromDto(await apiRequest<ColorsDto>("/api/me/message-colors", { method: "PUT", body: toDto(next) }));
      setColors(c);
      if (userId !== undefined) remember(userId, c);
    },
    [userId],
  );

  return { colors, save };
}
