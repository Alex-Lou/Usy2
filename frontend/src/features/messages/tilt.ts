import { useEffect } from "react";
import { liteOn } from "../../lib/lite";

/** How far the phone must lean (degrees) for the reflections to reach their edge. */
const SIDE_RANGE = 30;
const FRONT_RANGE = 20;
/** The way the phone is held (front/back) is followed slowly: only a movement moves the light. */
const HOLD_FOLLOW = 0.01;
/** Each frame, the light covers this share of the way: it glides, never jumps. */
const EASE = 0.15;
/** Smaller changes are ignored: a phone held still (the sensor trembles) redraws nothing. */
const STILL = 0.01;

const clamp = (v: number) => Math.max(-1, Math.min(1, v));

/**
 * Messages' glass reacts to the phone like a holographic card: when it leans, the reflections
 * of the bubbles and of the background slide a little (see --tilt-x / --tilt-y in tokens.css,
 * from -1 to 1, set on the page). Smoothed; nothing on a computer (no sensor), nor when the
 * phone asks for less motion. The sensor stops with the page (gone from the screen).
 */
export function useTilt(): void {
  useEffect(() => {
    if (!("DeviceOrientationEvent" in window)) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || liteOn()) return; // (🔋 saving the battery: no light following the tilt)
    const root = document.documentElement;
    let held: number | null = null;
    let target = { x: 0, y: 0 };
    const now = { x: 0, y: 0 };
    let frame = 0;

    let shown = "";

    const draw = () => {
      now.x += (target.x - now.x) * EASE;
      now.y += (target.y - now.y) * EASE;
      const x = now.x.toFixed(2);
      const y = now.y.toFixed(2);
      if (x + y !== shown) {
        shown = x + y;
        root.style.setProperty("--tilt-x", x);
        root.style.setProperty("--tilt-y", y);
      }
      const moving = Math.abs(target.x - now.x) + Math.abs(target.y - now.y) > STILL / 2;
      frame = moving ? requestAnimationFrame(draw) : 0;
    };
    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      held = held === null ? e.beta : held + (e.beta - held) * HOLD_FOLLOW;
      const next = { x: clamp(e.gamma / SIDE_RANGE), y: clamp((e.beta - held) / FRONT_RANGE) };
      if (Math.abs(next.x - target.x) < STILL && Math.abs(next.y - target.y) < STILL) return;
      target = next;
      if (!frame) frame = requestAnimationFrame(draw);
    };

    // Only while the app is on screen: out of sight, the sensor is let go (and taken back on return).
    const follow = () => {
      if (document.visibilityState === "visible") {
        window.addEventListener("deviceorientation", onTilt);
      } else {
        window.removeEventListener("deviceorientation", onTilt);
        cancelAnimationFrame(frame);
        frame = 0;
      }
    };
    follow();
    document.addEventListener("visibilitychange", follow);
    return () => {
      document.removeEventListener("visibilitychange", follow);
      window.removeEventListener("deviceorientation", onTilt);
      cancelAnimationFrame(frame);
      root.style.removeProperty("--tilt-x");
      root.style.removeProperty("--tilt-y");
    };
  }, []);
}
