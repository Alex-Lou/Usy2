import { useSyncExternalStore } from "react";
import { apiRequest } from "../../../../lib/api/client";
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
/** How one goes to the other: thrown there, or by itself (a visit). */
export type Trip = "toss" | "visit";
interface PetMove {
  type: Kind;
  mode?: Trip | null;
  who?: Who | null;
  y?: number | null;
  open?: boolean | null;
  from?: number | null;
}

/** How long a visit lasts, and the margin before mine comes back on its own. */
export const VISIT_S = 120;
const MARGIN_S = 10, CAUGHT_MS = 2500;
/** A visit by itself lasts a little less; they come rarely (every 20 to 40 minutes of conversation open). */
const VISIT_BY_ITSELF_S = 80, EVERY_MIN_S = 20 * 60, EVERY_MAX_S = 40 * 60;
const WHO: Who[] = ["bulle", "mochi", "pip", "luna", "nuage"]; // (Miko is no longer a companion)

export interface Voyage {
  /** Where the other phone is (null: not known yet). */
  side: Side | null;
  /** Her door is open now. */
  theirDoor: boolean;
  /** Mine is over there since (ms). */
  away: { who: Who; since: number; trip: Trip } | null;
  /** Hers is here (thrown, or come by itself; `local`: only on my phone, she is not there); `leaving`: its time is over, or she called it back. */
  visitor: { who: Who; y: number; since: number; leaving: boolean; trip: Trip; local: boolean } | null;
  /** Mine comes back (by my edge): at what height, and why (her door was shut: « toc toc »), the way it went. */
  coming: { who: Who; y: number; how: "home" | "shut"; trip: Trip } | null;
  /** Mine wants to go and see her (a visit by itself): counts up each time. */
  wantVisit: number;
}

let state: Voyage = { side: null, theirDoor: false, away: null, visitor: null, coming: null, wantVisit: 0 };
/** My companion (told to her with my door), and hers as last told (kept on this phone, for her visits while she is away). */
let mine: Who | null = null;
let theirs: Who | null = null;
let me: number | null = null;
let myDoor = false;
/** The conversation can welcome one (setDoor); the door is open only while the app is also in sight. */
let wanted = false;
const timers = { caught: 0, back: 0, visit: 0, next: 0 };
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
  set({ away: null, coming: { who: a.who, y, how, trip: a.trip } });
}

function receive(m: PetMove) {
  if (!m || m.from == null || m.from === me) return; // (mine, coming back to me)
  const who = m.who && WHO.includes(m.who) ? m.who : null;
  switch (m.type) {
    case "door": {
      const open = !!m.open, was = state.theirDoor;
      if (open && who && who !== theirs) remember(who);
      set({ theirDoor: open });
      if (open && !was && myDoor) send({ type: "door", open: true, who: mine }); // she just came: she learns mine
      if (!open) {
        back("home"); // she left while mine was there: it comes home
        if (state.visitor) set({ visitor: { ...state.visitor, leaving: true } }); // and hers goes back
      }
      break;
    }
    case "go":
      if (!myDoor || state.visitor || !who) return; // (not here, or one already: hers comes back to her)
      send({ type: "caught", who });
      welcome(who, typeof m.y === "number" ? Math.min(1, Math.max(0, m.y)) : 0.5, m.mode === "visit" ? "visit" : "toss", false);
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

/** Hers here (from her phone, or only on mine); it goes home after its time. */
function welcome(who: Who, y: number, trip: Trip, local: boolean) {
  set({ visitor: { who, y, since: Date.now(), leaving: false, trip, local } });
  clear("visit");
  timers.visit = window.setTimeout(() => state.visitor && set({ visitor: { ...state.visitor, leaving: true } }), (trip === "visit" ? VISIT_BY_ITSELF_S : VISIT_S) * 1000);
}
const theirsKey = () => `memocat.cybTheirs.${me ?? "anon"}`;
function remember(who: Who) {
  theirs = who;
  try {
    localStorage.setItem(theirsKey(), who);
  } catch {
    /* (private browsing: known again next time she is here) */
  }
}
/** Now and then (rarely), one goes to see the other by itself: mine to her if she is here, else hers comes to me (only on my phone). */
function planVisit() {
  clear("next");
  timers.next = window.setTimeout(visitNow, (EVERY_MIN_S + Math.random() * (EVERY_MAX_S - EVERY_MIN_S)) * 1000);
}
/** A visit by itself, now (also for trying it). */
export function visitNow(): void {
  planVisit();
  if (!myDoor || state.visitor || state.away) return;
  if (state.theirDoor && mine) set({ wantVisit: state.wantVisit + 1 }); // mine goes (its engine walks it out, then sendMine)
  else if (!state.theirDoor && theirs) welcome(theirs, 0.3 + Math.random() * 0.4, "visit", true);
}

/** Listens for the other phone (while the conversation is there). */
export function startVoyage(myId: number, partnerId: number): () => void {
  me = myId;
  try {
    const t = localStorage.getItem(theirsKey()) as Who | null;
    theirs = t && WHO.includes(t) ? t : null;
  } catch {
    theirs = null;
  }
  // Hers as chosen (the server says it), so it can come by even when we were never here together.
  apiRequest<{ companion: string }>("/api/me/cybwuji/partner-companion")
    .then((r) => {
      const who = r.companion as Who;
      if (WHO.includes(who)) remember(who);
    })
    .catch(() => {}); // (offline: the one last told stays)
  set({ side: myId < partnerId ? "left" : "right" });
  const stopListening = listen<PetMove>("/topic/companion-trip", receive);
  const stopStatus = onLiveStatus((connected) => {
    if (connected && myDoor) send({ type: "door", open: true, who: mine }); // back online: she learns it again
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
    clear("next");
  };
}

/** This phone can welcome a visitor (or no longer: one here goes home); `who`: my companion, told to her. */
export function setDoor(open: boolean, who: Who | null = mine): void {
  wanted = open;
  mine = who;
  door(open && document.visibilityState === "visible");
}
function door(open: boolean) {
  if (open === myDoor) return;
  myDoor = open;
  if (!open) visitorGone(0.5);
  send({ type: "door", open, who: mine });
  if (open) planVisit();
  else clear("next");
}

/** Mine went out by my edge, toward her (thrown, or by itself). */
export function sendMine(who: Who, y: number, trip: Trip = "toss"): void {
  send({ type: "go", who, y, mode: trip });
  set({ away: { who, since: Date.now(), trip }, coming: null });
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
  if (!v.local) send({ type: "home", who: v.who, y });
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
