import { useEffect, useRef } from "react";
import { lessMotion, readScenePalette, watchMyColors } from "./palette";
import { onScene, type SceneEvent, type Side } from "./sceneBus";

/**
 * The effects on the bubbles (Options → Effets sur les bulles), each only at its moment and gone
 * after: light on glass rather than things flying about. Smooth whatever the page is doing: they
 * only move and fade (the phone's GPU plays them on its own), the one drawing (a reply's thread)
 * on a canvas just its size, shown only while it draws. A new bubble settles, a light crosses its
 * glass and its rim lights up from the sender's corner; read, a glint runs along my bubble to the
 * ticks, which light up; a reaction lands with one ripple; a reply, a fine thread draws from the
 * message it answers. At rest the bubbles are exactly as without. A burst of messages stays
 * gentle; nothing at all when the phone asks for less motion.
 */
export function BubbleFxLayer({ on }: { on: boolean }) {
  if (!on || lessMotion()) return null;
  return <FxCanvas />;
}

/** « … écrit » as little paw prints walking by, under the last message; its place opens and closes smoothly. */
export function TypingPaws({ name, on }: { name: string; on: boolean }) {
  return (
    <div className={"msg-fx-typing" + (on ? " msg-fx-typing--on" : "")} role="status" aria-label={on ? `${name} écrit` : undefined}>
      <div>
        <span className="msg-fx-pill" aria-hidden="true">
          <Paw />
          <Paw />
          <Paw />
        </span>
      </div>
    </div>
  );
}

function Paw() {
  return (
    <svg className="msg-fx-paw" viewBox="0 0 30 28" aria-hidden="true">
      <ellipse cx="15" cy="19" rx="8" ry="7" />
      <ellipse cx="5" cy="11" rx="3.3" ry="4" />
      <ellipse cx="11" cy="5" rx="3.3" ry="4" />
      <ellipse cx="19" cy="5" rx="3.3" ry="4" />
      <ellipse cx="25" cy="11" rx="3.3" ry="4" />
    </svg>
  );
}

type Draw = (g: CanvasRenderingContext2D, now: number) => boolean; // false: done

/** How strong the effects are: softer than full, never too much. */
const SOFT = 0.62;

const easeOut = (u: number) => 1 - Math.pow(1 - u, 3);

