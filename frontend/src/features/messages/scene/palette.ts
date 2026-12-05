import type { Rgb, ScenePalette } from "./sceneTypes";

/** The scene's colours, from my MemoChat colours (tokens.css --msg-scene-*), as the browser resolves them. */
export function readScenePalette(): ScenePalette {
  const probe = document.createElement("span");
  probe.style.display = "none";
  document.body.appendChild(probe);
  const read = (token: string): Rgb => {
    probe.style.color = `var(${token})`;
    const n = getComputedStyle(probe).color.match(/[\d.]+/g)?.map(Number) ?? [];
    return n.length >= 3 ? [n[0], n[1], n[2]] : [128, 128, 128];
  };
  const palette = { a: read("--msg-scene-me"), b: read("--msg-scene-her"), hi: read("--msg-scene-hi"), light: isLight() };
  probe.remove();
  return { ...palette, css: (c, alpha = 1) => `rgba(${c[0]},${c[1]},${c[2]},${alpha})` };
}

/** True when the phone asks for less motion: then no movement at all. */
export const lessMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** MemoChat in light (messageColors: the msg-light class on the page). */
const isLight = () => document.documentElement.classList.contains("msg-light");

// My colours as Options sets them on the page (messageColors.applyColors), and light or dark. The
// page's style changes often (the glass follows the phone's tilt): only these count.
const COLOR_VARS = ["--msg-hue-stone", "--msg-sat-stone", "--msg-hue-glass", "--msg-sat-glass", "--msg-hue-glow", "--msg-sat-glow"];
const colorKey = () => COLOR_VARS.map((v) => document.documentElement.style.getPropertyValue(v)).join("|") + (isLight() ? "|light" : "");

/** Calls back with the new palette when my colours (or light / dark) change; returns the way to stop. */
export function watchMyColors(onChange: (p: ScenePalette) => void): () => void {
  let key = colorKey();
  const observer = new MutationObserver(() => {
    const next = colorKey();
    if (next === key) return;
    key = next;
    onChange(readScenePalette());
  });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "class"] });
  return () => observer.disconnect();
}
