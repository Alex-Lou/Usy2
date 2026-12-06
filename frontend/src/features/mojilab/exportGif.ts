import { encodeGif, type GifInput } from "./gif/encode";
import { StickerEngine } from "./render/engine";
import type { Anim, KaoRecipe, Recipe } from "./render/recipe";

/**
 * (⚗) A creation as an animated GIF: its animation drawn frame by frame (15 a second, one whole loop),
 * then written apart from the screen (gif/gifWorker.ts; here if no worker can be made). Transparent by
 * default (what is half-transparent, a glow's edge, is laid on MemoChat's night), or on its colour.
 */

const SIDE = 400;
const FPS = 15;
/** One loop of each animation, in seconds (none: one still frame). */
const LOOP: Record<Anim, number> = { none: 0, breathe: 2.86, bounce: 1.9, float: 3.7, beat: 2.3, blink: 3.2, wave: 2.51, sparkle: 2.9, draw: 3.4 };
const NIGHT: [number, number, number] = [16, 20, 24];

const hexRgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

/** A kaomoji, written big and lit, moving the way it lives (a simple version of its life). */
function drawKao(ctx: CanvasRenderingContext2D, r: KaoRecipe, t: number) {
  ctx.save();
  let size = 84;
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  while (ctx.measureText(r.text).width > SIDE * 0.86 && size > 22) ctx.font = `600 ${(size -= 4)}px system-ui, sans-serif`;
  const life = r.life;
  let dy = 0, s = 1, rot = 0;
  if (/bounce|hop|run|cheer|dance/.test(life)) dy = -Math.abs(Math.sin(t * Math.PI * 1.05)) * 26;
  else if (/beat|love|kiss/.test(life)) s = 1 + 0.08 * Math.max(0, Math.sin(t * Math.PI * 1.74)) ** 6;
  else if (/float|sleep|doze|melt/.test(life)) dy = Math.sin(t * Math.PI * 0.54) * 10;
  else if (/tremble|rage|jolt/.test(life)) rot = Math.sin(t * 60) * 0.02;
  else rot = Math.sin(t * Math.PI * 0.54) * 0.04;
  ctx.translate(SIDE / 2, SIDE / 2 + dy);
  ctx.rotate(rot);
  ctx.scale(s, s);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = `hsl(${r.hue} 92% 70%)`;
  ctx.shadowColor = `hsl(${r.hue} 95% 55%)`;
  ctx.shadowBlur = 18;
  ctx.fillText(r.text, 0, 0);
  ctx.shadowBlur = 0;
  ctx.fillText(r.text, 0, 0);
  ctx.restore();
}

/** The frames, drawn here (the engine needs the page). */
function frames(recipe: Recipe, background: string | null, still: boolean): { list: Uint8ClampedArray[]; count: number } {
  const loop = still ? 0 : recipe.kind === "sticker" ? LOOP[recipe.anim] : 2.3;
  const count = Math.max(1, Math.round(loop * FPS));
  const c = document.createElement("canvas");
  c.width = c.height = SIDE;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const layer = document.createElement("canvas");
  layer.width = layer.height = SIDE;
  const lctx = layer.getContext("2d")!;
  const engine = StickerEngine.shared();
  const list: Uint8ClampedArray[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / FPS;
    ctx.clearRect(0, 0, SIDE, SIDE);
    if (background) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, SIDE, SIDE);
    }
    if (recipe.kind === "sticker") {
      engine.render(lctx, SIDE, recipe, t, count > 1);
      ctx.drawImage(layer, 0, 0);
    } else drawKao(ctx, recipe, t);
    list.push(ctx.getImageData(0, 0, SIDE, SIDE).data);
  }
  return { list, count };
}

function inWorker(input: GifInput): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL("./gif/gifWorker.ts", import.meta.url), { type: "module" });
    } catch (e) {
      reject(e);
      return;
    }
    worker.onmessage = (e: MessageEvent<{ ok: boolean; bytes?: Uint8Array; error?: string }>) => {
      worker.terminate();
      if (e.data.ok && e.data.bytes) resolve(e.data.bytes);
      else reject(new Error(e.data.error ?? "GIF"));
    };
    worker.onerror = (e) => {
      worker.terminate();
      reject(e);
    };
    worker.postMessage(input, input.frames.map((f) => f.buffer));
  });
}

/** The GIF ({@code still}: the phone asks for less motion, one frame). */
export async function toGif(recipe: Recipe, background: string | null, still = false): Promise<Blob> {
  const { list } = frames(recipe, background, still);
  const input: GifInput = { width: SIDE, height: SIDE, frames: list, delay: Math.round(100 / FPS), matte: background ? hexRgb(background) : NIGHT, cut: background ? 0 : 110 };
  let bytes: Uint8Array;
  try {
    bytes = await inWorker(input);
  } catch (e) {
    console.warn("Mojilab : GIF écrit sans worker", e);
    bytes = encodeGif({ ...input, frames: frames(recipe, background, still).list });
  }
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "image/gif" });
}
