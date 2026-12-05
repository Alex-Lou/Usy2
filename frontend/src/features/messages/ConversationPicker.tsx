import { useEffect, useState } from "react";
import { Avatar } from "../../components/ui/Avatar";
import { Icon } from "../../components/ui/Icon";
import type { Profile } from "../profile/types";
import { MsgIcon } from "./icons";

/**
 * ✎ For the guardian alone, under his name: which conversation is on screen (the real one, or the
 * sandbox), whether his sandbox messages come back as received (« Écho »), and « Vider » (asked
 * twice). A touch anywhere else, or Échap, closes it.
 */
export function ConversationPicker({ partner, partnerName, sandbox, unread, echo, onPick, onEcho, onClear, onClose }: {
  partner: Profile | null;
  partnerName: string;
  sandbox: boolean;
  /** The other one wrote while I was in the sandbox. */
  unread: boolean;
  echo: boolean;
  onPick: (sandbox: boolean) => void;
  onEcho: (on: boolean) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const [sure, setSure] = useState(false); // « Vider » asks once more
  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [onClose]);
  useEffect(() => {
    if (!sure) return;
    const t = window.setTimeout(() => setSure(false), 4000);
    return () => window.clearTimeout(t);
  }, [sure]);

  const row = "flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left press hover:bg-surface";
  return (
    <>
      <div className="fixed inset-0 z-20" aria-hidden="true" onPointerDown={onClose} />
      <div role="menu" aria-label="Conversation" className="msg-sheet absolute left-2 top-full z-30 mt-1 flex w-[min(300px,calc(100vw-16px))] flex-col gap-0.5 rounded-2xl p-1.5 text-[14.5px] shadow-lg animate-pop">
        <button type="button" role="menuitemradio" aria-checked={!sandbox} onClick={() => onPick(false)} className={row}>
          {partner ? (
            <Avatar name={partner.displayName} size={36} assetId={partner.avatarAssetId} framing={partner.avatarFraming} />
          ) : (
            <span className="h-9 w-9 rounded-full bg-surface" aria-hidden="true" />
          )}
          <span className="min-w-0 flex-1 leading-tight">
            <b className="block truncate">{partnerName}</b>
            <small className="block text-[12px] text-text-muted">{unread && sandbox ? "nouveau message" : "notre conversation"}</small>
          </span>
          {unread && sandbox && <span className="msg-unread-dot" aria-label="Nouveau message" />}
          {!sandbox && <MsgIcon name="check" size={18} className="text-primary" />}
        </button>
        <button type="button" role="menuitemradio" aria-checked={sandbox} onClick={() => onPick(true)} className={row}>
          <SandboxMark size={36} />
          <span className="min-w-0 flex-1 leading-tight">
            <b className="block">Bac à sable</b>
            <small className="block text-[12px] text-text-muted">juste moi, pour essayer</small>
          </span>
          {sandbox && <MsgIcon name="check" size={18} className="text-primary" />}
        </button>
        <hr className="mx-2 my-1 border-border" />
        <div className="flex items-center gap-3 px-2.5 py-1.5">
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block font-semibold">Écho</span>
            <small className="block text-[12px] text-text-muted">dans le bac à sable, mes messages reviennent, comme reçus</small>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={echo}
            aria-label="Écho"
            onClick={() => onEcho(!echo)}
            className={"msg-field relative h-7 w-12 shrink-0 rounded-full transition " + (echo ? "msg-count--on" : "")}
          >
            <span className={"msg-cta absolute top-[3px] h-5 w-5 rounded-full shadow transition-all " + (echo ? "left-[24px]" : "left-[3px]")} />
          </button>
        </div>
        {sandbox && (
          <button
            type="button"
            onClick={() => (sure ? onClear() : setSure(true))}
            className={row + " text-[13.5px] " + (sure ? "text-danger" : "text-text-muted")}
          >
            <Icon name="trash" size={17} className="mx-[9px]" />
            {sure ? "Sûr ? Toucher encore pour tout effacer" : "Vider le bac à sable"}
          </button>
        )}
      </div>
    </>
  );
}

/** The sandbox's round mark: a pencil, where the other one's photo would be. */
export function SandboxMark({ size }: { size: number }) {
  return (
    <span className="msg-field grid shrink-0 place-items-center rounded-full text-primary" style={{ width: size, height: size }} aria-hidden="true">
      <MsgIcon name="edit" size={Math.round(size * 0.5)} />
    </span>
  );
}
