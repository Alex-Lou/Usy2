import { useSyncExternalStore } from "react";
import { listen, onLiveStatus, publishLive } from "../../../../lib/api/live";
import type { Who } from "../codes";

/*
 * (✦) « Pip en voyage »: my companion thrown hard through the edge of my screen arrives on hers by
 * the other edge (the validated mock-up, docs/maquettes/pip-voyage), lives there two minutes, then
 * comes back by itself; she can throw it back, I can call it back. Hers can come to me the same way.
 *
 * Over the live connection (/app/companion.trip → /topic/companion-trip, the server only passes it on, never keeps it):
 *  - door   this phone can welcome a visitor now (the conversation open, the Cybwuji on, motion
 *           allowed), or no longer; answered once when it opens, so each knows the other's;
 *  - go     mine leaves toward her (who, at what height); she answers caught, or it comes back;
 *  - home   hers goes back to her (thrown back, its time over, the conversation closed);
 *  - call   I call mine back.
 * My phone stays the master of mine: it knows it is away, and takes it back by itself after its
 * time (plus a little), whatever happens over there. Sides: the first account sees the other one on
 * its left, the second on its right (as two phones side by side).
 */

export type Side = "left" | "right";
type Kind = "door" | "go" | "caught" | "home" | "call";
interface PetMove {
  type: Kind;
  who?: Who | null;
  y?: number | null;
  open?: boolean | null;
  from?: number | null;
}

/** How long a visit lasts, and the margin before mine comes back on its own. */
export const VISIT_S = 120;
const MARGIN_S = 10, CAUGHT_MS = 2500;
const WHO: Who[] = ["bulle", "mochi", "pip", "luna", "nuage"]; // (Miko is no longer a companion)

export interface Voyage {
  /** Where the other phone is (null: not known yet). */
  side: Side | null;
  /** Her door is open now. */
  theirDoor: boolean;
  /** Mine is over there since (ms). */
  away: { who: Who; since: number } | null;
  /** Hers is here; `leaving`: its time is over, or she called it back. */
  visitor: { who: Who; y: number; since: number; leaving: boolean } | null;
  /** Mine comes back (by my edge): at what height, and why (her door was shut: « toc toc »). */
  coming: { who: Who; y: number; how: "home" | "shut" } | null;
}

let state: Voyage = { side: null, theirDoor: false, away: null, visitor: null, coming: null };
let me: number | null = null;
let myDoor = false;
/** The conversation can welcome one (setDoor); the door is open only while the app is also in sight. */
let wanted = false;
const timers = { caught: 0, back: 0, visit: 0 };
const listeners = new Set<() => void>();
const set = (patch: Partial<Voyage>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
const send = (m: PetMove) => publishLive("/app/companion.trip", m);
const clear = (k: keyof typeof timers) => {
  window.clearTimeout(timers[k]);
  timers[k] = 0;
};

/** Mine comes back (by itself, sent home, or the door was shut). */
function back(how: "home" | "shut", y = 0.5) {
  const a = state.away;
  if (!a) return;
  clear("caught");
  clear("back");
  set({ away: null, coming: { who: a.who, y, how } });
}

function receive(m: PetMove) {
  if (!m || m.from == null || m.from === me) return; // (mine, coming back to me)
  const who = m.who && WHO.includes(m.who) ? m.who : null;
  switch (m.type) {
    case "door": {
      const open = !!m.open, was = state.theirDoor;
      set({ theirDoor: open });
      if (open && !was && myDoor) send({ type: "door", open: true }); // she just came: she learns mine
      if (!open) {
        back("home"); // she left while mine was there: it comes home
        if (state.visitor) set({ visitor: { ...state.visitor, leaving: true } }); // and hers goes back
      }
      break;
    }
    case "go":
      if (!myDoor || state.visitor || !who) return; // (not here, or one already: hers comes back to her)
      send({ type: "caught", who });
      set({ visitor: { who, y: typeof m.y === "number" ? Math.min(1, Math.max(0, m.y)) : 0.5, since: Date.now(), leaving: false } });
      clear("visit");
      timers.visit = window.setTimeout(() => state.visitor && set({ visitor: { ...state.visitor, leaving: true } }), VISIT_S * 1000);
      break;
    case "caught":
      clear("caught");
      break;
    case "home":
      if (state.away && who === state.away.who) back("home", typeof m.y === "number" ? m.y : 0.5);
      break;
    case "call":
      if (state.visitor) set({ visitor: { ...state.visitor, leaving: true } });
      break;
  }
}

/** Listens for the other phone (while the conversation is there). */
export function startVoyage(myId: number, partnerId: number): () => void {
  me = myId;
  set({ side: myId < partnerId ? "left" : "right" });
  const stopListening = listen<PetMove>("/topic/companion-trip", receive);
  const stopStatus = onLiveStatus((connected) => {
    if (connected && myDoor) send({ type: "door", open: true }); // back online: she learns it again
    if (!connected) set({ theirDoor: false });
  });
  // The app put away or closed: the door shuts (hers goes home now, not in two minutes); back: it opens.
  const sight = () => door(wanted && document.visibilityState === "visible");
  const hide = () => door(false);
  document.addEventListener("visibilitychange", sight);
  window.addEventListener("pagehide", hide);
  return () => {
    stopListening();
    stopStatus();
    window.removeEventListener("pagehide", hide);
    document.removeEventListener("visibilitychange", sight);
  };
}

/** This phone can welcome a visitor (or no longer: one here goes home). */
export function setDoor(open: boolean): void {
  wanted = open;
  door(open && document.visibilityState === "visible");
}
function door(open: boolean) {
  if (open === myDoor) return;
  myDoor = open;
  if (!open) visitorGone(0.5);
  send({ type: "door", open });
}

/** Mine went out by my edge, toward her. */
export function sendMine(who: Who, y: number): void {
  send({ type: "go", who, y });
  set({ away: { who, since: Date.now() }, coming: null });
  clear("caught");
  timers.caught = window.setTimeout(() => back("shut", y), CAUGHT_MS); // not caught: her door was shut after all
  clear("back");
  timers.back = window.setTimeout(() => back("home", 0.5), (VISIT_S + MARGIN_S) * 1000); // mine, whatever happens there
}

/** I call mine back. */
export function callMine(): void {
  if (state.away) send({ type: "call", who: state.away.who });
}

/** Hers left (out by my edge toward her, or the conversation closed): it goes home. */
export function visitorGone(y: number): void {
  const v = state.visitor;
  if (!v) return;
  clear("visit");
  send({ type: "home", who: v.who, y });
  set({ visitor: null });
}

/** Mine is back on my screen (its coming in started). */
export function cameBack(): void {
  if (state.coming) set({ coming: null });
}

export function useVoyage(): Voyage {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => state,
  );
}
