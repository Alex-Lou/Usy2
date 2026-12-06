import { useSyncExternalStore } from "react";
import { parseCybwuji, type Who } from "./codes";
import { loadCybwuji } from "./Cybwuji";

/*
 * (✦) A Cybwuji I react with goes to the message its own way (the validated mock-up's, PR 386):
 * Miko leaps, Bulle hops, Mochi rolls, Pip shoots like a star, Luna floats, Nuage drifts sowing
 * drops. It leaves from the tile I touched, lands with a « boum », and its mark shows under the
 * message (Mark.tsx). Only on my screen; nothing at all when the phone asks for less motion.
 */

/* ── Those on their way: their mark waits, hidden, until they land ── */
const flying = new Set<string>();
let version = 0;
const listeners = new Set<() => void>();
const changed = () => {
  version++;
  listeners.forEach((l) => l());
};
const keyOf = (messageId: number, code: string) => `${messageId}|${code}`;

/** Whether this Cybwuji is still on its way to this message (its mark waits). */
export const isFlying = (messageId: number, code: string) => flying.has(keyOf(messageId, code));

/** Re-renders when one leaves or lands. */
export function useFlying(): number {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => version,
  );
}

/* ── Each one's way, from a to b (screen px): its points [x, y, scale, rotation], how long, what it leaves behind ── */
type Way = { pts: [number, number, number, number][]; dur: number; ease: string; trail?: string };
const WAYS: Record<Who, (a: [number, number], b: [number, number]) => Way> = {
  miko: (a, b) => {
    const k: Way["pts"] = [];
    for (let i = 0; i <= 3; i++) {
      const t = i / 3, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
      k.push([x, y, 1, 0]);
      if (i < 3) k.push([x + (b[0] - a[0]) / 6, Math.min(y, a[1] + (b[1] - a[1]) * (t + 1 / 6)) - 60, 1, -8]);
    }
    return { pts: k, dur: 1300, ease: "ease-in-out" };
  },
  bulle: (a, b) => ({ pts: Array.from({ length: 6 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / 5, a[1] + ((b[1] - a[1]) * i) / 5 - (i % 2 ? 22 : 0), 1, 0]), dur: 1100, ease: "linear" }),
  mochi: (a, b) => {
    const turn = b[0] > a[0] ? 1 : -1;
    return { pts: [[a[0], a[1], 1, 0], [a[0], b[1], 1, 0], [(a[0] + b[0]) / 2, b[1], 1, turn * 360], [b[0], b[1], 1, turn * 720]], dur: 1400, ease: "ease-in-out" };
  },
  pip: (a, b) => ({ pts: [[a[0], a[1], 0.8, 0], [(a[0] + b[0]) / 2 + 40, Math.min(a[1], b[1]) - 120, 0.9, 200], [b[0], b[1], 1, 360]], dur: 900, ease: "cubic-bezier(.4,0,.2,1)", trail: "✦" }),
  luna: (a, b) => ({
    pts: Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      return [a[0] + (b[0] - a[0]) * t + Math.sin(t * Math.PI * 2) * 40, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * 50, 1, Math.sin(t * 6) * 10];
    }),
    dur: 1800,
    ease: "linear",
    trail: "·",
  }),
  nuage: (a, b) => ({ pts: Array.from({ length: 7 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / 6, a[1] + ((b[1] - a[1]) * i) / 6 + Math.sin((i / 6) * 9) * 8, 1, 0]), dur: 2000, ease: "linear", trail: "drop" }),
};

const SIZE = 64; // the traveller, px
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const done = (a: Animation) => a.finished.then(() => {}, () => {});

