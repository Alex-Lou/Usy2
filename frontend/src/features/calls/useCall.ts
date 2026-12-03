import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "../../lib/api/client";
import type { CallSignal, Message } from "../chat/types";
import { clearCallNotifications } from "../notifications/systemNotify";
import { answerCall, callAlive, declineCall, endCall, iceServers, startCall } from "./callApi";
import { createPeer, type Peer } from "./peer";
import { startTone, stopTone } from "./ringtone";

/** What the call screen shows. */
export type CallPhase = "incoming" | "outgoing" | "connecting" | "active";

const ALIVE_EVERY_MS = 20_000;
/** The connection lost this long (no network, the other phone gone): hang up. */
const LOST_AFTER_MS = 12_000;
/** A call that did not happen stays on screen this long, in red (see CallScreen). */
const OVER_FOR_MS = 2000;

/**
 * Why a call stopped before anyone answered, as said on this phone (null: it was answered, or
 * taken on another device). `cancelledHere`: this phone hung up while it rang.
 */
export function overText(finalState: Message["callState"] | undefined, mine: boolean, cancelledHere: boolean): string | null {
  if (cancelledHere) return "Appel annulé";
  if (finalState === "declined") return "Appel refusé";
  if (finalState === "missed") return mine ? "Pas de réponse" : "Appel manqué";
  return null;
}

/**
 * The conversation's call, if one is ringing or going on: the newest call message (the calls
 * are messages, so the screen follows them live like the rest of the conversation).
 */
export function activeCall(messages: Message[]): Message | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.kind === "call") return m.callState === "ringing" || m.callState === "ongoing" ? m : null;
  }
  return null;
}

/** Why it could not start (shown in the conversation). */
function reason(e: unknown): string {
  if (e instanceof ApiError && e.message) return e.message;
  if (e instanceof DOMException && e.name === "NotAllowedError") return "Autorise le micro (et la caméra) pour appeler.";
  if (e instanceof DOMException && e.name === "NotFoundError") return "Pas de micro ni de caméra trouvés.";
  return "L'appel n'a pas pu se faire, réessaie.";
}

interface Options {
  messages: Message[];
  myId: number | undefined;
  /** What the other phone says (see useConversation). */
  onCallSignal: (listener: (s: CallSignal) => void) => () => void;
  callSignal: (s: CallSignal) => boolean;
}

/**
 * A call from this phone: ringing (the sounds), picking up, connecting the two phones (the
 * caller offers once the other one picked up), « still here » for the server, and hanging up,
 * also when the connection is lost. `phase` null: no call on this phone (none, or on another
 * device of the same person).
 */
