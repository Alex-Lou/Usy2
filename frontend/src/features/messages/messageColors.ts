import { useCallback, useEffect, useLayoutEffect, useState, type CSSProperties } from "react";
import { apiRequest } from "../../lib/api/client";

/**
 * 🎨 MemoChat's colours, each person's own (their screens only, kept on their account): the stone
 * (buttons, paws), the glass (bubbles, fields, the screen) and the glow inside the glass, each a
 * hue with its strength. tokens.css turns the three into every colour of MemoChat; always dark
 * and glassy, whatever is chosen.
 */

/** One colour of the wheel: its hue (0 to 359) and its strength (0: grey, 100: full). */
export interface Tint {
  hue: number;
  sat: number;
}

/**
 * How many count: 1, the stone everywhere; 2, the glass apart; 3, the glow apart too.
 * The three tints are kept anyway, so going from 3 to 1 and back loses nothing.
 */
export interface MessageColors {
  count: 1 | 2 | 3;
  stone: Tint;
  glass: Tint;
  glow: Tint;
}

export const EMERALD: MessageColors = { count: 2, stone: { hue: 156, sat: 100 }, glass: { hue: 177, sat: 100 }, glow: { hue: 177, sat: 100 } };

const two = (stone: number, glass: number): MessageColors => ({
  count: 2,
  stone: { hue: stone, sat: 100 },
  glass: { hue: glass, sat: 100 },
  glow: { hue: glass, sat: 100 },
});

/** The ready-made palettes. */
export const PALETTES: { name: string; colors: MessageColors }[] = [
  { name: "Émeraude", colors: EMERALD },
  { name: "Saphir", colors: two(218, 206) },
  { name: "Améthyste", colors: two(272, 262) },
  { name: "Rubis", colors: two(350, 342) },
  { name: "Ambre", colors: two(32, 26) },
  { name: "Aurore", colors: { count: 3, stone: { hue: 318, sat: 100 }, glass: { hue: 196, sat: 100 }, glow: { hue: 268, sat: 100 } } },
  { name: "Graphite", colors: { count: 1, stone: { hue: 200, sat: 12 }, glass: { hue: 200, sat: 12 }, glow: { hue: 200, sat: 12 } } },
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

export function sameColors(a: MessageColors, b: MessageColors): boolean {
  const x = inUse(a);
  const y = inUse(b);
  return a.count === b.count && x.every((t, i) => t.hue === y[i].hue && t.sat === y[i].sat);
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

/** MemoChat in these colours (the page), until clearColors(). */
export function applyColors(c: MessageColors): void {
  const root = document.documentElement;
  for (const [name, value] of Object.entries(colorVars(c))) root.style.setProperty(name, value);
}

function clearColors(): void {
  const root = document.documentElement;
  for (const name of Object.keys(colorVars(EMERALD))) root.style.removeProperty(name);
}

/** As the server keeps them (all null: the emerald). */
interface ColorsDto {
  colors: number | null;
  stoneHue: number | null;
  stoneSat: number | null;
  glassHue: number | null;
  glassSat: number | null;
  glowHue: number | null;
  glowSat: number | null;
}

function fromDto(d: ColorsDto): MessageColors {
  if (d.colors !== 1 && d.colors !== 2 && d.colors !== 3) return EMERALD;
  return {
    count: d.colors,
    stone: { hue: d.stoneHue ?? 0, sat: d.stoneSat ?? 100 },
    glass: { hue: d.glassHue ?? 0, sat: d.glassSat ?? 100 },
    glow: { hue: d.glowHue ?? 0, sat: d.glowSat ?? 100 },
  };
}

function toDto(c: MessageColors): Partial<ColorsDto> {
  if (sameColors(c, EMERALD)) return {}; // the emerald: nothing kept
  return {
    colors: c.count,
    stoneHue: c.stone.hue,
    stoneSat: c.stone.sat,
    glassHue: c.glass.hue,
    glassSat: c.glass.sat,
    glowHue: c.glow.hue,
    glowSat: c.glow.sat,
  };
}

/** This device's copy, so MemoChat opens in the right colours before the server answers. */
const cacheKey = (userId: number) => `memocat.messageColors.${userId}`;

function cached(userId: number | undefined): MessageColors {
  if (userId === undefined) return EMERALD;
  try {
    const c = JSON.parse(localStorage.getItem(cacheKey(userId)) ?? "null") as MessageColors | null;
    return c && [1, 2, 3].includes(c.count) && c.stone && c.glass && c.glow ? c : EMERALD;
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
