import { useEffect, useRef } from "react";
import { useCybwuji } from "./settings";

/**
 * (✦) My companion's place: a layer under the conversation's list (always behind the bubbles, whose
 * tops are its perches), where it lives (companion/engine.ts, and only its own body loaded). Nothing
 * at all, not even its code, when I have none (Options › Expression), when the Cybwuji are off, or
 * when {@code hidden} (the sandbox, a pause, a call).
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
    import("./companion/engine")
      .then(({ startCompanion }) => startCompanion(layer, who))
      .then((p) => {
        if (alive) pet = p;
        else p.stop();
      })
      .catch(() => {}); // not fetched (offline): no companion this time, nothing else changes
    return () => {
      alive = false;
      pet?.stop();
    };
  }, [who]);
  if (!who) return null;
  return <div ref={ref} data-who={who} className={"cyb-pet-layer pointer-events-none absolute inset-0 -z-[1] overflow-hidden" + (theme ? " cyb-host--theme" : "")} aria-hidden="true" />;
}
