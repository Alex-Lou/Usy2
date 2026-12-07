/**
 * The living scene in its own worker (SceneLayer starts it with the canvas handed over): its images
 * are made and shown here, so whatever the page is busy with (a message being shown, the keyboard,
 * scrolling), the particles keep their pace, and the page's thread is spared their work.
 * Messages from the page: start, on (an event), palette, resize, visible, stop. To it: failed (no
 * WebGL here: the page then runs the scene itself).
 */
import { startScene, type SceneColors, type SceneHandle } from "./engine";
import type { SceneId } from "./messageScene";
import type { SceneEventData, SceneEventType, SkyChoice } from "./sceneTypes";

export type ToSceneWorker =
  | { type: "start"; canvas: OffscreenCanvas; id: SceneId; colors: SceneColors; still: boolean; sky: SkyChoice; phone: boolean; dpr: number; width: number; height: number; lite?: boolean }
  | { type: "on"; event: SceneEventType; d: SceneEventData }
  | { type: "palette"; colors: SceneColors }
  | { type: "resize"; width: number; height: number }
  | { type: "visible"; visible: boolean }
  | { type: "stop" };

const worker = self as unknown as { onmessage: ((e: MessageEvent<ToSceneWorker>) => void) | null; postMessage(m: unknown): void; close(): void };
let handle: SceneHandle | null = null;

worker.onmessage = (e) => {
  const m = e.data;
  switch (m.type) {
    case "start":
      try {
        handle = startScene({ canvas: m.canvas, phone: m.phone, dpr: m.dpr, width: m.width, height: m.height, lite: m.lite }, m.id, m.colors, m.still, m.sky);
      } catch {
        handle = null;
      }
      if (!handle) worker.postMessage({ type: "failed" });
      break;
    case "on":
      handle?.on(m.event, m.d);
      break;
    case "palette":
      handle?.setPalette(m.colors);
      break;
    case "resize":
      handle?.resize(m.width, m.height);
      break;
    case "visible":
      handle?.setVisible(m.visible);
      break;
    case "stop":
      handle?.destroy();
      handle = null;
      worker.close();
      break;
  }
};
