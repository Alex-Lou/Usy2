import { useState } from "react";
import { useSentSticker } from "./sent";
import type { StickerRecipe } from "./render/recipe";
import { StickerView } from "./StickerView";

/**
 * (⚗) A Mojilab sticker in the conversation, from its code: no bubble, its animation played
 * {@link PLAYS} times then at rest, a touch plays it again (a reaction: small and still). Its place is kept while it comes; one that cannot be read says « ✨ Sticker ».
 * Loaded only when one shows (it brings the engine).
 */
export default function SentSticker({ code, size, still = false }: { code: string; size: number; still?: boolean }) {
  const recipe = useSentSticker(code);
  if (recipe === "failed") {
    return <span className="text-[13px] italic text-text-muted">✨ Sticker</span>;
  }
  if (!recipe) return <span className="inline-block" style={{ width: size, height: size }} aria-hidden="true" />;
  if (still) {
    return (
      <span role="img" aria-label="Sticker" className="inline-block leading-none">
        <StickerView recipe={recipe} size={size} still />
      </span>
    );
  }
  return <PlayedSticker recipe={recipe} size={size} />;
}

/** Turns of its animation when it shows, and at each touch. */
const PLAYS = 3;

function PlayedSticker({ recipe, size }: { recipe: StickerRecipe; size: number }) {
  const [round, setRound] = useState(0);
  return (
    <button type="button" onClick={() => setRound((r) => r + 1)} aria-label="Sticker, toucher pour le rejouer" className="block leading-none">
      <StickerView recipe={recipe} size={size} plays={PLAYS} replay={round} />
    </button>
  );
}
