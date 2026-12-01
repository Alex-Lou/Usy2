import type { Message } from "../chat/types";
import { MsgIcon } from "../messages/icons";

const time = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

/** « 12 min », « 45 s », « 1 h 05 ». */
function length(from: string, to: string): string {
  const s = Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}

/**
 * A call in the conversation, on its caller's side: how long it lasted, or that nobody
 * picked up (« Rappeler » on the side of the one who missed it), or that it is going on.
 */
export function CallBubble({ m, mine, partnerName, onCall }: {
  m: Message;
  mine: boolean;
  partnerName: string;
  onCall: (video: boolean) => void;
}) {
  const video = !!m.callVideo;
  const kind = video ? "vidéo" : "vocal";
  const missed = m.callState === "missed" || m.callState === "declined";
  const title = m.callState === "ringing" ? "Appel en cours…"
    : m.callState === "ongoing" ? "En communication"
    : m.callState === "declined" ? `Appel ${kind} refusé`
    : m.callState === "missed" ? (mine ? `Appel ${kind} sans réponse` : `Appel ${kind} manqué`)
    : `Appel ${kind}`;
  const detail = m.callState === "ended" && m.answeredAt && m.callEndedAt ? length(m.answeredAt, m.callEndedAt)
    : missed && !mine ? `${partnerName} t'a appelé` : null;
  return (
    <div id={`msg-${m.id}`} className={`mt-2.5 flex flex-col ${mine ? "msg-out items-end" : "msg-in items-start"} msg-tail`}>
      <div className="msg-bubble max-w-[82%]">
        <div className={"call-line" + (missed ? " call-line--missed" : "")}>
          <span className="call-glass call-glass--xs" aria-hidden="true"><MsgIcon name={video ? "video" : "phone"} size={17} /></span>
          <span className="min-w-0">
            <span className="block text-[14.5px]">{title}</span>
            {detail && <span className="msg-meta block text-xs">{detail}</span>}
          </span>
        </div>
        {missed && !mine && (
          <button type="button" onClick={() => onCall(video)} className="call-again press">Rappeler</button>
        )}
        <span className="msg-meta float-right ml-4 mt-1 leading-none">{time(m.createdAt)}</span>
      </div>
    </div>
  );
}
