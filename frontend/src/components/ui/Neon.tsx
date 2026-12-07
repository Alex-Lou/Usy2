import { NEON, type NeonName } from "./neonPaths";

export type { NeonName };

/**
 * One of our neon signs (neonPaths.ts, styles/neon-signs.css), in place of an Android emoji: drawn in its
 * own hue, a line and its bright core, one soft glow. `size` in px. Decorative (aria-hidden): the
 * words beside it say what it means.
 */
export function Neon({ name, size = 28, className }: { name: NeonName; size?: number; className?: string }) {
  const [hue, drawing] = NEON[name];
  // (our own drawings, written in neonPaths.ts: never anything typed by someone)
  const inner = { __html: `<g class="nl">${drawing}</g><g class="nc">${drawing}</g>` };
  return (
    <svg
      className={className ? `nsign ${className}` : "nsign"}
      viewBox="0 0 64 64"
      width={size}
      height={size}
      style={{ ["--h" as string]: hue }}
      aria-hidden="true"
      dangerouslySetInnerHTML={inner}
    />
  );
}
