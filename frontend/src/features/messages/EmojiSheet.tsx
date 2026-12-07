import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { EMOJI_GROUPS } from "../../components/rich/emojiData";
import { CybwujiFace } from "./cybwuji/Cybwuji";
import { CybwujiPane } from "./cybwuji/Pickers";
import { OwnEmoji } from "./ownEmoji/OwnEmoji";
import { Neon } from "../../components/ui/Neon";

/**
 * Every emoji, by family, to react with one that is not in the bar. {@code cybwuji} (offered): on
 * top, « Émojis | Cybwuji », and the Cybwuji's side (each one's gestures).
 */
export function EmojiSheet({ onPick, onClose, cybwuji }: { onPick: (emoji: string, from?: DOMRect) => void; onClose: () => void; cybwuji?: { theme: boolean } }) {
  const [side, setSide] = useState<"emojis" | "cybwuji">("emojis");
  const [group, setGroup] = useState(EMOJI_GROUPS[0].id);
  const emojis = EMOJI_GROUPS.find((g) => g.id === group)?.emojis ?? [];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Tous les emojis"
        onClick={(e) => e.stopPropagation()}
        className={"msg-sheet flex max-h-[60dvh] w-full max-w-lg flex-col rounded-t-3xl pb-[env(safe-area-inset-bottom,0px)] shadow-lg animate-pop " + (cybwuji ? "h-[60dvh]" : "")}
      >
        {cybwuji && (
          <div className="msg-field mx-3 mb-1 mt-3 flex shrink-0 gap-1 rounded-[14px] p-1" role="tablist" aria-label="Émojis ou Cybwuji">
            {(["emojis", "cybwuji"] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={side === v}
                onClick={() => setSide(v)}
                className={"flex flex-1 items-center justify-center gap-1.5 rounded-[10px] py-1.5 text-[13px] font-bold press " + (side === v ? "msg-count--on" : "text-text-muted")}
              >
                {v === "emojis" ? <><Neon name="emojis" size={20} />Émojis</> : <><CybwujiFace who="bulle" size={20} theme={cybwuji.theme} />Cybwuji</>}
              </button>
            ))}
          </div>
        )}
        {cybwuji && side === "cybwuji" ? (
          <CybwujiPane theme={cybwuji.theme} onPick={onPick} />
        ) : (
        <>
        <div className="no-scrollbar flex shrink-0 gap-1 overflow-x-auto border-b border-border px-3 py-2" role="tablist">
          {EMOJI_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={group === g.id}
              aria-label={g.label}
              title={g.label}
              onClick={() => setGroup(g.id)}
              className={"grid h-9 w-9 shrink-0 place-items-center rounded-full text-xl press " + (group === g.id ? "bg-primary/20" : "opacity-70")}
            >
              {g.icon}
            </button>
          ))}
        </div>
        <div className="grid min-h-0 grid-cols-8 gap-0.5 overflow-y-auto p-2">
          {emojis.map((e) => (
            <button key={e} type="button" onClick={() => onPick(e)} aria-label={`Réagir ${e}`} className="grid aspect-square place-items-center rounded-xl text-[26px] leading-none press hover:bg-surface-2">
              <OwnEmoji emoji={e} />
            </button>
          ))}
        </div>
        </>
        )}
      </div>
    </div>,
    document.body,
  );
}