function FxCanvas() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current; // over the screen: the thread's canvas, the reaction's ring
    const canvas = root?.querySelector("canvas");
    const g = canvas?.getContext("2d");
    if (!root || !canvas || !g) return;
    let palette = readScenePalette(); // read once, then only when my colours change
    const stopColors = watchMyColors((p) => (palette = p));
    let items: Draw[] = [];
    let raf = 0;
    const timers = new Set<number>();

    // The canvas covers only what is drawn (x, y, w, h in CSS px), and is hidden at rest.
    let box = { x: 0, y: 0, w: 0, h: 0 };
    const place = (x: number, y: number, w: number, h: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2); // fine lines: the phone's own sharpness
      box = { x, y, w, h };
      Object.assign(canvas.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px`, display: "block" });
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      g.setTransform(dpr, 0, 0, dpr, -x * dpr, -y * dpr); // drawn in the page's coordinates
    };
    // Runs only while something is drawn: no loop at rest. Light adds up on the dark; on the light, ink.
    const loop = (now: number) => {
      g.clearRect(box.x, box.y, box.w, box.h);
      g.globalCompositeOperation = palette.light ? "source-over" : "lighter";
      items = items.filter((draw) => draw(g, now));
      g.globalCompositeOperation = "source-over";
      g.globalAlpha = 1;
      raf = items.length ? requestAnimationFrame(loop) : 0;
      if (!raf) canvas.style.display = "none";
    };
    const add = (draw: Draw) => {
      items.push(draw);
      if (!raf) raf = requestAnimationFrame(loop);
    };
    const after = (ms: number, fn: () => void) => {
      const t = window.setTimeout(() => {
        timers.delete(t);
        fn();
      }, ms);
      timers.add(t);
    };
    // Inside a bubble, under its text, over its glass: gone after.
    const onGlass = (bubble: HTMLElement, html: string, ms: number) => {
      const layer = document.createElement("span");
      layer.className = "msg-fx-glass";
      layer.setAttribute("aria-hidden", "true");
      layer.innerHTML = html;
      bubble.classList.add("msg-fx-lit");
      bubble.appendChild(layer);
      after(ms, () => {
        layer.remove();
        if (!bubble.querySelector(".msg-fx-glass")) bubble.classList.remove("msg-fx-lit");
      });
      return layer;
    };

    // ── A new bubble: it settles, a light crosses its glass, its rim glows from the sender's corner. ──
    const arrive = (bubble: HTMLElement, side: Side, k: number) => {
      if (k < 0.4) return; // a burst: the next ones arrive quietly
      const mine = side === "me";
      const layer = onGlass(bubble, `<span class="msg-fx-sheen"></span><span class="msg-fx-rim${mine ? " msg-fx-rim--me" : ""}"></span>`, 1400);
      const [sheen, rim] = Array.from(layer.children) as HTMLElement[];
      const from = mine ? 130 : -130; // the light comes from the sender's side
      sheen.animate(
        [{ transform: `translateX(${from}%) skewX(-12deg)`, opacity: 0 }, { opacity: SOFT * k, offset: 0.3 }, { transform: `translateX(${-from}%) skewX(-12deg)`, opacity: 0 }],
        { duration: 1150, easing: "cubic-bezier(.35,.1,.25,1)", fill: "both" },
      );
      rim.animate([{ opacity: 0 }, { opacity: 0.9 * SOFT * k, offset: 0.3 }, { opacity: 0 }], {
        duration: 1100,
        easing: "cubic-bezier(.3,.5,.2,1)",
        fill: "both",
      });
      if (k >= 1) {
        const origin = mine ? "100% 100%" : "0% 100%";
        bubble.animate(
          [{ transform: "translateY(4px) scale(.98)", transformOrigin: origin, opacity: 0.55 }, { transform: "none", transformOrigin: origin, opacity: 1 }],
          { duration: 380, easing: "cubic-bezier(.2,.85,.25,1)" },
        );
      }
    };

    // ── Read: a glint runs along the bottom of my bubble to the ticks, which light up. ──
    const seen = (bubble: HTMLElement, ticks: SVGElement | null) => {
      const layer = onGlass(bubble, `<span class="msg-fx-glint"><span></span></span>`, 900);
      layer.firstElementChild?.firstElementChild?.animate(
        [{ transform: "translateX(-100%)", opacity: 0 }, { opacity: SOFT, offset: 0.3 }, { transform: "translateX(260%)", opacity: 0 }],
        { duration: 760, easing: "cubic-bezier(.4,0,.2,1)", fill: "both" },
      );
      ticks?.animate([{ transform: "scale(1)" }, { transform: "scale(1.12)", offset: 0.35 }, { transform: "scale(1)" }], { duration: 600, delay: 480, easing: "ease-out" });
    };

    // ── A reaction: it lands, and one ripple spreads round it, as a drop on glass. ──
    const react = (pill: Element, pop = true) => {
      const r = pill.getBoundingClientRect();
      if (pop) pill.animate([{ transform: "scale(.75)", opacity: 0 }, { transform: "scale(1.03)", opacity: 1, offset: 0.6 }, { transform: "scale(1)", opacity: 1 }], {
        duration: 420,
        easing: "cubic-bezier(.2,.8,.3,1)",
      });
      const ring = document.createElement("span");
      ring.className = "msg-fx-ripple";
      Object.assign(ring.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
      root.appendChild(ring);
      const grow = 20, w = Math.max(1, r.width), h = Math.max(1, r.height); // px, all round
      ring
        .animate([{ transform: "scale(1)", opacity: 0.75 * SOFT }, { transform: `scale(${(w + grow) / w}, ${(h + grow) / h})`, opacity: 0 }], {
          duration: 700,
          delay: 120,
          easing: "cubic-bezier(.2,.7,.3,1)",
          fill: "both",
        })
        .finished.catch(() => {})
        .finally(() => ring.remove());
    };

    // ── A reply: a fine thread draws from the message it answers, its tip a little brighter, then fades. ──
    const thread = (from: DOMRect, to: DOMRect) => {
      const x1 = from.left + Math.min(from.width * 0.5, 120), y1 = from.bottom, x2 = to.left + to.width * 0.3, y2 = to.top + 2, t0 = performance.now();
      const pad = 4;
      place(Math.min(x1, x2) - pad, Math.min(y1, y2) - pad, Math.abs(x2 - x1) + 2 * pad, Math.abs(y2 - y1) + 2 * pad);
      items = []; // one thread at a time
      const pt = (u: number) => {
        const a = 1 - u, c1y = y1 + (y2 - y1) * 0.55, c2y = y2 - (y2 - y1) * 0.55;
        return [a * a * a * x1 + 3 * a * a * u * x1 + 3 * a * u * u * x2 + u * u * u * x2, a * a * a * y1 + 3 * a * a * u * c1y + 3 * a * u * u * c2y + u * u * u * y2];
      };
      const line = (u0: number, u1: number) => {
        g.beginPath();
        const n = Math.max(2, Math.ceil((u1 - u0) * 48));
        for (let i = 0; i <= n; i++) {
          const [x, y] = pt(u0 + ((u1 - u0) * i) / n);
          if (i) g.lineTo(x, y);
          else g.moveTo(x, y);
        }
        g.stroke();
      };
      add((_, now) => {
        const s = Math.max(0, now - t0) / 1000;
        if (s >= 2.3) return false;
        const grow = easeOut(Math.min(1, s / 0.7)), fade = s > 1.5 ? 1 - (s - 1.5) / 0.8 : 1;
        // Fading in at both ends, their colour at its start, mine at its end.
        const grad = g.createLinearGradient(x1, y1, x2, y2);
        grad.addColorStop(0, palette.css(palette.b, 0));
        grad.addColorStop(0.18, palette.css(palette.b, 1));
        grad.addColorStop(0.82, palette.css(palette.a, 1));
        grad.addColorStop(1, palette.css(palette.a, 0));
        g.strokeStyle = grad;
        g.lineCap = "round";
        g.lineWidth = 1;
        g.globalAlpha = 0.55 * SOFT * fade;
        line(0, grow);
        if (s < 0.9) {
          // Its tip while it draws: a short brighter stroke, fading as it arrives.
          g.strokeStyle = palette.css(palette.light ? palette.b : palette.hi, 1);
          g.lineWidth = 1.4;
          g.globalAlpha = 0.8 * SOFT * (1 - Math.max(0, (s - 0.5) / 0.4));
          line(Math.max(0, grow - 0.1), grow);
        }
        return true;
      });
    };

    // A burst of messages: the first lights up, the next one half, then quietly; full again after 2.5 s of calm.
    let recent: number[] = [];
    const strength = () => {
      const now = performance.now();
      recent = recent.filter((t) => now - t < 2500);
      recent.push(now);
      return recent.length <= 1 ? 1 : recent.length === 2 ? 0.5 : 0.2;
    };
    const later = (fn: () => void) => requestAnimationFrame(() => requestAnimationFrame(fn));
    const bubbleOf = (id: number) => document.getElementById(`msg-${id}`)?.querySelector<HTMLElement>(".msg-bubble") ?? null;
    const onScreen = (r: DOMRect) => r.bottom > 0 && r.top < innerHeight;

    const handle = (e: SceneEvent) => {
      switch (e.type) {
        case "msg": {
          const k = strength();
          later(() => {
            const b = bubbleOf(e.id);
            if (!b || !onScreen(b.getBoundingClientRect())) return;
            arrive(b, e.side, k);
            const quoted = e.replyToId ? bubbleOf(e.replyToId) : null;
            const quote = b.querySelector(".msg-quote") ?? b;
            if (quoted && k >= 0.5 && onScreen(quoted.getBoundingClientRect())) thread(quoted.getBoundingClientRect(), quote.getBoundingClientRect());
          });
          break;
        }
        case "react":
          // The reaction shows under the bubble once the screen has it.
          after(120, () => later(() => {
            const row = document.getElementById(`msg-${e.id}`);
            const pill = row?.querySelector('button[aria-label^="Réactions"]');
            if (pill && onScreen(pill.getBoundingClientRect())) react(pill);
          }));
          break;
        case "seen":
          later(() => {
            const b = bubbleOf(e.id);
            if (b && onScreen(b.getBoundingClientRect())) seen(b, b.querySelector<SVGElement>(".msg-read"));
          });
          break;
        case "fxdemo": {
          // Options: on the preview's two bubbles, the moments one after the other.
          const theirs = document.querySelector<HTMLElement>('[data-fx-preview="in"] .msg-bubble');
          const mine = document.querySelector<HTMLElement>('[data-fx-preview="out"] .msg-bubble');
          if (!theirs || !mine) break;
          recent = [];
          arrive(theirs, "her", 1);
          after(1300, () => arrive(mine, "me", 1));
          after(2600, () => react(theirs, false));
          after(3600, () => seen(mine, null));
          after(4600, () => thread(theirs.getBoundingClientRect(), mine.getBoundingClientRect()));
          break;
        }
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
  return (
    <div ref={ref} className="msg-fx-layer" aria-hidden="true">
      <canvas className="msg-fx-canvas" />
    </div>
  );
}
