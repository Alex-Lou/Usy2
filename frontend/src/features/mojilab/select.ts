import { unpack, type Item } from "./render/recipe";

/**
 * (⚗) Choosing drawn pieces with the finger (the workshop's « choisir » tool): a touch takes the piece
 * on top there, a loop takes the pieces it goes round. The eraser's strokes are never taken. Points
 * in 0..1, as on the board.
 */

type Pt = [number, number];

/** How far from a stroke a touch still takes it (a finger is wide), in 0..1 of the side. */
const REACH = 0.03;

function inside(poly: Pt[], [x, y]: Pt): boolean {
  let on = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) on = !on;
  }
  return on;
}

function toSegment([x, y]: Pt, [ax, ay]: Pt, [bx, by]: Pt): number {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const k = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
  return Math.hypot(x - ax - k * dx, y - ay - k * dy);
}

function toLine(pts: Pt[], p: Pt, closed: boolean): number {
  if (pts.length === 1) return Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]);
  let d = Infinity;
  for (let i = 1; i < pts.length; i++) d = Math.min(d, toSegment(p, pts[i - 1], pts[i]));
  if (closed) d = Math.min(d, toSegment(p, pts[pts.length - 1], pts[0]));
  return d;
}

/** The piece on top at p (the last drawn there), or -1. */
export function hitItem(items: Item[], p: Pt): number {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (it.l === "erase") continue;
    const pts = unpack(it.p);
    if (!pts.length) continue;
    const shape = it.k === "fill" && pts.length >= 3;
    if (shape && inside(pts, p)) return i;
    if (toLine(pts, p, shape) <= it.w / 4096 / 2 + REACH) return i;
  }
  return -1;
}

/** The pieces a loop goes round: at least half of their points inside it. */
export function lassoItems(items: Item[], loop: Pt[]): number[] {
  if (loop.length < 3) return [];
  const out: number[] = [];
  items.forEach((it, i) => {
    if (it.l === "erase") return;
    const pts = unpack(it.p);
    if (pts.length && pts.filter((q) => inside(loop, q)).length * 2 >= pts.length) out.push(i);
  });
  return out;
}

/** Whether a gesture is a touch rather than a loop: it hardly went anywhere. */
export function isTouch(path: Pt[]): boolean {
  let len = 0;
  for (let i = 1; i < path.length; i++) len += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  return len < 0.06;
}
