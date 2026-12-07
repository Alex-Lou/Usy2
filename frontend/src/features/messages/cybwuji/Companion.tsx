import { useEffect, useRef, useState } from "react";
import { lessMotion } from "../scene/palette";
import type { Who } from "./codes";
import type { CompanionHandle, CompanionTrips } from "./companion/engine";
import { callMine, cameBack, sendMine, setDoor, startVoyage, useVoyage, visitorGone, VISIT_S, type Side } from "./companion/voyage";
import { useCybwuji } from "./settings";

/**
 * (✦) My companion's place: a layer under the conversation's list (always behind the bubbles, whose
 * tops are its perches), where it lives (companion/engine.ts, and only its own body loaded). Nothing
 * at all, not even its code, when I have none (Options › Expression), when the Cybwuji are off, or
 * when {@code hidden} (the sandbox, a pause, a call).
 * « Pip en voyage » (companion/voyage.ts): thrown hard through the edge toward her, it goes to her
 * phone (a little mark at that edge says where it is and calls it back); hers can come here too, even
 * when I have none. {@code me}, {@code partner}: our accounts (which side she is on).
 */
export function CybwujiCompanion({ hidden, me, partner, partnerName }: { hidden: boolean; me?: number; partner?: number; partnerName: string }) {
  const s = useCybwuji();
  const able = s.enabled && !hidden && !lessMotion();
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
      {own && v.away?.who === own && v.side && <AwayMark side={v.side} since={v.away.since} name={partnerName} />}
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

/** At the edge it went out by: where it is, the time left (a ring that empties); touched, it is called back. */
function AwayMark({ side, since, name }: { side: Side; since: number; name: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  const left = Math.max(0, VISIT_S - Math.floor((now - since) / 1000));
  const turn = left / VISIT_S;
  return (
    <button
      type="button"
      onClick={callMine}
      aria-label={`Ton compagnon est chez ${name}. Le rappeler`}
      className={"msg-field absolute top-1/2 z-[6] flex -translate-y-1/2 items-center gap-2 rounded-full py-1 pl-1 pr-3 text-left animate-pop press " + (side === "left" ? "left-2" : "right-2")}
    >
      <span className="cyb-away-ring grid h-7 w-7 place-items-center rounded-full" style={{ ["--turn" as string]: String(turn) }}>
        <svg viewBox="-8 -8 16 16" className="h-3.5 w-3.5" aria-hidden="true">
          <path className="cyb-away-star" d="M0 -7 L2 -2.2 L6.7 -2.2 L2.9 0.9 L4.3 5.7 L0 2.9 L-4.3 5.7 L-2.9 0.9 L-6.7 -2.2 L-2 -2.2 Z" />
        </svg>
      </span>
      <span className="leading-tight">
        <span className="block text-[11.5px] font-bold">chez {name}</span>
        <span className="block text-[10.5px] text-text-muted">
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")} · rappeler
        </span>
      </span>
    </button>
  );
}
