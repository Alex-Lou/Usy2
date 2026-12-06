import { useEffect, useState } from "react";
import { apiRequest } from "../../lib/api/client";
import { canDraw, type StickerRecipe } from "./render/recipe";

/**
 * (⚗) A Mojilab sticker sent into the conversation (backend mojilab/MojilabSentController): its recipe is
 * kept frozen on the server, the message (or a reaction) carries only its short code, « ⚗ » and a number
 * in base 36. The same as the server's MojilabCode.
 */
const CODE = /^⚗[0-9a-z]{1,10}$/;

export const isMojilabCode = (text: string): boolean => CODE.test(text.trim());

/** Sends a sticker: frozen on the server, its code given back (then sent as the message). */
export async function sendSticker(recipe: StickerRecipe): Promise<string> {
  const { code } = await apiRequest<{ code: string }>("/api/mojilab/sent", { method: "POST", body: { recipe } });
  known.set(code, recipe); // the sender's own phone draws it at once
  return code;
}

// Read once per code: a sent sticker never changes. A failure is forgotten (tried again next time it shows).
const known = new Map<string, StickerRecipe>();
const asked = new Map<string, Promise<StickerRecipe>>();

function load(code: string): Promise<StickerRecipe> {
  let p = asked.get(code);
  if (!p) {
    p = apiRequest<{ code: string; recipe: StickerRecipe }>(`/api/mojilab/sent/${encodeURIComponent(code)}`).then((r) => {
      if (r.recipe?.kind !== "sticker" || !canDraw(r.recipe)) throw new Error("Mojilab : recette illisible");
      known.set(code, r.recipe);
      return r.recipe;
    });
    p.catch(() => asked.delete(code));
    asked.set(code, p);
  }
  return p;
}

/** A sent sticker's recipe once read here (none yet: undefined). */
export const sentRecipe = (code: string): StickerRecipe | undefined => known.get(code);

/** A sent sticker's recipe: null while it comes, "failed" when it could not be read. */
export function useSentSticker(code: string): StickerRecipe | null | "failed" {
  const [state, setState] = useState<StickerRecipe | null | "failed">(() => known.get(code) ?? null);
  useEffect(() => {
    const now = known.get(code);
    if (now) {
      setState(now);
      return;
    }
    let live = true;
    setState(null);
    load(code).then(
      (r) => live && setState(r),
      () => live && setState("failed"),
    );
    return () => {
      live = false;
    };
  }, [code]);
  return state;
}