export function useCall({ messages, myId, onCallSignal, callSignal }: Options) {
  const [joined, setJoined] = useState<number | null>(null); // the call this phone started or picked up
  const [started, setStarted] = useState<Message | null>(null); // the server's answer, until it reaches the conversation
  const known = joined === null ? undefined : messages.find((m) => m.id === joined);
  const call = activeCall(messages) ?? (started && !known ? started : null);
  const [streams, setStreams] = useState<{ local: MediaStream; remote: MediaStream } | null>(null);
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [remoteCamera, setRemoteCamera] = useState(false);
  const [facing, setFacing] = useState<"user" | "environment">("user"); // my camera: front or back
  const [since, setSince] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const peer = useRef<Peer | null>(null);
  const joinedRef = useRef<number | null>(null);
  const waiting = useRef<CallSignal[]>([]); // what came before this phone was ready
  const offered = useRef(false);
  const lost = useRef<number | null>(null);
  // The call on this phone's screen until it stops: answered (or connecting) or not, hung up here.
  const ringing = useRef<{ call: Message; answered: boolean; cancelled: boolean } | null>(null);
  const [over, setOver] = useState<{ call: Message; text: string } | null>(null);

  const mine = !!call && call.sender.id === myId;
  const inCall = !!call && joined === call.id;
  const phase: CallPhase | null = !call
    ? null
    : call.callState === "ringing"
      ? mine ? (inCall ? "outgoing" : null) : "incoming"
      : inCall ? (since ? "active" : "connecting") : null;

  const send = useCallback((type: CallSignal["type"], data: string) => {
    if (joinedRef.current !== null) callSignal({ callId: joinedRef.current, type, data });
  }, [callSignal]);

  const reset = useCallback(() => {
    peer.current?.close();
    peer.current = null;
    joinedRef.current = null;
    waiting.current = [];
    offered.current = false;
    if (lost.current !== null) window.clearTimeout(lost.current);
    lost.current = null;
    setJoined(null);
    setStarted(null);
    setStreams(null);
    setMuted(false);
    setCameraOn(false);
    setRemoteCamera(false);
    setFacing("user");
    setSince(null);
    void clearCallNotifications();
  }, []);

  const hangUp = useCallback(() => {
    const id = joinedRef.current ?? call?.id;
    if (ringing.current && !ringing.current.answered) ringing.current.cancelled = true;
    reset();
    if (id) void endCall(id).catch(() => {});
  }, [call?.id, reset]);

  /** Microphone (and camera) first: Android asks here, before anything rings. */
  const prepare = useCallback(async (video: boolean) => {
    const created = await createPeer({
      iceServers: await iceServers().catch(() => []),
      video,
      onIce: (candidate) => send("ice", candidate),
      onState: (state) => {
        if (state === "connected") {
          if (lost.current !== null) window.clearTimeout(lost.current);
          lost.current = null;
          setSince((s) => s ?? Date.now());
        } else if (state === "failed") {
          hangUp();
        } else if (state === "disconnected" && lost.current === null) {
          lost.current = window.setTimeout(hangUp, LOST_AFTER_MS);
        }
      },
    });
    peer.current = created;
    setStreams({ local: created.local, remote: created.remote });
    setCameraOn(video);
    return created;
  }, [hangUp, send]);

  const handle = useCallback(async (s: CallSignal) => {
    const p = peer.current;
    if (!p) return void waiting.current.push(s);
    if (s.type === "offer") send("answer", await p.answer(s.data));
    else if (s.type === "answer") await p.accept(s.data);
    else if (s.type === "ice") await p.addIce(s.data);
    else if (s.type === "camera") setRemoteCamera(s.data === "on");
  }, [send]);

  // The other phone's words for this call (never one's own).
  useEffect(() => onCallSignal((s) => {
    if (s.from === myId || s.callId !== joinedRef.current) return;
    void handle(s).catch(hangUp);
  }), [onCallSignal, handle, hangUp, myId]);

  // Picked up: the caller offers.
  useEffect(() => {
    if (!inCall || !mine || call?.callState !== "ongoing" || offered.current || !peer.current) return;
    offered.current = true;
    void peer.current.offer().then((offer) => send("offer", offer)).catch(hangUp);
  }, [inCall, mine, call?.callState, send, hangUp]);

  // The call is over (hung up, declined, missed): this phone lets go.
  useEffect(() => {
    if (known && known.callState !== "ringing" && known.callState !== "ongoing") reset();
  }, [known, reset]);

  // A call that stops before anyone answered (declined, no answer, cancelled) stays a moment in red.
  useEffect(() => {
    if (phase && call) {
      if (ringing.current?.call.id !== call.id) ringing.current = { call, answered: false, cancelled: false };
      if (phase === "connecting" || phase === "active") ringing.current.answered = true;
      return;
    }
    const last = ringing.current;
    ringing.current = null;
    if (!last || last.answered) return;
    const final = messages.find((m) => m.id === last.call.id);
    const text = overText(final?.callState, last.call.sender.id === myId, last.cancelled);
    if (text) setOver({ call: final ?? last.call, text });
  }, [phase, call, messages, myId]);
  useEffect(() => {
    if (!over) return;
    const timer = window.setTimeout(() => setOver(null), OVER_FOR_MS);
    return () => window.clearTimeout(timer);
  }, [over]);
  // A new call takes the screen at once.
  useEffect(() => {
    if (phase) setOver(null);
  }, [phase]);

  // The sounds while it rings.
  useEffect(() => {
    if (phase === "incoming") startTone("incoming");
    else if (phase === "outgoing") startTone("ringback");
    else stopTone();
    return stopTone;
  }, [phase]);

  // « Still here » while the call goes on; each one's camera once connected.
  useEffect(() => {
    if (!inCall || call?.callState !== "ongoing") return;
    const id = call.id;
    void callAlive(id).catch(() => {});
    const timer = window.setInterval(() => void callAlive(id).catch(() => {}), ALIVE_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [inCall, call?.callState, call?.id]);
  useEffect(() => {
    if (since) send("camera", cameraOn ? "on" : "off");
  }, [since, cameraOn, send]);

  const start = useCallback(async (video: boolean) => {
    if (call) return;
    setError(null);
    try {
      await prepare(video);
      const created = await startCall(video);
      joinedRef.current = created.id;
      setStarted(created);
      setJoined(created.id);
    } catch (e) {
      reset();
      setError(reason(e));
    }
  }, [call, prepare, reset]);

  const accept = useCallback(async () => {
    if (!call) return;
    try {
      joinedRef.current = call.id;
      setRemoteCamera(!!call.callVideo);
      await prepare(!!call.callVideo);
      await answerCall(call.id);
      setJoined(call.id);
      for (const s of waiting.current.splice(0)) await handle(s);
    } catch (e) {
      reset();
      setError(reason(e));
    }
  }, [call, prepare, handle, reset]);

  const decline = useCallback(() => {
    if (call) void declineCall(call.id).catch(() => {});
  }, [call]);

  const toggleMute = useCallback(() => {
    setMuted((m) => {
      peer.current?.setMuted(!m);
      return !m;
    });
  }, []);

  const toggleCamera = useCallback(async () => {
    if (peer.current) setCameraOn(await peer.current.setCamera(!cameraOn));
  }, [cameraOn]);

  const flipCamera = useCallback(() => {
    void peer.current?.flipCamera().then(() => setFacing((f) => (f === "user" ? "environment" : "user"))).catch(() => {});
  }, []);

  return {
    phase, call, streams, muted, cameraOn, remoteCamera, facing, since, error, over,
    clearError: () => setError(null),
    start, accept, decline, hangUp, toggleMute, toggleCamera, flipCamera,
  };
}