/** A spark, a drop or a ring at (x, y), along [dx, dy, scale, opacity] from there, then gone. */
function bit(layer: HTMLElement, cls: string, text: string, x: number, y: number, to: [number, number, number, number][], dur: number) {
  const e = document.createElement("span");
  e.className = `cyb-bit ${cls}`;
  e.textContent = text;
  layer.appendChild(e);
  const kf = [[0, 0, 0.6, 1] as [number, number, number, number], ...to].map(([dx, dy, s, o]) => ({ transform: `translate(${x + dx}px, ${y + dy}px) translate(-50%, -50%) scale(${s})`, opacity: o }));
  void done(e.animate(kf, { duration: dur, easing: "cubic-bezier(.2,.7,.3,1)", fill: "both" })).then(() => e.remove());
}

/**
 * Sends a Cybwuji (its code) from where I touched it ({@code from}) to the message, its way, then
 * lets its mark show. Never twice at once for the same mark; nothing when less motion is asked.
 */
export async function fly(code: string, messageId: number, from: DOMRect, theme: boolean): Promise<void> {
  const c = parseCybwuji(code);
  const key = keyOf(messageId, code);
  if (!c || flying.has(key) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  flying.add(key);
  changed();
  const layer = document.createElement("div");
  layer.className = `cyb-trip${theme ? " cyb-host--theme" : ""}`;
  try {
    const d = await loadCybwuji();
    const host = document.createElement("span");
    host.className = `cyb-host cyb-trip-who${theme ? " cyb-host--theme" : ""}`;
    host.style.setProperty("--s", `${SIZE}px`);
    layer.appendChild(host);
    document.body.appendChild(layer);
    d.mount(host, c.who, c.gesture);
    layer.style.setProperty("--h", host.style.getPropertyValue("--h"));
    const a: [number, number] = [from.left + from.width / 2, from.top + from.height / 2];
    const at = ([x, y]: [number, number], s = 1, r = 0) => `translate(${x - SIZE / 2}px, ${y - SIZE / 2}px) rotate(${r}deg) scale(${s})`;
    host.style.transform = at(a);

    // 1. a little of its gesture where it leaves from
    void d.play(host, c.gesture);
    await wait(400);

    // 2. its way to the message (its mark's place; the message's corner if not there yet)
    const target = document.querySelector(`[data-cyb-mark="${key}"]`) ?? document.getElementById(`msg-${messageId}`)?.querySelector(".msg-bubble");
    if (!target) return;
    const t = target.getBoundingClientRect();
    const b: [number, number] = target.hasAttribute("data-cyb-mark") ? [t.left + t.width / 2, t.top + t.height / 2] : [t.left + 18, t.bottom];
    const way = WAYS[c.who](a, b);
    const go = host.animate(way.pts.map(([x, y, s, r]) => ({ transform: at([x, y], s, r) })), { duration: way.dur, easing: way.ease, fill: "forwards" });
    if (way.trail) {
      for (let i = 1; i < 8; i++) {
        setTimeout(() => {
          if (!host.isConnected) return;
          const m = host.getBoundingClientRect();
          const drop = way.trail === "drop";
          bit(layer, drop ? "drop" : "glow", drop ? "" : way.trail!, m.left + SIZE / 2, m.top + SIZE / 2 + 8, [[Math.random() * 12 - 6, drop ? 30 : -10, 0.3, 0]], 700);
        }, (way.dur * i) / 8);
      }
    }
    await done(go);

    // 3. « boum » where it lands, and it goes into its mark
    bit(layer, "glow cyb-trip-ring", "", b[0], b[1], [[0, 0, 1.3, 0]], 600);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      bit(layer, "glow", "✦", b[0], b[1], [[Math.cos(ang) * 34, Math.sin(ang) * 30, 0.4, 0]], 650);
    }
    await done(host.animate([{ transform: at(b), opacity: 1 }, { transform: at(b, 0.25), opacity: 0 }], { duration: 350, easing: "ease-in", fill: "forwards" }));
  } catch {
    /* not fetched (offline): the mark simply shows */
  } finally {
    flying.delete(key);
    changed();
    setTimeout(() => layer.remove(), 900);
  }
}
