import { useEffect, useRef } from "react";
import { lessMotion, readScenePalette, watchMyColors } from "./palette";
import { onScene, type SceneEvent, type Side } from "./sceneBus";
import type { Rgb } from "./sceneTypes";

/**
 * Sparks of colour round a new bubble (Options → Scène vivante → « Particules autour des bulles »,
 * kept for each scene): a little spray of dots in the colour of who wrote, from the bubble's edge,
 * gone in about a second. Only at that moment: no loop at rest, the canvas just the bubble's size and
 * hidden after, at most 30 images a second, only for a bubble on screen. A burst of messages stays
 * gentle; nothing at all when the phone asks for less motion.
 */
export function BubbleSparksLayer({ on }: { on: boolean }) {
  if (!on || lessMotion()) return null;
  return <SparksCanvas />;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  c: Rgb;
}

const PAD = 34; // px round the bubble: room for the sparks to fly
const FRAME = 1000 / 30; // at most 30 images a second
const DRAG = 2.4; // they slow down as they go

function SparksCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    let palette = readScenePalette(); // read once, then only when my colours change
    const stopColors = watchMyColors((p) => (palette = p));
    let sparks: Spark[] = [];
    let t0 = 0;
    let raf = 0;
    let last = 0;
    const timers = new Set<number>();

    const draw = (now: number) => {
      const s = (now - t0) / 1000;
      const d = (1 - Math.exp(-DRAG * s)) / DRAG; // how far they have gone, slowing down
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.globalCompositeOperation = palette.light ? "source-over" : "lighter"; // light on the dark; on the light, ink
      let alive = false;
      for (const p of sparks) {
        const u = s / p.life;
        if (u >= 1) continue;
        alive = true;
        g.globalAlpha = 0.95 * (1 - u * u);
        g.fillStyle = palette.css(p.c, 1);
        g.beginPath();
        g.arc(p.x + p.vx * d, p.y + p.vy * d, p.r * (1 - 0.4 * u), 0, Math.PI * 2);
        g.fill();
      }
      g.globalCompositeOperation = "source-over";
      g.globalAlpha = 1;
      return alive;
    };
    const loop = (now: number) => {
      raf = 0;
      if (now - last < FRAME) {
        raf = requestAnimationFrame(loop);
        return;
      }
      last = now;
      if (draw(now)) raf = requestAnimationFrame(loop);
      else {
        sparks = [];
        canvas.style.display = "none";
      }
    };

    // One spray at a time: a new one takes the place of the last.
    const spray = (bubble: HTMLElement, side: Side, k: number) => {
      const r = bubble.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= innerHeight) return; // only on screen
      const w = r.width + 2 * PAD, h = r.height + 2 * PAD;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      Object.assign(canvas.style, { left: `${r.left - PAD}px`, top: `${r.top - PAD}px`, width: `${w}px`, height: `${h}px`, display: "block" });
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const own = side === "me" ? palette.a : palette.b;
      const glint = palette.light ? (side === "me" ? palette.b : palette.a) : palette.hi;
      const cx = w / 2, cy = h / 2, n = Math.round(16 * k);
      sparks = [];
      for (let i = 0; i < n; i++) {
        // From a point on the bubble's edge, outwards.
        const along = Math.random() * 2 * (r.width + r.height);
        const x = PAD + (along < r.width ? along : along < r.width + r.height ? r.width : along < 2 * r.width + r.height ? 2 * r.width + r.height - along : 0);
        const y = PAD + (along < r.width ? 0 : along < r.width + r.height ? along - r.width : along < 2 * r.width + r.height ? r.height : 2 * (r.width + r.height) - along);
        const dx = x - cx, dy = y - cy, len = Math.hypot(dx, dy) || 1, speed = 26 + Math.random() * 30;
        sparks.push({ x, y, vx: (dx / len) * speed, vy: (dy / len) * speed - 8, r: 1.3 + Math.random() * 1.5, life: 0.75 + Math.random() * 0.45, c: Math.random() < 0.25 ? glint : own });
      }
      t0 = performance.now();
      last = 0;
      if (!raf) raf = requestAnimationFrame(loop);
    };

    // A burst of messages: the first sprays, the next one half, then nothing; full again after 2.5 s of calm.
    let recent: number[] = [];
    const strength = () => {
      const now = performance.now();
      recent = recent.filter((t) => now - t < 2500);
      recent.push(now);
      return recent.length <= 1 ? 1 : recent.length === 2 ? 0.5 : 0;
    };
    const later = (fn: () => void) => requestAnimationFrame(() => requestAnimationFrame(fn));
    const bubbleOf = (id: number) => document.getElementById(`msg-${id}`)?.querySelector<HTMLElement>(".msg-bubble") ?? null;

    const handle = (e: SceneEvent) => {
      if (e.type === "msg") {
        const k = strength();
        if (!k) return;
        later(() => {
          const b = bubbleOf(e.id);
          if (b) spray(b, e.side, k);
        });
      } else if (e.type === "sparksdemo") {
        // Options: on the preview's two bubbles, one after the other.
        const theirs = document.querySelector<HTMLElement>('[data-fx-preview="in"] .msg-bubble');
        const mine = document.querySelector<HTMLElement>('[data-fx-preview="out"] .msg-bubble');
        if (!theirs || !mine) return;
        recent = [];
        spray(theirs, "her", 1);
        const t = window.setTimeout(() => {
          timers.delete(t);
          spray(mine, "me", 1);
        }, 1300);
        timers.add(t);
      }
    };
    const off = onScene(handle);
    return () => {
      off();
      stopColors();
      timers.forEach((t) => window.clearTimeout(t));
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return <canvas ref={ref} className="msg-sparks" aria-hidden="true" />;
}
