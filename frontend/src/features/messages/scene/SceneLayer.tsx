import { useEffect, useRef } from "react";
import type { SceneColors, SceneHandle } from "./engine";
import type { SceneId } from "./messageScene";
import { onScene, type SceneEvent, type Side } from "./sceneBus";
import type { ToSceneWorker } from "./sceneWorker";
import { lessMotion, readScenePalette, watchMyColors } from "./palette";
import type { ScenePalette } from "./sceneTypes";

/**
 * My living scene (Options → Scène vivante), behind the whole screen it is put in (a .msg-app), over
 * my own background: nothing at all when it is off (its code is not even loaded then). It runs in its
 * own worker when the phone can (then the page's work never makes it stutter, nor the other way
 * round); otherwise, or if that fails, on the page as before.
 */
export function SceneLayer({ scene }: { scene: SceneId | null }) {
  if (!scene) return null;
  return (
    <div className="msg-scene" aria-hidden="true">
      <SceneCanvas key={scene} scene={scene} />
    </div>
  );
}

/** What the conversation's events are sent to: the worker, or the engine on the page. */
type Driver = Pick<SceneHandle, "on">;

const colorsOf = (p: ScenePalette): SceneColors => ({ a: p.a, b: p.b, hi: p.hi, light: p.light });
const onAPhone = () => Math.min(innerWidth, innerHeight) < 600;
const canWork = (canvas: HTMLCanvasElement) => typeof Worker !== "undefined" && typeof canvas.transferControlToOffscreen === "function";

function SceneCanvas({ scene }: { scene: SceneId }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const timers = new Set<number>();
    const still = lessMotion();
    // A canvas of its own each time (one handed to a worker cannot be used again).
    const fresh = () => box.appendChild(document.createElement("canvas"));
    let canvas = fresh();
    let run: Run;
    let off = () => {};
    let alive = true;
    const start = (next: Run) => {
      run = next;
      off();
      off = onScene(router(canvas, () => run.driver(), timers));
    };
    // The worker could not: the page runs it, on a new canvas.
    const onPageInstead = () => {
      if (!alive) return;
      run.stop();
      canvas.remove();
      canvas = fresh();
      start(onThePage(canvas, scene, still));
    };
    start(canWork(canvas) ? inWorker(canvas, scene, still, onPageInstead) : onThePage(canvas, scene, still));
    return () => {
      alive = false;
      off();
      timers.forEach((t) => window.clearTimeout(t));
      run.stop();
      canvas.remove();
    };
  }, [scene]);
  return <div ref={ref} className="h-full w-full" />;
}

interface Run {
  driver: () => Driver | null;
  stop: () => void;
}

