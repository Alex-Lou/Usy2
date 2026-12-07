import type { Who } from "../codes";

/*
 * (✦) A message my companion is set down on: it stays behind it, but the message feels it. A soft
 * glow of its colour wraps the bubble for a moment (cybwuji.css, .cyb-pet-hug), and the bubble
 * moves its way: Miko purrs (it trembles), Bulle makes it bounce, Mochi squashes it like jelly, Pip
 * makes it tilt, Luna lifts it a little, Nuage makes it shiver. Only transforms and one filter, for
 * a second and a half; nothing when the phone asks for less motion. While carried over one, the
 * bubble shows it can be set down there (.cyb-pet-over).
 */

const WAY: Record<Who, [Keyframe[], number]> = {
  miko: [[0, 1, -1, 1, -1, 1, -1, 1, 0].map((x) => ({ transform: `translateX(${x * 0.7}px)` })), 900],
  bulle: [[{ transform: "none" }, { transform: "scale(1.04, .93)" }, { transform: "scale(.97, 1.05)" }, { transform: "scale(1.02, .98)" }, { transform: "none" }], 700],
  mochi: [[{ transform: "none" }, { transform: "scale(1.07, .9)" }, { transform: "scale(.96, 1.06) skewX(-3deg)" }, { transform: "scale(1.03, .97) skewX(2deg)" }, { transform: "scale(.99, 1.01)" }, { transform: "none" }], 1100],
  pip: [[{ transform: "none" }, { transform: "rotate(-1.4deg)" }, { transform: "rotate(1.1deg)" }, { transform: "rotate(-.5deg)" }, { transform: "none" }], 800],
  luna: [[{ transform: "none" }, { transform: "translateY(-3px)" }, { transform: "translateY(-3px)", offset: 0.6 }, { transform: "none" }], 1400],
  nuage: [[0, -1, 1, -1, 1, 0].map((x) => ({ transform: `translateX(${x}px)` })), 600],
};

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Its hue on the bubble (the layer's: its own, or the theme's), for the glow. */
function tint(b: HTMLElement, layer: HTMLElement) {
  b.style.setProperty("--cyb-pet-h", getComputedStyle(layer).getPropertyValue("--h").trim());
}

/** Carried over it (or not any more). */
export function hover(b: HTMLElement, layer: HTMLElement, on: boolean): void {
  if (on) tint(b, layer);
  b.classList.toggle("cyb-pet-over", on);
}

/** Set down on it: the glow, and the bubble's move, its way. */
export function touch(b: HTMLElement, layer: HTMLElement, who: Who): void {
  b.classList.remove("cyb-pet-over");
  if (still()) return;
  tint(b, layer);
  b.classList.remove("cyb-pet-hug");
  void b.offsetWidth; // (to play it again if it was playing)
  b.classList.add("cyb-pet-hug");
  const done = (e: AnimationEvent) => {
    if (e.animationName !== "cyb-pet-hug") return; // (not one of its own, inside it)
    b.classList.remove("cyb-pet-hug");
    b.removeEventListener("animationend", done);
  };
  b.addEventListener("animationend", done);
  const [kf, ms] = WAY[who];
  b.animate(kf, { duration: ms, easing: "ease-in-out" });
}
