import { StickerEngine } from "./render/engine";
import type { Recipe } from "./render/recipe";

/** The export's backgrounds: none (transparent, the default) or a colour. */
export const BACKGROUNDS: { id: string; name: string; colour: string | null }[] = [
  { id: "none", name: "Transparent", colour: null },
  { id: "white", name: "Blanc", colour: "#ffffff" },
  { id: "night", name: "Nuit", colour: "#101418" },
  { id: "mint", name: "Menthe", colour: "#3fbfa0" },
  { id: "pink", name: "Rose", colour: "#ff8fb8" },
  { id: "sun", name: "Soleil", colour: "#ffe27a" },
];

const SIDE = 512;

/** A creation as a 512 px PNG, on its background; a kaomoji written big, lit in its colour. */
export function toPng(recipe: Recipe, background: string | null): Promise<Blob> {
  const c = document.createElement("canvas");
  c.width = c.height = SIDE;
  const ctx = c.getContext("2d")!;
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, SIDE, SIDE);
  }
  if (recipe.kind === "sticker") {
    const layer = document.createElement("canvas");
    layer.width = layer.height = SIDE;
    StickerEngine.shared().render(layer.getContext("2d")!, SIDE, recipe, 0, false);
    ctx.drawImage(layer, 0, 0);
  } else {
    let size = 88;
    ctx.font = `600 ${size}px system-ui, sans-serif`;
    while (ctx.measureText(recipe.text).width > SIDE * 0.9 && size > 24) ctx.font = `600 ${(size -= 4)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = `hsl(${recipe.hue} 90% 66%)`;
    ctx.shadowColor = `hsl(${recipe.hue} 95% 55%)`;
    ctx.shadowBlur = 22;
    ctx.fillText(recipe.text, SIDE / 2, SIDE / 2);
  }
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG"))), "image/png"));
}

/** Shared (the phone's « Partager » sheet: gallery, another app) where it can be, else downloaded. */
export async function shareImage(blob: Blob, name = blob.type === "image/gif" ? "mojilab.gif" : "mojilab.png"): Promise<"shared" | "saved"> {
  const file = new File([blob], name, { type: blob.type || "image/png" });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] }) && nav.share) {
    try {
      await nav.share({ files: [file] });
      return "shared";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "shared";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "saved";
}
