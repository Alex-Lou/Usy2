import { useEffect, useRef } from "react";
import { lessMotion, readScenePalette, watchMyColors } from "./palette";
import { onScene, type SceneEvent, type Side } from "./sceneBus";
import type { Rgb } from "./sceneTypes";

/**
 * The effects on the bubbles (Options → Effets sur les bulles), each only at its moment and gone
 * after: a new bubble's ink spreads from its corner while two lights run round its edge and meet;
 * read, an orb leaves their picture and settles on my ticks; a reaction, a sheaf of light closes on
 * it; a reply, a thread of light joins it to the message it answers. At rest the bubbles are exactly
 * as without. A burst of messages stays gentle; nothing at all when the phone asks for less motion.
 */
export function BubbleFxLayer({ on }: { on: boolean }) {
  if (!on || lessMotion()) return null;
  return <FxCanvas />;
}

/** « … écrit » as two neon paws tapping, under the last message; its place opens and closes smoothly. */
export function TypingPaws({ name, on }: { name: string; on: boolean }) {
  return (
    <div className={"msg-fx-typing" + (on ? " msg-fx-typing--on" : "")} role="status" aria-label={on ? `${name} écrit` : undefined}>
      <div>
        <span className="msg-fx-pill" aria-hidden="true">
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

function FxCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    let palette = readScenePalette(); // read once, then only when my colours change
    const stopColors = watchMyColors((p) => {
      palette = p;
      sprites.clear();
    });
    let items: Draw[] = [];
    let raf = 0;
    const timers = new Set<number>();
    const sprites = new Map<string, HTMLCanvasElement>();

    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(innerWidth * dpr);
      canvas.height = Math.round(innerHeight * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    // Runs only while something is drawn: no loop at rest.
    const loop = (now: number) => {
      g.clearRect(0, 0, innerWidth, innerHeight);
      g.globalCompositeOperation = "lighter";
      items = items.filter((draw) => draw(g, now));
      g.globalCompositeOperation = "source-over";
      g.globalAlpha = 1;
      raf = items.length ? requestAnimationFrame(loop) : 0;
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
    // A soft dot of light of one colour, drawn from a small picture made once.
    const sprite = (c: Rgb) => {
      const key = c.join(",");
      let s = sprites.get(key);
      if (!s) {
        s = document.createElement("canvas");
        s.width = s.height = 64;
        const sg = s.getContext("2d");
        if (sg) {
          const gr = sg.createRadialGradient(32, 32, 0, 32, 32, 32);
          gr.addColorStop(0, palette.css([255, 255, 255], 1));
          gr.addColorStop(0.12, palette.css(c, 1));
          gr.addColorStop(0.36, palette.css(c, 0.32));
          gr.addColorStop(1, palette.css(c, 0));
          sg.fillStyle = gr;
          sg.fillRect(0, 0, 64, 64);
        }
        sprites.set(key, s);
      }
      return s;
    };
    const glow = (x: number, y: number, r: number, c: Rgb, a: number) => {
      if (a <= 0.003) return;
      g.globalAlpha = Math.min(1, a);
      g.drawImage(sprite(c), x - r, y - r, 2 * r, 2 * r);
    };
    const color = (side: Side) => (side === "me" ? palette.a : palette.b);

    // ── A new bubble: its ink spreads from its corner, two lights run round its edge and meet. ──
    const arrive = (bubble: HTMLElement, side: Side, k: number) => {
      if (k < 0.4) return; // a burst: the next ones arrive quietly
      if (k >= 1) {
        const ink = side === "me" ? "msg-fx-ink-r" : "msg-fx-ink-l";
        bubble.classList.add(ink);
        after(900, () => bubble.classList.remove(ink));
      }
      const w = bubble.offsetWidth, h = bubble.offsetHeight;
      if (w < 8 || h < 8) return;
      const cs = getComputedStyle(bubble);
      const radii = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].map((v) => parseFloat(v) || 0);
      const d = edgePath(w, h, radii, side === "me");
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", `msg-fx-edge msg-fx-edge--${side}${k < 1 ? " msg-fx-edge--soft" : ""}`);
      svg.setAttribute("width", String(w));
      svg.setAttribute("height", String(h));
      svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
      svg.setAttribute("aria-hidden", "true");
      svg.innerHTML = `<path class="eb" pathLength="100" d="${d}"/>` +
        `<path class="er erg er1" pathLength="100" d="${d}"/><path class="er erg er2" pathLength="100" d="${d}"/>` +
        `<path class="er er1" pathLength="100" d="${d}"/><path class="er er2" pathLength="100" d="${d}"/>`;
      bubble.appendChild(svg);
      after(1800, () => svg.remove());
    };

    // ── Read: an orb of their colour leaves their picture, arcs down and settles on my ticks. ──
    const seen = (to: DOMRect, from: { x: number; y: number }) => {
      const tx = to.left + to.width / 2, ty = to.top + to.height / 2, t0 = performance.now(), ms = 950;
      const cx = Math.max(from.x, tx) + 70, cy = from.y + (ty - from.y) * 0.28;
      const at = (u: number) => { const a = 1 - u; return [a * a * from.x + 2 * a * u * cx + u * u * tx, a * a * from.y + 2 * a * u * cy + u * u * ty]; };
      const sparks: { x: number; y: number; vx: number; vy: number; b: number }[] = [];
      add((_, now) => {
        const k = (now - t0) / ms, c = palette.b;
        if (k < 1) {
          const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
          for (let i = 22; i >= 0; i--) { const [x, y] = at(Math.max(0, e - i * 0.011)); glow(x, y, i ? 5 - i * 0.16 : 12, i % 3 ? c : palette.a, (1 - i / 23) * 0.8); }
          const [x, y] = at(e);
          glow(x, y, 4.5, [255, 255, 255], 0.9);
          if (sparks.length < 60) sparks.push({ x, y, vx: (Math.random() - 0.5) * 34, vy: (Math.random() - 0.5) * 34 + 12, b: now });
        }
        for (const s of sparks) { const a = (now - s.b) / 750; if (a < 1) glow(s.x + s.vx * a, s.y + s.vy * a + 14 * a * a, 2.2, c, (1 - a) * 0.7); }
        if (k > 1) {
          const q = (k - 1) / 0.6;
          if (q < 1) {
            g.globalAlpha = (1 - q) * 0.8;
            g.strokeStyle = palette.css(c, 1);
            g.lineWidth = 1.3;
            g.beginPath();
            g.arc(tx, ty, 8 + q * 26, 0, Math.PI * 2);
            g.stroke();
            glow(tx, ty, 14 * (1 - q), c, 1 - q);
          }
        }
        return k < 2.2;
      });
    };

    // ── A reaction: a ring of light opens on the bubble, then winds down onto the reaction. ──
    const react = (from: DOMRect, to: DOMRect, side: Side) => {
      const x = from.left + from.width * 0.55, y = from.top + from.height / 2;
      const tx = to.left + to.width / 2, ty = to.top + to.height / 2, t0 = performance.now();
      const parts = Array.from({ length: 40 }, (_, i) => ({ a: (i / 40) * Math.PI * 2 + Math.random() * 0.2, r: 24 + Math.random() * 24, d: Math.random() * 0.14, c: i % 2 ? palette.a : palette.b }));
      add((_, now) => {
        const k = (now - t0) / 1000;
        if (k < 0.5) {
          const q = k / 0.5;
          g.globalAlpha = (1 - q) * 0.8;
          g.strokeStyle = palette.css(color(side), 1);
          g.lineWidth = 1.3;
          g.beginPath();
          g.arc(x, y, 8 + q * 44, 0, Math.PI * 2);
          g.stroke();
        }
        for (const p of parts) {
          let px: number, py: number, a = 1, s = 2.4;
          if (k < 0.4) { const e = 1 - Math.pow(1 - k / 0.4, 3), an = p.a + e * 0.7; px = x + Math.cos(an) * p.r * e; py = y + Math.sin(an) * p.r * e; }
          else {
            const u = Math.max(0, Math.min(1, (k - 0.4 - p.d) / 0.55)), e = u * u * (3 - 2 * u), an = p.a + 0.7 + e * 3.2, rr = p.r * (1 - e) * (1 - e);
            px = x + (tx - x) * e + Math.cos(an) * rr; py = y + (ty - y) * e + Math.sin(an) * rr; s = 2.4 - e * 0.9;
            a = u >= 1 ? Math.max(0, 1 - (k - 0.95 - p.d) / 0.2) : 1;
          }
          glow(px, py, s, p.c, a * 0.85);
        }
        return k < 1.3;
      });
    };

    // ── A reply: a thread of light from the message it answers to the reply, a light along it. ──
    const thread = (from: DOMRect, to: DOMRect) => {
      const x1 = from.left + Math.min(from.width * 0.5, 120), y1 = from.bottom, x2 = to.left + to.width * 0.3, y2 = to.top + 2, t0 = performance.now();
      const pt = (u: number) => {
        const a = 1 - u, c1y = y1 + (y2 - y1) * 0.55, c2y = y2 - (y2 - y1) * 0.55;
        return [a * a * a * x1 + 3 * a * a * u * x1 + 3 * a * u * u * x2 + u * u * u * x2, a * a * a * y1 + 3 * a * a * u * c1y + 3 * a * u * u * c2y + u * u * u * y2];
      };
      add((_, now) => {
        const k = (now - t0) / 1000;
        const grow = Math.min(1, k / 0.8), fade = k > 3.2 ? Math.max(0, 1 - (k - 3.2) / 0.8) : 1;
        const grad = g.createLinearGradient(x1, y1, x2, y2);
        grad.addColorStop(0, palette.css(palette.b, 1));
        grad.addColorStop(1, palette.css(palette.a, 1));
        g.strokeStyle = grad;
        g.lineCap = "round";
        for (const [width, alpha] of [[5, 0.12], [1.4, 0.75]] as const) {
          g.globalAlpha = alpha * fade;
          g.lineWidth = width;
          g.beginPath();
          for (let i = 0; i <= 40 * grow; i++) { const [x, y] = pt(i / 40); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
          g.stroke();
        }
        const run = (k - 0.5) / 1.1;
        if (run > 0 && run < 2) { const [x, y] = pt(run % 1); glow(x, y, 5, [255, 255, 255], 0.9 * fade); }
        return k < 4;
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
    const theirPicture = () => {
      const r = document.querySelector(".msg-bar--top button")?.getBoundingClientRect();
      return r ? { x: r.left + 20, y: r.top + r.height / 2 } : { x: 36, y: 40 };
    };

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
            const b = bubbleOf(e.id);
            if (!row || !b || !onScreen(b.getBoundingClientRect())) return;
            const pill = row.querySelector('button[aria-label^="Réactions"]') ?? b;
            react(b.getBoundingClientRect(), pill.getBoundingClientRect(), e.side);
          }));
          break;
        case "seen":
          later(() => {
            const row = document.getElementById(`msg-${e.id}`);
            const target = row?.querySelector(".msg-read") ?? bubbleOf(e.id);
            if (target && onScreen(target.getBoundingClientRect())) seen(target.getBoundingClientRect(), theirPicture());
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
          after(2600, () => react(theirs.getBoundingClientRect(), theirs.getBoundingClientRect(), "me"));
          after(3900, () => seen(mine.getBoundingClientRect(), theirPicture()));
          after(5200, () => thread(theirs.getBoundingClientRect(), mine.getBoundingClientRect()));
          break;
        }
      }
    };
    const off = onScene(handle);
    window.addEventListener("resize", fit);
    return () => {
      off();
      stopColors();
      window.removeEventListener("resize", fit);
      timers.forEach((t) => window.clearTimeout(t));
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return <canvas ref={ref} className="msg-fx-canvas" aria-hidden="true" />;
}

/** A bubble's edge as one path that starts at its corner on the sender's side (clockwise for theirs). */
function edgePath(w: number, h: number, radii: number[], mine: boolean) {
  const i = 0.6, x0 = i, y0 = i, x1 = w - i, y1 = h - i;
  const [tl, tr, br, bl] = radii.map((r) => Math.max(0, Math.min(r, h / 2 - 1, w / 2 - 1)));
  if (!mine) return `M${x0 + bl} ${y1}A${bl} ${bl} 0 0 1 ${x0} ${y1 - bl}V${y0 + tl}A${tl} ${tl} 0 0 1 ${x0 + tl} ${y0}H${x1 - tr}A${tr} ${tr} 0 0 1 ${x1} ${y0 + tr}V${y1 - br}A${br} ${br} 0 0 1 ${x1 - br} ${y1}Z`;
  return `M${x1 - br} ${y1}A${br} ${br} 0 0 0 ${x1} ${y1 - br}V${y0 + tr}A${tr} ${tr} 0 0 0 ${x1 - tr} ${y0}H${x0 + tl}A${tl} ${tl} 0 0 0 ${x0} ${y0 + tl}V${y1 - bl}A${bl} ${bl} 0 0 0 ${x0 + bl} ${y1}Z`;
}
