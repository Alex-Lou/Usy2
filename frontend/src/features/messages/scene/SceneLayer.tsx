import { useEffect, useRef } from "react";
import type { SceneColors, SceneHandle } from "./engine";
import type { SceneId } from "./messageScene";
import type { ToSceneWorker } from "./sceneWorker";
import { lessMotion, readScenePalette, watchMyColors } from "./palette";
import type { SceneEventData, SceneEventType, ScenePalette, SkyChoice } from "./sceneTypes";
import { liteOn } from "../../../lib/lite";

/* (✦) The companion plays with my scene (cybwuji/companion.ts): it pokes it where it is (screen px). */
let poke: ((type: SceneEventType, d: SceneEventData) => void) | null = null;
/** Whether a scene is on now (one to play with). */
export const sceneIsOn = () => poke !== null;
/** An event at a point of the screen (and a second point for a line), as the scene's own events. */
export function pokeScene(type: SceneEventType, d: SceneEventData): void {
  poke?.(type, d);
}

/**
 * My living scene (Options → Scène vivante), behind the whole screen it is put in (a .msg-app), over
 * my own background: a calm backdrop of its own, which does not react to the conversation (the
 * bubbles have their own effects, BubbleFx). Nothing at all when it is off (its code is not even
 * loaded then). It runs in its
 * own worker when the phone can (then the page's work never makes it stutter, nor the other way
 * round); otherwise, or if that fails, on the page as before.
 */
export function SceneLayer({ scene, sky }: { scene: SceneId | null; sky: SkyChoice }) {
  if (!scene) return null;
  // (a new figure or brightness: the scene starts again with it, as when it is chosen)
  const skyKey = scene === "constellation" || scene === "belier" ? JSON.stringify(sky) : "";
  return (
    <div className="msg-scene" aria-hidden="true">
      <SceneCanvas key={scene + skyKey} scene={scene} sky={sky} />
    </div>
  );
}

const colorsOf = (p: ScenePalette): SceneColors => ({ a: p.a, b: p.b, hi: p.hi, light: p.light });
const onAPhone = () => Math.min(innerWidth, innerHeight) < 600;
const canWork = (canvas: HTMLCanvasElement) => typeof Worker !== "undefined" && typeof canvas.transferControlToOffscreen === "function";

function SceneCanvas({ scene, sky }: { scene: SceneId; sky: SkyChoice }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const still = lessMotion() || liteOn(); // (🔋 saving the battery: the scene as a still picture, as beautiful, no GPU at work)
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
      run = onThePage(canvas, scene, still, sky);
    };
    let run: Run = canWork(canvas) ? inWorker(canvas, scene, still, sky, onPageInstead) : onThePage(canvas, scene, still, sky);
    // Screen px → the canvas's own (it covers the screen it is put in).
    const mine = (type: SceneEventType, d: SceneEventData) => {
      if (still) return;
      const r = canvas.getBoundingClientRect(), at = (v: number | undefined, o: number) => (v === undefined ? undefined : v - o);
      run.on(type, { ...d, x: at(d.x, r.left), y: at(d.y, r.top), x2: at(d.x2, r.left), y2: at(d.y2, r.top) });
    };
    poke = mine;
    return () => {
      alive = false;
      if (poke === mine) poke = null;
      run.stop();
      canvas.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key starts it again when the figure changes
  }, [scene]);
  return <div ref={ref} className="h-full w-full" />;
}

interface Run {
  stop: () => void;
  on: (type: SceneEventType, d: SceneEventData) => void;
}

/** In its own worker: the canvas handed over, then only messages. */
function inWorker(canvas: HTMLCanvasElement, scene: SceneId, still: boolean, sky: SkyChoice, failed: () => void): Run {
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
    send({ type: "start", canvas: offscreen, id: scene, colors: p, still, sky, phone: onAPhone(), dpr: window.devicePixelRatio || 1, width: canvas.clientWidth, height: canvas.clientHeight, lite: liteOn() }, [offscreen]);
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
    on: (event, d) => send({ type: "on", event, d }),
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
function onThePage(canvas: HTMLCanvasElement, scene: SceneId, still: boolean, sky: SkyChoice): Run {
  let handle: SceneHandle | null = null;
  let alive = true;
  import("./engine")
    .then(({ startScene }) => {
      if (!alive) return;
      const env = { canvas, phone: onAPhone(), dpr: window.devicePixelRatio || 1, width: canvas.clientWidth, height: canvas.clientHeight, lite: liteOn() };
      handle = startScene(env, scene, colorsOf(readScenePalette()), still, sky);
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
    on: (type, d) => handle?.on(type, d),
    stop() {
      alive = false;
      resize.disconnect();
      document.removeEventListener("visibilitychange", visibility);
      stopColors();
      handle?.destroy();
    },
  };
}
