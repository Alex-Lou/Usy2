import { useEffect, useRef } from "react";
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
    let seen = true, raf = 0, last = 0, played = 0;
    const end = plays ? plays * LOOP[recipe.anim] : Infinity; // seconds of animation, then at rest
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!seen || document.hidden || now - last < 33) {
        if (!seen || document.hidden) last = 0; // time away is not counted
        return;
      }
      played += last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      if (played >= end) {
        cancelAnimationFrame(raf);
        engine.render(ctx, px, live.current, 0, false); // at rest, as drawn
        return;
      }
      engine.render(ctx, px, live.current, played, true);
    };
    const io = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver((e) => (seen = e.some((x) => x.isIntersecting)));
    io?.observe(c);
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      io?.disconnect();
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

const thumbs = new WeakMap<StickerRecipe, string>();
/** A still picture of it (kept: a list shows many, each drawn once). */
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
