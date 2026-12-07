import { useCallback, useEffect, useState } from "react";

/*
 * (✦) The figures of the « Constellation » scene that draws a figure (Options › Scène vivante): the
 * twelve of the zodiac and four famous ones, with their real stars, and the ones drawn on this phone
 * (the workshop, SkyWorkshop). Each comes to the scene the same way: its points in [0, 1]² (north
 * up, east left, its shape kept), each with its brightness, and its lines.
 */

/** A star of a figure: where (0–1, y down) and how bright (0.35 faint … 1.1 very bright). */
export interface SkyStar {
  x: number;
  y: number;
  b: number;
}
export interface SkyFigure {
  name: string;
  stars: SkyStar[];
  lines: [number, number][];
}
/** One drawn on this phone. */
export interface MyFigure extends SkyFigure {
  id: string;
}

/** The most a figure can have (the scene's room: 24 stars, 22 lines, with the conversation's own). */
export const MAX_STARS = 20, MAX_LINES = 22;
/** The three brightnesses a drawn star can have (touched again: the next one). */
export const BRIGHT = [0.55, 0.85, 1.1];

// Right ascension, declination (degrees, J2000), magnitude.
type Raw = [number, number, number];
const FIG: Record<string, { name: string; stars: Raw[]; lines: [number, number][] }> = {
  belier: { name: "Bélier", stars: [[31.79, 23.46, 2.0], [28.66, 20.81, 2.64], [28.38, 19.29, 3.86], [42.7, 27.26, 3.63], [47.91, 19.73, 4.35], [44.8, 21.34, 4.63], [41.98, 29.25, 4.51], [40.86, 27.71, 4.65]], lines: [[2, 1], [1, 0], [0, 3]] },
  taureau: { name: "Taureau", stars: [[68.98, 16.51, 0.85], [81.57, 28.61, 1.65], [84.41, 21.14, 3.0], [64.95, 15.63, 3.65], [65.73, 17.54, 3.76], [67.15, 19.18, 3.53], [67.17, 15.87, 3.4], [60.17, 12.49, 3.4], [51.2, 9.03, 3.6], [56.87, 24.11, 2.87]], lines: [[3, 4], [4, 5], [5, 1], [3, 6], [6, 0], [0, 2], [3, 7], [7, 8]] },
  gemeaux: { name: "Gémeaux", stars: [[113.65, 31.89, 1.58], [116.33, 28.03, 1.14], [99.43, 16.4, 1.93], [100.98, 25.13, 2.98], [95.74, 22.51, 2.87], [93.72, 22.51, 3.3], [110.03, 21.98, 3.53], [106.03, 20.57, 3.79], [107.78, 30.25, 4.4]], lines: [[0, 1], [0, 8], [8, 3], [3, 4], [4, 5], [1, 6], [6, 7], [7, 2]] },
  cancer: { name: "Cancer", stars: [[134.62, 11.86, 4.25], [124.13, 9.19, 3.52], [130.82, 21.47, 4.66], [131.17, 18.15, 3.94], [131.67, 28.76, 4.02]], lines: [[1, 3], [3, 0], [3, 2], [2, 4]] },
  lion: { name: "Lion", stars: [[152.09, 11.97, 1.35], [177.26, 14.57, 2.14], [154.99, 19.84, 2.28], [168.53, 20.52, 2.56], [168.56, 15.43, 3.33], [146.46, 23.77, 2.98], [148.19, 26.01, 3.88], [154.17, 23.42, 3.43], [151.83, 16.76, 3.48]], lines: [[0, 8], [8, 2], [2, 7], [7, 6], [6, 5], [2, 3], [3, 1], [1, 4], [4, 0]] },
  vierge: { name: "Vierge", stars: [[201.3, -11.16, 0.97], [190.42, -1.45, 2.74], [195.54, 10.96, 2.85], [193.9, 3.4, 3.38], [203.67, -0.6, 3.37], [177.67, 1.76, 3.6], [184.98, -0.67, 3.9], [197.49, -5.54, 4.38], [214.0, -6.0, 4.08], [220.77, -5.66, 3.88]], lines: [[5, 6], [6, 1], [1, 3], [3, 2], [1, 7], [7, 0], [3, 4], [4, 0], [0, 8], [8, 9]] },
  balance: { name: "Balance", stars: [[222.72, -16.04, 2.75], [229.25, -9.38, 2.61], [226.02, -25.28, 3.29], [233.88, -14.79, 3.91], [234.66, -28.14, 3.6], [234.94, -29.78, 3.66]], lines: [[2, 0], [0, 1], [1, 3], [3, 0], [3, 4], [4, 5]] },
  scorpion: { name: "Scorpion", stars: [[247.35, -26.43, 1.06], [241.36, -19.81, 2.62], [240.08, -22.62, 2.29], [239.71, -26.11, 2.89], [245.3, -25.59, 2.89], [248.97, -28.22, 2.82], [252.54, -34.29, 2.29], [252.97, -38.05, 3.0], [254.66, -42.36, 3.6], [258.04, -43.24, 3.33], [264.33, -43.0, 1.86], [266.9, -40.13, 3.0], [265.62, -39.03, 2.39], [263.4, -37.1, 1.62], [262.69, -37.3, 2.69]], lines: [[1, 2], [2, 3], [2, 4], [4, 0], [0, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 13], [13, 14]] },
  sagittaire: { name: "Sagittaire", stars: [[276.04, -34.38, 1.85], [283.82, -26.3, 2.05], [285.65, -29.88, 2.6], [275.25, -29.83, 2.7], [276.99, -25.42, 2.8], [271.45, -30.42, 2.99], [281.41, -26.99, 3.17], [286.74, -27.67, 3.3], [274.41, -36.76, 3.1]], lines: [[5, 3], [3, 4], [4, 6], [6, 1], [1, 7], [7, 2], [2, 6], [2, 0], [0, 3], [0, 5], [0, 8]] },
  capricorne: { name: "Capricorne", stars: [[326.76, -16.13, 2.85], [305.25, -14.78, 3.05], [304.51, -12.54, 3.57], [325.02, -16.66, 3.68], [321.67, -22.41, 3.74], [316.49, -17.23, 4.07], [312.96, -26.92, 4.1], [311.52, -25.27, 4.13], [320.56, -16.83, 4.28]], lines: [[2, 1], [1, 7], [7, 6], [6, 4], [4, 0], [0, 3], [3, 8], [8, 5], [5, 1]] },
  verseau: { name: "Verseau", stars: [[322.89, -5.57, 2.87], [331.45, -0.32, 2.94], [343.66, -15.82, 3.27], [337.21, -0.02, 3.65], [335.41, -1.39, 3.84], [338.84, -0.12, 4.0], [336.32, 1.38, 4.66], [343.15, -7.58, 3.74], [311.92, -9.5, 3.77], [334.21, -7.78, 4.16], [342.4, -13.6, 4.0]], lines: [[8, 0], [0, 1], [1, 4], [4, 3], [3, 5], [3, 6], [1, 9], [9, 7], [7, 10], [10, 2]] },
  poissons: { name: "Poissons", stars: [[22.87, 15.35, 3.62], [349.29, 3.28, 3.69], [30.51, 2.76, 3.82], [359.83, 6.86, 4.01], [354.99, 5.63, 4.13], [351.99, 6.38, 4.27], [355.51, 1.78, 4.5], [15.74, 7.89, 4.28], [12.17, 7.59, 4.43], [25.36, 5.49, 4.44], [26.35, 9.16, 4.26], [18.44, 24.58, 4.65], [19.87, 27.26, 4.76], [17.86, 30.09, 4.5]], lines: [[1, 5], [5, 4], [4, 6], [6, 1], [4, 3], [3, 8], [8, 7], [7, 9], [9, 2], [2, 10], [10, 0], [0, 11], [11, 12], [12, 13]] },
  grandeourse: { name: "Grande Ourse", stars: [[165.93, 61.75, 1.79], [165.46, 56.38, 2.37], [178.46, 53.69, 2.44], [183.86, 57.03, 3.31], [193.51, 55.96, 1.77], [200.98, 54.93, 2.27], [206.89, 49.31, 1.86]], lines: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]] },
  orion: { name: "Orion", stars: [[88.79, 7.41, 0.5], [78.63, -8.2, 0.13], [81.28, 6.35, 1.64], [83.0, -0.3, 2.23], [84.05, -1.2, 1.69], [85.19, -1.94, 1.77], [86.94, -9.67, 2.06], [83.78, 9.93, 3.39]], lines: [[0, 2], [0, 5], [2, 3], [3, 4], [4, 5], [5, 6], [3, 1], [0, 7], [2, 7]] },
  cassiopee: { name: "Cassiopée", stars: [[10.13, 56.54, 2.24], [2.29, 59.15, 2.28], [14.18, 60.72, 2.15], [21.45, 60.24, 2.66], [28.6, 63.67, 3.35]], lines: [[1, 0], [0, 2], [2, 3], [3, 4]] },
  croix: { name: "Croix du Sud", stars: [[186.65, -63.1, 0.77], [191.93, -59.69, 1.25], [187.79, -57.11, 1.64], [183.79, -58.75, 2.79], [185.34, -60.4, 3.59]], lines: [[0, 2], [1, 3]] },
};
export const ZODIAC = ["belier", "taureau", "gemeaux", "cancer", "lion", "vierge", "balance", "scorpion", "sagittaire", "capricorne", "verseau", "poissons"];
export const FAMOUS = ["grandeourse", "orion", "cassiopee", "croix"];
/** The one chosen when none is (or the chosen one is gone). */
export const DEFAULT_FIGURE = "belier";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** A figure of the sky in [0, 1]² (north up, east left, its shape kept), each star's brightness from its magnitude. */
function project(f: (typeof FIG)[string]): SkyFigure {
  const ref = f.stars[0][0];
  const ra = f.stars.map(([r]) => (r - ref > 180 ? r - 360 : r - ref < -180 ? r + 360 : r)); // (across 0h)
  const dec0 = f.stars.reduce((a, s) => a + s[1], 0) / f.stars.length, k = Math.cos((dec0 * Math.PI) / 180);
  const xy = f.stars.map((s, i) => [-ra[i] * k, -s[1]]);
  const xs = xy.map((p) => p[0]), ys = xy.map((p) => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, m = Math.max(w, h) || 1;
  return {
    name: f.name,
    lines: f.lines,
    stars: xy.map(([x, y], i) => ({ x: 0.5 + (x - x0 - w / 2) / m, y: 0.5 + (y - y0 - h / 2) / m, b: clamp(1.25 - f.stars[i][2] * 0.2, 0.35, 1.1) })),
  };
}
const SKY: Record<string, SkyFigure> = Object.fromEntries(Object.entries(FIG).map(([id, f]) => [id, project(f)]));
export const skyFigure = (id: string): SkyFigure | undefined => SKY[id];

/* ── The ones drawn on this phone (kept as they are drawn, apart from the settings) ── */

const myKey = (userId: number | undefined) => `memocat.constellations.${userId ?? "anon"}`;
const num = (v: unknown, a: number, b: number) => (typeof v === "number" && Number.isFinite(v) ? clamp(v, a, b) : null);

/** What was kept, checked (it comes from storage: anything wrong is left out). */
function parseMine(raw: string | null): MyFigure[] {
  let list: unknown;
  try {
    list = JSON.parse(raw ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  const out: MyFigure[] = [];
  for (const f of list.slice(0, 30)) {
    if (!f || typeof f !== "object" || typeof f.id !== "string" || !Array.isArray(f.stars) || !Array.isArray(f.lines)) continue;
    const stars: SkyStar[] = [];
    for (const s of f.stars.slice(0, MAX_STARS)) {
      const x = num(s?.x, 0, 1), y = num(s?.y, 0, 1), b = num(s?.b, 0.35, 1.1);
      if (x !== null && y !== null && b !== null) stars.push({ x, y, b });
    }
    const lines = f.lines
      .filter((l: unknown): l is [number, number] => Array.isArray(l) && l.length === 2 && l.every((v) => Number.isInteger(v) && v >= 0 && v < stars.length) && l[0] !== l[1])
      .slice(0, MAX_LINES);
    if (stars.length < 2) continue;
    out.push({ id: f.id.slice(0, 40), name: typeof f.name === "string" && f.name.trim() ? f.name.trim().slice(0, 24) : "Ma constellation", stars, lines });
  }
  return out;
}

const listeners = new Set<() => void>();

/** The figures drawn on this phone, and the ways to keep a new one or take one away. */
export function useMyFigures(userId: number | undefined) {
  const read = useCallback(() => {
    try {
      return parseMine(localStorage.getItem(myKey(userId)));
    } catch {
      return [];
    }
  }, [userId]);
  const [mine, setMine] = useState<MyFigure[]>(read);
  useEffect(() => {
    const l = () => setMine(read());
    listeners.add(l);
    l();
    return () => void listeners.delete(l);
  }, [read]);
  const write = useCallback(
    (next: MyFigure[]) => {
      try {
        localStorage.setItem(myKey(userId), JSON.stringify(next));
      } catch {
        throw new Error("Ce téléphone ne garde pas les réglages (navigation privée ?).");
      }
      listeners.forEach((l) => l());
    },
    [userId],
  );
  /** Keeps a new one; gives back its id. */
  const add = useCallback(
    (f: SkyFigure): string => {
      const id = "m" + Date.now().toString(36);
      write([...read(), { ...f, id }]);
      return id;
    },
    [read, write],
  );
  const remove = useCallback((id: string) => write(read().filter((f) => f.id !== id)), [read, write]);
  return { mine, add, remove };
}

/** The figure an id names (one of the sky's, or one drawn here), or the default one. */
export function figureOf(id: string, mine: MyFigure[]): SkyFigure {
  return SKY[id] ?? mine.find((f) => f.id === id) ?? SKY[DEFAULT_FIGURE];
}

/** How bright the constellation shows (Options › Scène vivante › Intensité). */
export const SKY_LEVELS = [
  { k: 0.4, label: "Douce" },
  { k: 1, label: "Normale" },
  { k: 2.1, label: "Vive" },
] as const;
