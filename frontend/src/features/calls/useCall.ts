import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "../../lib/api/client";
import { holdConnections } from "../../lib/api/ws";
import type { CallSignal, Message } from "../chat/types";
import { clearCallNotifications } from "../notifications/systemNotify";
import { answerCall, callAlive, declineCall, earlySignals, endCall, iceServers, startCall } from "./callApi";
import { nativeCallOver, onBarHangUp, reportCallState, ringHere, setSpeaker as switchSpeaker, stopRingHere, type NativeCallPhase } from "./callBridge";
import { createPeer, type Peer } from "./peer";
import { startTone, stopTone } from "./ringtone";

/** What the call screen shows. */
export type CallPhase = "incoming" | "outgoing" | "connecting" | "active";

const ALIVE_EVERY_MS = 20_000;
/** The connection lost this long (no network, the other phone gone): hang up. Before, « Reconnexion… ». */
const LOST_AFTER_MS = 30_000;
/** Lost a moment (a network change, Wi-Fi to 4G): the caller looks for a new path after this, then again and again. */
const RESTART_AFTER_MS = 2_000;
const RESTART_EVERY_MS = 5_000;
/** Picked up, but no answer yet to the offer sent while it rang (an older app on the other phone): offered again. */
const OFFER_AGAIN_AFTER_MS = 1_500;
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

/** Whether this page is on screen (the app in front). */
function usePageVisible(): boolean {
  const [visible, setVisible] = useState(document.visibilityState === "visible");
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return visible;
}

interface Options {
  messages: Message[];
  myId: number | undefined;
  /** The other one's name, for Android (the ringing, the call's bar). */
  partnerName: string;
  /** What the other phone says (see useConversation). */
  onCallSignal: (listener: (s: CallSignal) => void) => () => void;
  callSignal: (s: CallSignal) => boolean;
}

/**
 * A call from this phone: ringing (the phone's ringtone in MemoChat), picking up, connecting the
 * two phones (the caller offers as soon as it calls; the server keeps that offer, so picking up
 * connects at once), « still here » for the server, and hanging up. A connection lost (a network
 * change) is looked for again for a while (« Reconnexion… ») before hanging up. In MemoChat,
 * Android is told about the call (its bar with « Raccrocher », the microphone kept with another
 * app on screen, earpiece or loudspeaker). `phase` null: no call on this phone (none, or on
 * another device of the same person).
 */
