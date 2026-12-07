import { clamp, rnd, type Perch, type World } from "./kit";

/*
 * (✦) Finding its way among the messages, for all of them: where it would be hidden (behind a
 * bubble), a free spot where it is seen, the gaps beside the bubbles (a path that zigzags down or up
 * the conversation), and a chain of bubbles to jump from one to the next. Pure: only the world's
 * perches (its layer's px), nothing kept.
 */

/** Whether (x, y) is behind a message (pad: how much room around it). */
export function covered(g: World, x: number, y: number, pad = 0): boolean {
  return g.PR.some((p) => x > p.left - pad && x < p.right + pad && y > p.y - pad && y < p.bottom + pad);
}

/** A spot between yMin and yMax where it is seen (no message over it), or the nearest one tried. */
export function freeSpot(g: World, yMin: number, yMax: number, pad = 22): [number, number] {
  let best: [number, number] = [rnd(40, g.W - 40), rnd(yMin, yMax)];
  for (let i = 0; i < 24; i++) {
    const p: [number, number] = [rnd(36, g.W - 36), rnd(yMin, yMax)];
    if (!covered(g, p[0], p[1], pad)) return p;
    best = p;
  }
  return best;
}

/** The free side of a bubble, at its middle (theirs on the left: room on the right; mine: on the left). */
export function besides(g: World, p: Perch, room = 26): [number, number] {
  const leftRoom = p.left, rightRoom = g.W - p.right;
  const x = rightRoom >= leftRoom ? p.right + Math.min(room, rightRoom / 2) : p.left - Math.min(room, leftRoom / 2);
  return [clamp(x, 18, g.W - 18), (p.y + p.bottom) / 2];
}

/** A path through the gaps from height y0 to y1: beside each message on the way, one side then the other. */
export function gapPath(g: World, y0: number, y1: number): [number, number][] {
  const lo = Math.min(y0, y1), hi = Math.max(y0, y1);
  const on = g.PR.filter((p) => (p.y + p.bottom) / 2 > lo && (p.y + p.bottom) / 2 < hi).sort((a, b) => (y1 > y0 ? a.y - b.y : b.y - a.y));
  return on.map((p) => besides(g, p));
}

/** The next bubble to jump to from `from` (or from the ground at x): near enough, above or below, on the other side if it can. */
export function nextPerch(g: World, from: Perch | null, x: number, y: number, not: Set<Element>): Perch | null {
  const fromMid = from ? (from.left + from.right) / 2 : x;
  const options = g.PR.filter((p) => !not.has(p.el) && p.el !== from?.el && p.x1 - p.x0 > 40 && Math.abs(p.y - y) > 24 && Math.abs(p.y - y) < 190 && p.y > 30);
  if (!options.length) return null;
  const score = (p: Perch) => Math.abs(p.y - y) * 0.6 + Math.abs((p.left + p.right) / 2 - fromMid) * 0.15 - (Math.sign((p.left + p.right) / 2 - g.W / 2) !== Math.sign(fromMid - g.W / 2) ? 40 : 0) + rnd(0, 30);
  return options.sort((a, b) => score(a) - score(b))[0];
}

/** Its rough box (around its feet at (x, y), `h` tall): is any of it behind a message? */
export function behind(g: World, x: number, y: number, w: number, h: number): boolean {
  return g.PR.some((p) => x + w / 2 > p.left && x - w / 2 < p.right && y > p.y && y - h < p.bottom);
}

/** Where to stand between x0 and x1 on a floor at y, with `h` of room above it free of messages (seen), or anywhere there. */
export function freeOn(g: World, x0: number, x1: number, y: number, h = 34): number {
  const lo = Math.max(x0, 22), hi = Math.min(x1, g.W - 22);
  if (hi <= lo) return clamp((x0 + x1) / 2, 22, g.W - 22);
  const ok = (x: number) => !g.PR.some((p) => x + 14 > p.left && x - 14 < p.right && y - 2 > p.y && y - h < p.bottom);
  for (let i = 0; i < 16; i++) {
    const x = rnd(lo, hi);
    if (ok(x)) return x;
  }
  return rnd(lo, hi);
}
