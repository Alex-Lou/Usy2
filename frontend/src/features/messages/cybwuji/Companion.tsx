import { useEffect, useRef } from "react";
import { loadCybwuji } from "./Cybwuji";
import { useCybwuji } from "./settings";

/**
 * (✦) My companion's place: a layer over the conversation (under what opens over it), where it
 * lives (companion.ts). Nothing at all, not even its code, when I have none (Options › Expression),
 * when the Cybwuji are off, or when {@code hidden} (the sandbox, a pause, a call).
 */
export function CybwujiCompanion({ hidden }: { hidden: boolean }) {
  const s = useCybwuji();
  const who = s.enabled && s.companion !== "none" && !hidden ? s.companion : null;
  const theme = s.colours === "theme";
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const layer = ref.current;
    if (!who || !layer) return;
    let alive = true;
    let pet: { stop(): void } | null = null;
    Promise.all([loadCybwuji(), import("./companion")])
      .then(([d, { Pet }]) => {
        if (alive) pet = new Pet(d, layer, who, theme);
      })
      .catch(() => {}); // not fetched (offline): no companion this time, nothing else changes
    return () => {
      alive = false;
      pet?.stop();
    };
  }, [who, theme]);
  if (!who) return null;
  return <div ref={ref} className="cyb-pet-layer pointer-events-none absolute inset-0 z-[4] overflow-hidden" aria-hidden="true" />;
}
