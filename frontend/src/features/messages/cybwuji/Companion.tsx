import { useEffect, useRef } from "react";
import { lessMotion } from "../scene/palette";
import type { Who } from "./codes";
import type { CompanionHandle, CompanionTrips } from "./companion/engine";
import { cameBack, sendMine, setDoor, startVoyage, useVoyage, visitorGone } from "./companion/voyage";
import { cybwujiOn, useCybwuji } from "./settings";

/**
 * (✦) My companion's place: a layer under the conversation's list (always behind the bubbles, whose
 * tops are its perches), where it lives (companion/engine.ts, and only its own body loaded). Nothing
 * at all, not even its code, when I have none (Options › Expression), when the Cybwuji are off, or
 * when {@code hidden} (the sandbox, a pause, a call).
 * « Pip en voyage » (companion/voyage.ts): thrown hard through the edge toward her, it goes to her
 * phone (nothing over the messages while it is away: it comes back by itself); hers can come here too, even
 * when I have none. {@code me}, {@code partner}: our accounts (which side she is on).
 */
export function CybwujiCompanion({ hidden, me, partner, partnerName }: { hidden: boolean; me?: number; partner?: number; partnerName: string }) {
  const s = useCybwuji();
  const able = s.companionAllowed && cybwujiOn(s) && !hidden && !lessMotion();
  const v = useVoyage();
  const own = able && s.companion !== "none" ? s.companion : null;
  const mineHere = own && !(v.away && v.away.who === own) ? own : null;
  const visitor = able ? v.visitor : null;
  const theme = s.colours === "theme";
  const ref = useRef<HTMLDivElement>(null);
  // What the engines read each time (not a reason to start them again).
  const live = useRef({ v, partnerName });
  live.current = { v, partnerName };

  useEffect(() => (me && partner ? startVoyage(me, partner) : undefined), [me, partner]);
  useEffect(() => {
    setDoor(able, own);
    return () => setDoor(false); // (the conversation closed: hers goes home)
  }, [able, own]);

  // Mine (unless it is over there): coming back in by my edge when it returns.
  const mineHandle = useRef<CompanionHandle | null>(null);
  useEffect(() => {
    const layer = ref.current;
    if (!mineHere || !layer) return;
    const side = live.current.v.side, coming = live.current.v.coming;
    const trips: CompanionTrips = {
      edge: () => (live.current.v.side ? { side: live.current.v.side, open: live.current.v.theirDoor } : null),
      onLeave: (y, trip) => sendMine(mineHere, y, trip),
      enter: coming && coming.who === mineHere && side
        ? { side, y: coming.y, hello: coming.how === "shut" ? "toc toc…" : "me revoilà", how: coming.how === "shut" ? "shut" : coming.trip === "visit" ? "visit" : "home" }
        : undefined,
    };
    cameBack();
    return run(layer, mineHere, trips, (h) => (mineHandle.current = h));
  }, [mineHere]);
  // Now and then, by itself, mine goes to see her (voyage.ts decides when; rarely).
  useEffect(() => {
    if (v.wantVisit) mineHandle.current?.visit();
  }, [v.wantVisit]);

  // Hers, visiting: in by her edge, out by it when it goes home.
  const handle = useRef<CompanionHandle | null>(null);
  const visitKey = visitor ? `${visitor.who}|${visitor.since}` : null;
  useEffect(() => {
    const layer = ref.current, vis = live.current.v.visitor, side = live.current.v.side;
    if (!visitKey || !layer || !vis || !side) return;
    return run(
      layer,
      vis.who,
      { edge: () => ({ side, open: true }), onLeave: (y) => visitorGone(y), enter: { side, y: vis.y, hello: vis.trip === "visit" ? "coucou !" : "aïe…", how: vis.trip }, guest: true },
      (h) => (handle.current = h),
    );
  }, [visitKey]);
  useEffect(() => {
    if (visitor?.leaving) handle.current?.leave();
  }, [visitor?.leaving]);

  if (!own && !visitor) return null;
  return (
    <>
      <div ref={ref} data-who={own ?? visitor?.who} className={"cyb-pet-layer pointer-events-none absolute inset-0 -z-[1] overflow-hidden" + (theme ? " cyb-host--theme" : "")} aria-hidden="true" />
    </>
  );
}

/** Starts one (its body loaded first); gives back the way to stop it. */
function run(layer: HTMLElement, who: Who, trips: CompanionTrips, got?: (h: CompanionHandle | null) => void): () => void {
  let alive = true;
  let pet: CompanionHandle | null = null;
  import("./companion/engine")
    .then(({ startCompanion }) => startCompanion(layer, who, trips))
    .then((p) => {
      if (alive) {
        pet = p;
        got?.(p);
      } else p.stop();
    })
    .catch(() => {}); // not fetched (offline): no companion this time, nothing else changes
  return () => {
    alive = false;
    pet?.stop();
    got?.(null);
  };
}
