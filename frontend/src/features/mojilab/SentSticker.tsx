import { useSentSticker } from "./sent";
import { StickerView } from "./StickerView";

/**
 * (⚗) A Mojilab sticker in the conversation, from its code: alive, no bubble (a reaction: small and
 * still). Its place is kept while it comes; one that cannot be read says « ✨ Sticker ».
 * Loaded only when one shows (it brings the engine).
 */
export default function SentSticker({ code, size, still = false }: { code: string; size: number; still?: boolean }) {
  const recipe = useSentSticker(code);
  if (recipe === "failed") {
    return <span className="text-[13px] italic text-text-muted">✨ Sticker</span>;
  }
  if (!recipe) return <span className="inline-block" style={{ width: size, height: size }} aria-hidden="true" />;
  return (
    <span role="img" aria-label="Sticker" className="inline-block leading-none">
      <StickerView recipe={recipe} size={size} still={still} />
    </span>
  );
}
