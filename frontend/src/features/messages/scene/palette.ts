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
  const palette = { a: read("--msg-scene-me"), b: read("--msg-scene-her"), hi: read("--msg-scene-hi") };
  probe.remove();
  return { ...palette, css: (c, alpha = 1) => `rgba(${c[0]},${c[1]},${c[2]},${alpha})` };
}

/** True when the phone asks for less motion: then no movement at all. */
export const lessMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
