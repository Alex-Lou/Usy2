import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../../components/ui/Icon";
import { useBackCloses } from "../../../lib/useBackCloses";
import { onScene } from "../scene/sceneBus";
import { cybwujiWords, type Gesture, type Who } from "./codes";
import { CybwujiFace } from "./Cybwuji";
import { CybwujiPane } from "./Pickers";
import { readStickerRecents } from "./settings";

/*
 * (✦) The Cybwuji as stickers: a message that is one of their codes alone (« ✦miko.bisou », the same
 * as a reaction) shows as the character itself, big, without a bubble.
 */

/** The messages that just arrived, live (mine or theirs): a sticker among them jumps in. Never the history. */
const arrived = new Set<number>();
onScene((e) => {
  if (e.type !== "msg") return;
  if (arrived.size > 40) arrived.clear(); // (only the last few matter: they show at once)
  arrived.add(e.id);
});

/** A sticker's size: its room is kept from the first frame (its drawing and styles come a moment later). */
const SIZE = 112;

/**
 * A sticker in the conversation: jumps in if it just arrived, plays its gesture three times the first time
 * it is seen (one at a time in the app), then stays posed. A touch plays it again.
 */
export function CybwujiSticker({ id, code, who, gesture, theme }: { id: number; code: string; who: Who; gesture: Gesture; theme: boolean }) {
  const [jump] = useState(() => arrived.has(id));
  useEffect(() => void arrived.delete(id), [id]);
  const [round, setRound] = useState(0);
  return (
    <button
      type="button"
      onClick={() => setRound((r) => r + 1)}
      aria-label={`Sticker ${cybwujiWords(code)}, toucher pour le rejouer`}
      className={"cyb-sticker block" + (jump ? " cyb-sticker--arrive" : "")}
      style={{ width: SIZE, height: SIZE }}
    >
      <CybwujiFace who={who} gesture={gesture} size={SIZE} plays={3} replay={round} theme={theme} />
    </button>
  );
}

/**
 * The stickers' drawer, from the little bubble of the message box: « Récents » first, then one tab
 * per Cybwuji and its gestures (its own first). A touch sends it; ✕, the back button, Échap or outside close it.
 */
export function StickerSheet({ theme, onPick, onClose }: { theme: boolean; onPick: (code: string) => void; onClose: () => void }) {
  const [recents] = useState(readStickerRecents);
  useBackCloses(true, onClose);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Stickers Cybwuji"
        onClick={(e) => e.stopPropagation()}
        className="msg-sheet flex h-[min(60dvh,26rem)] w-full max-w-lg flex-col rounded-t-3xl pb-[env(safe-area-inset-bottom,0px)] shadow-lg animate-pop"
      >
        <header className="flex shrink-0 items-center gap-2 px-4 pb-1.5 pt-3">
          <h2 className="flex-1 text-[15px] font-bold">Stickers</h2>
          <button type="button" onClick={onClose} aria-label="Fermer les stickers" className="msg-field grid h-8 w-8 place-items-center rounded-full text-text-muted press">
            <Icon name="x" size={16} />
          </button>
        </header>
        <CybwujiPane theme={theme} onPick={onPick} recents={recents} verb="Envoyer" />
      </div>
    </div>,
    document.body,
  );
}
