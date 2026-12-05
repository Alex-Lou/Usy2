import { useEffect, useRef } from "react";
import type { SceneHandle } from "./engine";
import type { SceneId } from "./messageScene";
import { onScene, type SceneEvent, type Side } from "./sceneBus";
import type { Rgb, ScenePalette } from "./sceneTypes";

/**
 * My living scene (Options → Scène vivante), behind the whole screen it is put in (a .msg-app), over
 * my own background: nothing at all when it is off (its code is not even loaded then).
 */
export function SceneLayer({ scene }: { scene: SceneId | null }) {
  if (!scene) return null;
  return (
    <div className="msg-scene" aria-hidden="true">
      <SceneCanvas key={scene} scene={scene} />
    </div>
  );
}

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

// My colours as Options sets them on the page (messageColors.applyColors): the scene follows them.
const COLOR_VARS = ["--msg-hue-stone", "--msg-sat-stone", "--msg-hue-glass", "--msg-sat-glass", "--msg-hue-glow", "--msg-sat-glow"];
const colorKey = () => COLOR_VARS.map((v) => document.documentElement.style.getPropertyValue(v)).join("|");

function SceneCanvas({ scene }: { scene: SceneId }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let handle: SceneHandle | null = null;
    let alive = true;
    const timers = new Set<number>();
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    import("./engine")
      .then(({ startScene }) => {
        if (alive) handle = startScene(canvas, scene, readScenePalette(), still);
      })
      .catch(() => {}); // not loaded (offline, old screens): no scene, nothing else changes

    // The page's style changes often (the glass follows the phone's tilt): only my colours count.
    let key = colorKey();
    const recolor = new MutationObserver(() => {
      const next = colorKey();
      if (next === key) return;
      key = next;
      handle?.setPalette(readScenePalette());
    });
    recolor.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });

    const off = onScene(router(canvas, () => handle, timers));
    return () => {
      alive = false;
      off();
      recolor.disconnect();
      timers.forEach((t) => window.clearTimeout(t));
      handle?.destroy();
    };
  }, [scene]);
  return <canvas ref={ref} />;
}

/** From what happens in the conversation to where it happens in the scene (CSS px of its canvas). */
function router(canvas: HTMLCanvasElement, get: () => SceneHandle | null, timers: Set<number>) {
  // A burst of messages: the first lights up, the next one half, then quietly; full again after 2.5 s of calm.
  let recent: number[] = [];
  const strength = () => {
    const now = performance.now();
    recent = recent.filter((t) => now - t < 2500);
    recent.push(now);
    return recent.length <= 1 ? 1 : recent.length === 2 ? 0.5 : 0.2;
  };
  // The bubble is on screen once React has drawn it.
  const later = (fn: () => void) => requestAnimationFrame(() => requestAnimationFrame(fn));
  const box = () => ({ w: canvas.clientWidth, h: canvas.clientHeight });
  const bubbleAt = (id: number) => {
    const row = document.getElementById(`msg-${id}`);
    const el = row?.querySelector(".msg-bubble") ?? row;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const c = canvas.getBoundingClientRect();
    if (r.bottom < c.top || r.top > c.bottom) return null;
    return { x: r.left + r.width / 2 - c.left, y: r.top + r.height / 2 - c.top };
  };
  // Where the next message of each side would show: near the bottom, on its side.
  const nearBottom = (side: Side) => {
    const { w, h } = box();
    return side === "me" ? { x: w * 0.72, y: h - 110 } : { x: w * 0.25, y: h - 140 };
  };
  const after = (ms: number, fn: () => void) => {
    const t = window.setTimeout(() => {
      timers.delete(t);
      fn();
    }, ms);
    timers.add(t);
  };

  // Options → « Démo »: the scene's moments, played without a real message.
  const demo = (scene: SceneHandle) => {
    const { w, h } = box();
    const hers = { x: w * 0.3, y: h * 0.62 }, mine = { x: w * 0.7, y: h * 0.72 };
    scene.on("typing", { side: "her", on: true, ...nearBottom("her") });
    after(1600, () => {
      scene.on("typing", { side: "her", on: false });
      scene.on("msg", { side: "her", ...hers, k: 1 });
    });
    after(3000, () => scene.on("typing", { side: "me", on: true, ...nearBottom("me") }));
    after(3900, () => {
      scene.on("typing", { side: "me", on: false });
      scene.on("msg", { side: "me", ...mine, k: 1 });
    });
    after(5300, () => scene.on("react", { side: "her", ...mine, k: 1 }));
    after(6600, () => scene.on("seen", { side: "her", x: 36, y: 40, x2: mine.x + 40, y2: mine.y + 24, k: 1 }));
    after(8000, () => {
      const reply = { x: w * 0.68, y: h * 0.8 };
      scene.on("msg", { side: "me", ...reply, k: 1 });
      scene.on("reply", { side: "me", x: hers.x, y: hers.y, x2: reply.x, y2: reply.y, k: 1 });
    });
  };

  return (e: SceneEvent) => {
    const scene = get();
    if (!scene) return;
    switch (e.type) {
      case "typing":
        scene.on("typing", { side: e.side, on: e.on, ...nearBottom(e.side) });
        break;
      case "msg": {
        const k = strength();
        later(() => {
          const p = bubbleAt(e.id) ?? nearBottom(e.side);
          scene.on("msg", { side: e.side, ...p, k });
          const quoted = e.replyToId ? bubbleAt(e.replyToId) : null;
          if (quoted) scene.on("reply", { side: e.side, x: quoted.x, y: quoted.y, x2: p.x, y2: p.y, k });
        });
        break;
      }
      case "react":
        later(() => {
          const p = bubbleAt(e.id);
          if (p) scene.on("react", { side: e.side, ...p, k: 1 });
        });
        break;
      case "seen":
        later(() => {
          const p = bubbleAt(e.id) ?? nearBottom("me");
          scene.on("seen", { side: "her", x: 36, y: 40, x2: p.x, y2: p.y, k: 1 }); // from their picture, at the top
        });
        break;
      case "demo":
        timers.forEach((t) => window.clearTimeout(t));
        timers.clear();
        demo(scene);
        break;
    }
  };
}