export function useCall({ messages, myId, partnerName, onCallSignal, callSignal }: Options) {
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
  const [reconnecting, setReconnecting] = useState(false);
  /** « Haut-parleur »: on or off; null where the app cannot switch it (a browser, an older MemoChat). */
  const [speaker, setSpeaker] = useState<boolean | null>(null);
  const visible = usePageVisible();
  const peer = useRef<Peer | null>(null);
  const joinedRef = useRef<number | null>(null);
  const waiting = useRef<CallSignal[]>([]); // what came before this phone was ready
  const offered = useRef(false);
  const caller = useRef(false); // this phone called (it offers, and looks for a new path when lost)
  const offerSdp = useRef<string | null>(null); // the caller's offer, to send again if unheard
  const answered = useRef(false); // the caller heard the other phone's answer
  const lastOffer = useRef<string | null>(null); // the one called: the offer already answered
  const lost = useRef<number | null>(null);
  const restartTimer = useRef<number | null>(null);
  const reconnectingRef = useRef(false);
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

  // A call on this phone (ringing, connecting, talking): its connection stays, even with the app out of sight.
  useEffect(() => {
    holdConnections(phase !== null);
    return () => holdConnections(false);
  }, [phase]);

  const send = useCallback((type: CallSignal["type"], data: string) => {
    if (joinedRef.current !== null) callSignal({ callId: joinedRef.current, type, data });
  }, [callSignal]);

  const reset = useCallback(() => {
    peer.current?.close();
    peer.current = null;
    joinedRef.current = null;
    waiting.current = [];
    offered.current = false;
    caller.current = false;
    offerSdp.current = null;
    answered.current = false;
    lastOffer.current = null;
    if (lost.current !== null) window.clearTimeout(lost.current);
    lost.current = null;
    if (restartTimer.current !== null) window.clearTimeout(restartTimer.current);
    restartTimer.current = null;
    reconnectingRef.current = false;
    setReconnecting(false);
    setSpeaker(null);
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

  /** The caller, connection lost: a new offer to find a new path, again every few seconds until connected. */
  const restart = useCallback(() => {
    if (restartTimer.current !== null) window.clearTimeout(restartTimer.current);
    restartTimer.current = null;
    const p = peer.current;
    if (!p || !caller.current || !reconnectingRef.current) return;
    void p.restart().then((offer) => {
      offerSdp.current = offer;
      answered.current = false;
      send("offer", offer);
    }).catch(() => {});
    restartTimer.current = window.setTimeout(restart, RESTART_EVERY_MS);
  }, [send]);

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
          if (restartTimer.current !== null) window.clearTimeout(restartTimer.current);
          restartTimer.current = null;
          reconnectingRef.current = false;
          setReconnecting(false);
          setSince((s) => s ?? Date.now());
        } else if (state === "disconnected" || state === "failed") {
          // Not hung up at once: a network change is looked through first (« Reconnexion… »).
          reconnectingRef.current = true;
          setReconnecting(true);
          if (lost.current === null) lost.current = window.setTimeout(hangUp, LOST_AFTER_MS);
          if (caller.current && restartTimer.current === null) {
            restartTimer.current = window.setTimeout(restart, state === "failed" ? 0 : RESTART_AFTER_MS);
          }
        }
      },
    });
    peer.current = created;
    setStreams({ local: created.local, remote: created.remote });
    setCameraOn(video);
    return created;
  }, [hangUp, send, restart]);

  const handle = useCallback(async (s: CallSignal) => {
    const p = peer.current;
    if (!p) return void waiting.current.push(s);
    if (s.type === "offer") {
      if (s.data === lastOffer.current) return; // the same offer heard twice (kept by the server, and live)
      lastOffer.current = s.data;
      send("answer", await p.answer(s.data));
    } else if (s.type === "answer") {
      answered.current = true;
      await p.accept(s.data);
    } else if (s.type === "ice") await p.addIce(s.data);
    else if (s.type === "camera") setRemoteCamera(s.data === "on");
  }, [send]);

  // The other phone's words for this call (never one's own).
  useEffect(() => onCallSignal((s) => {
    if (s.from === myId || s.callId !== joinedRef.current) return;
    void handle(s).catch(hangUp);
  }), [onCallSignal, handle, hangUp, myId]);

  // Picked up: the offer sent while it rang is answered at once. If not (it was not made, or an
  // older app on the other phone did not hear it), the caller offers (again) now.
  useEffect(() => {
    if (!inCall || !mine || call?.callState !== "ongoing" || !peer.current) return;
    if (!offered.current) {
      offered.current = true;
      void peer.current.offer().then((offer) => {
        offerSdp.current = offer;
        send("offer", offer);
      }).catch(hangUp);
      return;
    }
    const timer = window.setTimeout(() => {
      if (!answered.current && offerSdp.current) send("offer", offerSdp.current);
    }, OFFER_AGAIN_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [inCall, mine, call?.callState, send, hangUp]);

  // Back online while looking for a new path: at once.
  useEffect(() => {
    const online = () => {
      if (reconnectingRef.current) restart();
    };
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, [restart]);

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

  // Coming in: the phone's ringtone (MemoChat), else a tone of the page's own. While the app is
  // away, Android's notification rings (it takes over by itself); back on screen, here again.
  const incomingId = phase === "incoming" && call ? call.id : null;
  const incomingVideo = !!call?.callVideo;
  const toneFor = useRef<number | null>(null);
  useEffect(() => {
    if (!incomingId || !visible) return;
    let cancelled = false;
    void ringHere(incomingId, partnerName, incomingVideo).then((native) => {
      if (!native && !cancelled && toneFor.current !== incomingId) {
        toneFor.current = incomingId;
        startTone("incoming");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [incomingId, visible, partnerName, incomingVideo]);
  useEffect(() => {
    if (!incomingId) return;
    return () => {
      toneFor.current = null;
      stopTone();
      void stopRingHere();
    };
  }, [incomingId]);
  // Ringing on the other side: the « tuuut ».
  useEffect(() => {
    if (phase !== "outgoing") return;
    startTone("ringback");
    return stopTone;
  }, [phase]);

  // The call on this phone, told to Android (MemoChat): its bar, the microphone kept in the background.
  const nativePhase: NativeCallPhase | null = phase === "outgoing" ? "outgoing"
    : phase === "connecting" || phase === "active" ? (reconnecting ? "reconnecting" : phase)
    : null;
  const told = useRef(false);
  useEffect(() => {
    if (nativePhase && call) {
      told.current = true;
      void reportCallState(call.id, partnerName, nativePhase, !!call.callVideo, since);
    } else if (told.current) {
      told.current = false;
      void nativeCallOver();
    }
  }, [nativePhase, call?.id, call?.callVideo, partnerName, since]);
  // « Haut-parleur »: a video call starts on it, a voice call at the ear (where the app can switch).
  const speakerSet = useRef<number | null>(null);
  useEffect(() => {
    if ((phase !== "connecting" && phase !== "active") || !call || speakerSet.current === call.id) return;
    speakerSet.current = call.id;
    void switchSpeaker(!!call.callVideo).then(setSpeaker);
  }, [phase, call]);
  // « Raccrocher » in Android's call bar.
  const hangUpRef = useRef(hangUp);
  hangUpRef.current = hangUp;
  const currentId = joined ?? call?.id ?? null;
  const currentIdRef = useRef(currentId);
  currentIdRef.current = currentId;
  useEffect(() => onBarHangUp((id) => {
    if (id === currentIdRef.current) hangUpRef.current();
  }), []);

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
      caller.current = true;
      const created = await prepare(video);
      const made = await startCall(video);
      joinedRef.current = made.id;
      setStarted(made);
      setJoined(made.id);
      // The offer at once, while it rings: the server keeps it for the other phone.
      offered.current = true;
      const offer = await created.offer();
      offerSdp.current = offer;
      send("offer", offer);
    } catch (e) {
      reset();
      setError(reason(e));
    }
  }, [call, prepare, reset, send]);

  const accept = useCallback(async () => {
    if (!call) return;
    try {
      caller.current = false;
      joinedRef.current = call.id;
      setRemoteCamera(!!call.callVideo);
      stopTone();
      void stopRingHere();
      await prepare(!!call.callVideo);
      await answerCall(call.id);
      setJoined(call.id);
      // What the caller said while it rang (kept by the server), then what came since.
      const early = await earlySignals(call.id).catch(() => [] as CallSignal[]);
      for (const s of [...early, ...waiting.current.splice(0)]) await handle(s);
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

  const toggleSpeaker = useCallback(() => {
    if (speaker === null) return;
    void switchSpeaker(!speaker).then((on) => on !== null && setSpeaker(on));
  }, [speaker]);

  const flipCamera = useCallback(() => {
    void peer.current?.flipCamera().then(() => setFacing((f) => (f === "user" ? "environment" : "user"))).catch(() => {});
  }, []);

  return {
    phase, call, streams, muted, cameraOn, remoteCamera, facing, since, error, over, reconnecting, speaker,
    clearError: () => setError(null),
    start, accept, decline, hangUp, toggleMute, toggleCamera, flipCamera, toggleSpeaker,
  };
}
