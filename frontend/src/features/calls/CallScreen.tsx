import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Avatar } from "../../components/ui/Avatar";
import { usePageVisible } from "../../hooks/usePageVisible";
import type { Profile } from "../profile/types";
import { MsgIcon } from "../messages/icons";
import { setCallShown } from "../messages/systemBars";
import { GlassButton, PawButton } from "./CallButtons";
import { CallNeon } from "./CallNeon";
import type { useCall } from "./useCall";

type Call = ReturnType<typeof useCall>;

/** mm:ss (h:mm:ss after an hour). */
function clock(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
}

function useSeconds(since: number | null): number {
  const [now, setNow] = useState(Date.now());
  const visible = usePageVisible();
  useEffect(() => {
    if (!since || !visible) return; // out of sight: the call goes on, its clock is not drawn
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [since, visible]);
  return since ? Math.max(0, Math.round((now - since) / 1000)) : 0;
}

/** A stream into a <video> or <audio> element (srcObject cannot be set as a prop). */
function useStream<T extends HTMLMediaElement>(stream: MediaStream | null | undefined) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== (stream ?? null)) ref.current.srcObject = stream ?? null;
  });
  return ref;
}

/** The screen stays on during a video call (where the phone allows it). */
function useScreenAwake(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    void navigator.wakeLock.request("screen").then((l) => (lock = l)).catch(() => {});
    return () => void lock?.release().catch(() => {});
  }, [on]);
}

/** My own picture, small (as in a mirror with the front camera): dragged, it settles in the nearest corner. */
function SelfView({ stream, mirrored }: { stream: MediaStream; mirrored: boolean }) {
  const video = useStream<HTMLVideoElement>(stream);
  const [corner, setCorner] = useState({ right: true, top: true });
  const [drag, setDrag] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const down = (e: PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ x: e.clientX, y: e.clientY, dx: 0, dy: 0 });
  };
  const move = (e: PointerEvent) => drag && setDrag({ ...drag, dx: e.clientX - drag.x, dy: e.clientY - drag.y });
  const up = (e: PointerEvent) => {
    setDrag(null);
    setCorner({ right: e.clientX > window.innerWidth / 2, top: e.clientY < window.innerHeight / 2 });
  };
  return (
    <video
      ref={video}
      autoPlay
      playsInline
      muted
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      className={"call-pip " + (corner.right ? "call-pip--right " : "call-pip--left ") + (corner.top ? "call-pip--top" : "call-pip--bottom")}
      style={{ transform: `translate(${drag?.dx ?? 0}px, ${drag?.dy ?? 0}px)${mirrored ? " scaleX(-1)" : ""}` }}
    />
  );
}

/**
 * The call, over everything: coming in (decline / accept), ringing on the other side, then
 * going on — by voice (their face, the time) or by video (them full screen, me small).
 */
export function CallScreen({ call, partner }: { call: Call; partner: Profile | null }) {
  const { phase, streams, muted, cameraOn, remoteCamera, since } = call;
  const video = !!call.call?.callVideo;
  const seconds = useSeconds(since);
  const remoteVideo = useStream<HTMLVideoElement>(streams?.remote);
  const remoteAudio = useStream<HTMLAudioElement>(streams?.remote);
  const showVideo = phase === "active" && remoteCamera;
  useScreenAwake(phase === "active" && (cameraOn || remoteCamera));
  // A call that did not happen: a moment in red, then gone (see useCall).
  const over = phase && call.call ? null : call.over;
  const shown = !!(phase && call.call) || !!over;
  useEffect(() => {
    // The call screen is always dark: the status bar's icons light over it, then as MemoChat again.
    if (!shown) return;
    setCallShown(true);
    return () => setCallShown(false);
  }, [shown]);
  if (!shown) return null;

  const name = partner?.displayName ?? "…";
  const status = over ? over.text
    : phase === "incoming" ? (video ? "Appel vidéo entrant…" : "Appel vocal entrant…")
    : phase === "outgoing" ? "Appel…"
    : call.reconnecting ? "Reconnexion…"
    : phase === "connecting" ? "Connexion…"
    : clock(seconds);
  const neon = over ? "no" : phase === "active" && !call.reconnecting ? "yes" : "ringing"; // lost a moment: it pulses again
  const controls = (
    <>
      <GlassButton label="Muet" on={muted} onClick={call.toggleMute}><MsgIcon name="micOff" size={24} /></GlassButton>
      {call.speaker !== null && (
        <GlassButton label="Haut-parleur" on={call.speaker} onClick={call.toggleSpeaker}><MsgIcon name="speaker" size={24} /></GlassButton>
      )}
      <GlassButton label="Caméra" on={cameraOn} onClick={() => void call.toggleCamera()}><MsgIcon name="video" size={24} /></GlassButton>
      {cameraOn && <GlassButton label="Retourner" onClick={call.flipCamera}><MsgIcon name="flip" size={24} /></GlassButton>}
      <PawButton tone="decline" label="Raccrocher" size="sm" onClick={call.hangUp}><MsgIcon name="hangup" size={21} /></PawButton>
    </>
  );

  return (
    <div className={"call-screen" + (showVideo ? " call-screen--video" : "")} role="dialog" aria-modal="true" aria-label={`Appel avec ${name}`}>
      <audio ref={remoteAudio} autoPlay />
      {showVideo ? (
        <>
          <video ref={remoteVideo} autoPlay playsInline muted className="call-remote" />
          <div className="call-top">
            <b>{name}</b>
            <span>{status}</span>
          </div>
        </>
      ) : (
        <div className="call-who">
          <div className="call-face">
            <Avatar name={name} size={124} assetId={partner?.avatarAssetId} framing={partner?.avatarFraming} />
            <CallNeon state={neon} />
          </div>
          <h2 className="call-name">{name}</h2>
          <p className="call-status" aria-live="polite">{status}</p>
          {phase === "active" && (
            <p className="call-secure"><MsgIcon name="lock" size={13} /> Chiffré, de téléphone à téléphone</p>
          )}
        </div>
      )}
      {cameraOn && streams && phase !== "incoming" && <SelfView stream={streams.local} mirrored={call.facing === "user"} />}
      <div className={"call-actions" + (over ? " call-actions--over" : "")}>
        {phase === "incoming" ? (
          <>
            <PawButton tone="decline" label="Refuser" onClick={call.decline}><MsgIcon name="hangup" size={24} /></PawButton>
            <PawButton tone="accept" label="Accepter" onClick={() => void call.accept()}>
              <MsgIcon name={video ? "video" : "phone"} size={24} />
            </PawButton>
          </>
        ) : controls}
      </div>
    </div>
  );
}
