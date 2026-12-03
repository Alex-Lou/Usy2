/** The cat head, around a face of 124 px: round and chubby, two soft ears (pathLength 100). */
const HEAD =
  "M 0 -74 A 82 76 0 0 1 28 -69.4 L 51.8 -92.2 Q 64 -104 67.7 -78.5 L 74.9 -28.9 " +
  "A 82 76 0 1 1 -74.9 -28.9 L -67.7 -78.5 Q -64 -104 -51.8 -92.2 L -28 -69.4 A 82 76 0 0 1 0 -74 Z";

export type NeonState = "ringing" | "yes" | "no";

/**
 * A neon cat head around their face on the call screen (styles/calls.css): blue while it rings,
 * green once answered, red when it did not happen. Keyed by its state, so each one starts afresh.
 */
export function CallNeon({ state }: { state: NeonState }) {
  return (
    <svg key={state} className={`call-neon call-neon--${state}`} viewBox="-110 -122 220 224" aria-hidden="true">
      {["base", "halo", "glow", "core", "tip"].map((layer) => (
        <path key={layer} className={`call-neon-${layer}`} d={HEAD} pathLength={100} />
      ))}
    </svg>
  );
}
