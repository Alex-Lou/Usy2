import { useEffect, useRef } from "react";
import { onMemoryTrim } from "../../lib/memory";
import { LOOP, StickerEngine } from "./render/engine";
import type { StickerRecipe } from "./render/recipe";

const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/**
 * A sticker drawn by the engine, alive its way while it is on the screen: 30 frames a second at
 * most, nothing while hidden or off the screen, a still frame when the phone asks for less motion
 * or {@code still}. Drawn again whenever its recipe changes. {@code plays}: that many turns of its
 * animation (counted while seen), then at rest; each new {@code replay} plays them again (a touch).
 * Without: alive as long as it is seen (the workshop).
 */
export function StickerView({ recipe, size, still = false, plays, replay = 0, className = "", canvasRef }: {
  recipe: StickerRecipe;
  /** Its side, in CSS pixels. */
  size: number;
  still?: boolean;
  plays?: number;
  replay?: number;
  className?: string;
  canvasRef?: (c: HTMLCanvasElement | null) => void;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const live = useRef(recipe);
  live.current = recipe;

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const px = Math.min(512, Math.round(size * Math.min(2, window.devicePixelRatio || 1)));
    c.width = c.height = px;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const engine = StickerEngine.shared();
    const moving = !still && !reduced() && recipe.anim !== "none";
    engine.render(ctx, px, live.current, 0, false);
    if (!moving) return;
    let seen = true, raf = 0, last = 0, played = 0, rested = false;
    const end = plays ? plays * LOOP[recipe.anim] : Infinity; // seconds of animation, then at rest
    const frame = (now: number) => {
      raf = 0;
      if (!seen || document.hidden) {
        last = 0; // time away is not counted; the loop stops (started again by wake)
        return;
      }
      raf = requestAnimationFrame(frame);
      if (now - last < 33) return;
      played += last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      if (played >= end) {
        cancelAnimationFrame(raf);
        raf = 0;
        rested = true;
        engine.render(ctx, px, live.current, 0, false); // at rest, as drawn
        return;
      }
      engine.render(ctx, px, live.current, played, true);
    };
    const wake = () => {
      if (!raf && !rested && seen && !document.hidden) raf = requestAnimationFrame(frame);
    };
    const io = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver((e) => {
      seen = e.some((x) => x.isIntersecting);
      wake();
    });
    io?.observe(c);
    document.addEventListener("visibilitychange", wake);
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      io?.disconnect();
      document.removeEventListener("visibilitychange", wake);
    };
  }, [recipe, size, still, plays, replay]);

  return (
    <canvas
      ref={(c) => {
        ref.current = c;
        canvasRef?.(c);
      }}
      className={className}
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}

let thumbs = new WeakMap<StickerRecipe, string>();
onMemoryTrim(() => (thumbs = new WeakMap())); // drawn again when shown again
/** A still picture of it (kept: a list shows many, each drawn once; let go with its recipe, or when memory is given back). */
export function stickerThumb(recipe: StickerRecipe, px = 200): string {
  const known = thumbs.get(recipe);
  if (known) return known;
  const c = document.createElement("canvas");
  c.width = c.height = px;
  const ctx = c.getContext("2d");
  if (!ctx) return "";
  StickerEngine.shared().render(ctx, px, recipe, 0, false);
  const url = c.toDataURL();
  thumbs.set(recipe, url);
  return url;
}