/** In its own worker: the canvas handed over, then only messages. */
function inWorker(canvas: HTMLCanvasElement, scene: SceneId, still: boolean, failed: () => void): Run {
  let worker: Worker | null = null;
  const send = (m: ToSceneWorker, transfer: Transferable[] = []) => worker?.postMessage(m, transfer);
  const give = () => {
    worker?.terminate();
    worker = null;
    failed();
  };
  try {
    worker = new Worker(new URL("./sceneWorker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<{ type: string }>) => e.data?.type === "failed" && give();
    worker.onerror = give;
    const offscreen = canvas.transferControlToOffscreen();
    const p = colorsOf(readScenePalette());
    send({ type: "start", canvas: offscreen, id: scene, colors: p, still, phone: onAPhone(), dpr: window.devicePixelRatio || 1, width: canvas.clientWidth, height: canvas.clientHeight }, [offscreen]);
  } catch {
    // no worker here after all: the page runs it (with a new canvas)
    queueMicrotask(give);
  }
  const resize = new ResizeObserver((entries) => {
    const box = entries[entries.length - 1]?.contentRect;
    if (box) send({ type: "resize", width: box.width, height: box.height });
  });
  resize.observe(canvas);
  const visibility = () => send({ type: "visible", visible: document.visibilityState === "visible" });
  document.addEventListener("visibilitychange", visibility);
  const stopColors = watchMyColors((p) => send({ type: "palette", colors: colorsOf(p) })); // it follows my colours
  const driver = (): Driver | null => (worker ? { on: (event, d) => send({ type: "on", event, d }) } : null);
  return {
    driver,
    stop() {
      resize.disconnect();
      document.removeEventListener("visibilitychange", visibility);
      stopColors();
      const w = worker;
      worker = null;
      if (!w) return;
      w.postMessage({ type: "stop" } satisfies ToSceneWorker); // it gives its GPU memory back, then ends
      window.setTimeout(() => w.terminate(), 1000);
    },
  };
}

/** On the page's own thread (no worker for it on this phone). */
function onThePage(canvas: HTMLCanvasElement, scene: SceneId, still: boolean): Run {
  let handle: SceneHandle | null = null;
  let alive = true;
  import("./engine")
    .then(({ startScene }) => {
      if (!alive) return;
      const env = { canvas, phone: onAPhone(), dpr: window.devicePixelRatio || 1, width: canvas.clientWidth, height: canvas.clientHeight };
      handle = startScene(env, scene, colorsOf(readScenePalette()), still);
      handle?.setVisible(document.visibilityState === "visible");
    })
    .catch(() => {}); // not loaded (offline, old screens): no scene, nothing else changes
  const resize = new ResizeObserver((entries) => {
    const box = entries[entries.length - 1]?.contentRect;
    if (box) handle?.resize(box.width, box.height);
  });
  resize.observe(canvas);
  const visibility = () => handle?.setVisible(document.visibilityState === "visible");
  document.addEventListener("visibilitychange", visibility);
  const stopColors = watchMyColors((p) => handle?.setPalette(colorsOf(p))); // it follows my colours
  return {
    driver: (): Driver | null => handle,
    stop() {
      alive = false;
      resize.disconnect();
      document.removeEventListener("visibilitychange", visibility);
      stopColors();
      handle?.destroy();
    },
  };
}

/** How strongly the scene answers what happens: softer than full, never too much. */
const SOFT = 0.65;

/** From what happens in the conversation to where it happens in the scene (CSS px of its canvas). */
function router(canvas: HTMLCanvasElement, get: () => Driver | null, timers: Set<number>) {
  // A burst of messages: the first lights up, the next one half, then quietly; full again after 2.5 s of calm.
  let recent: number[] = [];
  const strength = () => {
    const now = performance.now();
    recent = recent.filter((t) => now - t < 2500);
    recent.push(now);
    return SOFT * (recent.length <= 1 ? 1 : recent.length === 2 ? 0.5 : 0.2);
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
  const demo = (scene: Driver) => {
    const { w, h } = box();
    const hers = { x: w * 0.3, y: h * 0.62 }, mine = { x: w * 0.7, y: h * 0.72 };
    scene.on("typing", { side: "her", on: true, ...nearBottom("her") });
    after(1600, () => {
      scene.on("typing", { side: "her", on: false });
      scene.on("msg", { side: "her", ...hers, k: SOFT });
    });
    after(3000, () => scene.on("typing", { side: "me", on: true, ...nearBottom("me") }));
    after(3900, () => {
      scene.on("typing", { side: "me", on: false });
      scene.on("msg", { side: "me", ...mine, k: SOFT });
    });
    after(5300, () => scene.on("react", { side: "her", ...mine, k: SOFT }));
    after(6600, () => scene.on("seen", { side: "her", x: 36, y: 40, x2: mine.x + 40, y2: mine.y + 24, k: SOFT }));
    after(8000, () => {
      const reply = { x: w * 0.68, y: h * 0.8 };
      scene.on("msg", { side: "me", ...reply, k: SOFT });
      scene.on("reply", { side: "me", x: hers.x, y: hers.y, x2: reply.x, y2: reply.y, k: SOFT });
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
          if (p) scene.on("react", { side: e.side, ...p, k: SOFT });
        });
        break;
      case "seen":
        later(() => {
          const p = bubbleAt(e.id) ?? nearBottom("me");
          scene.on("seen", { side: "her", x: 36, y: 40, x2: p.x, y2: p.y, k: SOFT }); // from their picture, at the top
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
