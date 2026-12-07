import { liteOn } from "../../lib/lite";

/**
 * ✨ Her reactions, seen for the first time: they go up from where they are, a little (alive.css:
 * .mc-floaty). Nothing when the phone asks for less motion.
 */
export function floatUp(el: HTMLElement, signs: string[]): void {
  if (!signs.length || liteOn() || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (getComputedStyle(el).position === "static") el.style.position = "relative";
  [...signs, ...signs].slice(0, 5).forEach((s, i) => {
    const f = document.createElement("span");
    f.className = "mc-floaty";
    f.setAttribute("aria-hidden", "true");
    f.textContent = s;
    f.style.left = `${6 + i * 7}px`;
    f.style.top = "0";
    f.style.fontSize = "16px";
    f.style.animationDelay = `${i * 0.12}s`;
    f.style.setProperty("--dx", `${(i - 2) * 10}px`);
    el.appendChild(f);
    window.setTimeout(() => f.remove(), 2200);
  });
}
