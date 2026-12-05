import { useEffect, useRef } from "react";
import type { SceneColors, SceneHandle } from "./engine";
import type { SceneId } from "./messageScene";
import type { ToSceneWorker } from "./sceneWorker";
import { lessMotion, readScenePalette, watchMyColors } from "./palette";
import type { ScenePalette } from "./sceneTypes";

/**
 * My living scene (Options → Scène vivante), behind the whole screen it is put in (a .msg-app), over
 * my own background: a calm backdrop of its own, which does not react to the conversation (the
 * bubbles have their own effects, BubbleFx). Nothing at all when it is off (its code is not even
 * loaded then). It runs in its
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

const colorsOf = (p: ScenePalette): SceneColors => ({ a: p.a, b: p.b, hi: p.hi, light: p.light });
const onAPhone = () => Math.min(innerWidth, innerHeight) < 600;
const canWork = (canvas: HTMLCanvasElement) => typeof Worker !== "undefined" && typeof canvas.transferControlToOffscreen === "function";

function SceneCanvas({ scene }: { scene: SceneId }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const still = lessMotion();
    // A canvas of its own each time (one handed to a worker cannot be used again).
    const fresh = () => box.appendChild(document.createElement("canvas"));
    let canvas = fresh();
    let alive = true;
    // The worker could not: the page runs it, on a new canvas.
    const onPageInstead = () => {
      if (!alive) return;
      run.stop();
      canvas.remove();
      canvas = fresh();
      run = onThePage(canvas, scene, still);
    };
    let run: Run = canWork(canvas) ? inWorker(canvas, scene, still, onPageInstead) : onThePage(canvas, scene, still);
    return () => {
      alive = false;
      run.stop();
      canvas.remove();
    };
  }, [scene]);
  return <div ref={ref} className="h-full w-full" />;
}

interface Run {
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
  return {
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
    stop() {
      alive = false;
      resize.disconnect();
      document.removeEventListener("visibilitychange", visibility);
      stopColors();
      handle?.destroy();
    },
  };
}
