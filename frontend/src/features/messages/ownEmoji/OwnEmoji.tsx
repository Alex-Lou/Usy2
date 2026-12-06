import { drawingOf } from "./drawings";
import "./ownEmoji.css";

/** Whether we have our own drawing for this emoji. */
export const hasOwnEmoji = (emoji: string) => drawingOf(emoji) !== null;

/**
 * (☺) One of our emojis in place of the phone's (drawings.ts): a little neon drawing, still, sized
 * like the text around it (1em) unless {@code size} says otherwise. An emoji we have not drawn stays
 * the phone's. Hidden from screen readers: what holds it says the emoji.
 */
export function OwnEmoji({ emoji, size }: { emoji: string; size?: number }) {
  const d = drawingOf(emoji);
  if (!d) return <>{emoji}</>;
  return (
    <svg
      className="own-emoji"
      viewBox="0 0 120 120"
      width={size ?? "1.15em"}
      height={size ?? "1.15em"}
      style={{ ["--h" as string]: d.hue }}
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: d.svg }} // (our constant drawings only)
    />
  );
}
