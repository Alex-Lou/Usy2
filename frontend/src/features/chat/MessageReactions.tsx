import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { MessageReaction } from "./types";
import { feel } from "../../lib/feel";
import { Icon, type IconName } from "../../components/ui/Icon";

const HOLD_MS = 450;
const MOVE_TOLERANCE = 10; // px: more than this is a scroll (or a swipe), not a press
const SWIPE_REPLY = 60; // px to the right to answer the message
const SWIPE_MAX = 80;

/**
 * Wraps a message: a long press (or right-click on a computer) opens the
 * reaction bar; a swipe to the right answers it (like WhatsApp). The click
 * that ends either gesture is swallowed, so a photo does not also open.
 */
export function LongPress({
  onLongPress,
  onSwipe,
  children,
}: {
  onLongPress: (anchor: DOMRect) => void;
  onSwipe?: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<number>();
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const [dx, setDx] = useState(0); // current swipe offset
  const swiping = useRef(false);

  const cancel = () => {
    window.clearTimeout(timer.current);
    start.current = null;
    swiping.current = false;
    setDx(0);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function fire() {
    fired.current = true;
    feel.tap();
    if (ref.current) onLongPress(ref.current.getBoundingClientRect());
  }

  return (
    <div
      ref={ref}
      className="relative [-webkit-touch-callout:none] select-none"
      style={{ touchAction: "pan-y" }} // vertical scroll stays native; horizontal moves come to us
      onPointerDown={(e: PointerEvent) => {
        if (e.button !== 0) return;
        fired.current = false;
        start.current = { x: e.clientX, y: e.clientY };
        timer.current = window.setTimeout(fire, HOLD_MS);
      }}
      onPointerMove={(e: PointerEvent) => {
        const s = start.current;
        if (!s) return;
        const mx = e.clientX - s.x;
        const my = e.clientY - s.y;
        if (!swiping.current && Math.hypot(mx, my) > MOVE_TOLERANCE) {
          window.clearTimeout(timer.current);
          if (onSwipe && mx > 0 && Math.abs(mx) > Math.abs(my) * 1.5) {
            swiping.current = true;
            (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
          } else {
            cancel(); // a scroll
            return;
          }
        }
        if (swiping.current) setDx(Math.max(0, Math.min(SWIPE_MAX, mx)));
      }}
      onPointerUp={() => {
        if (swiping.current && dx >= SWIPE_REPLY && onSwipe) {
          fired.current = true; // no click after the swipe
          feel.tap();
          onSwipe();
        }
        cancel();
      }}
      onPointerCancel={cancel}
      onPointerLeave={() => !swiping.current && cancel()}
      onContextMenu={(e: MouseEvent) => {
        e.preventDefault();
        cancel();
        fire();
      }}
      onClickCapture={(e: MouseEvent) => {
        if (!fired.current) return;
        fired.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {onSwipe && dx > 0 && (
        <span
          className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 text-primary"
          style={{ opacity: Math.min(1, dx / SWIPE_REPLY), transform: `translate(${dx / 2 - 24}px, -50%)` }}
          aria-hidden="true"
        >
          <Icon name="reply" size={20} />
        </span>
      )}
      <div style={{ transform: dx ? `translateX(${dx}px)` : undefined, transition: dx ? "none" : "transform 0.2s ease-out" }}>
        {children}
      </div>
    </div>
  );
}

/** The emoji bar shown above (or below) the pressed message, plus "Copier" for text. */
export function ReactionBar({
  anchor,
  mine,
  emojis,
  current,
  copyText,
  onPick,
  onReply,
  onEdit,
  onDelete,
  onClose,
  recents,
  onMore,
  unroll,
  draw,
  onKeep,
}: {
  anchor: DOMRect;
  mine: boolean;
  emojis: string[];
  /** After `emojis`: my recent ones, in a strip that scrolls sideways. */
  recents?: string[];
  /** A « + » at the end: every other emoji. */
  onMore?: () => void;
  current: string | null;
  copyText: string | null;
  onPick: (emoji: string) => void;
  onReply?: () => void;
  /** My own text message: rewrite it. */
  onEdit?: () => void;
  /** 🗑️ My own message: delete it (30 s to take it back). */
  onDelete?: () => void;
  onClose: () => void;
  /**
   * (✦) MemoChat: a little arrow at the end of the emojis ({@code arrow}: what it shows) that unrolls
   * one more row under them ({@code row}), the emojis staying where they are. Elsewhere: none.
   */
  unroll?: { open: boolean; onToggle: () => void; label: string; arrow: ReactNode; row: ReactNode };
  /** (⚗) MemoChat: how a recent one is drawn (a Mojilab sticker, small); elsewhere, the emoji itself. */
  draw?: (emoji: string) => ReactNode;
  /** (⚗) MemoChat: a received Mojilab sticker, kept among mine (« Enregistrer »). */
  onKeep?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const openedAt = useRef(Date.now());
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Emojis on one row (they are what one says); the actions (Répondre, Modifier, Copier) on a
  // second one, our icons in glass over their word, so they always fit on a phone.
  const extras = (copyText ? 1 : 0) + (onKeep ? 1 : 0) + (onReply ? 1 : 0) + (onEdit ? 1 : 0) + (onDelete ? 1 : 0);
  const barH = 52 + (unroll?.open ? 64 : 0) + (extras ? 56 : 0);
  // MemoChat (onMore): after the fixed ones, my last two (always in the same two places, no strip).
  const lastTwo = (recents ?? []).filter((e) => !emojis.includes(e)).slice(0, 2);
  const shown = emojis.length + (onMore ? lastTwo.length + 1 : 0) + (unroll ? 1 : 0);
  const width = Math.min(window.innerWidth - 16, Math.max(shown * 44 + 16, extras * 72, unroll ? 304 : 0));
  const emojiButton = (e: string) => (
    <button
      key={e}
      type="button"
      onClick={() => onPick(e)}
      aria-label={`Réagir ${e}`}
      aria-pressed={current === e}
      className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-2xl leading-none press ${current === e ? "bg-primary/20" : "hover:bg-surface-2"}`}
    >
      {e}
    </button>
  );
  const above = anchor.top - barH - 8 > 72; // keep clear of the top bar
  const top = above ? anchor.top - barH - 8 : Math.min(window.innerHeight - barH - 8, anchor.bottom + 8);
  const left = Math.max(8, Math.min(window.innerWidth - width - 8, mine ? anchor.right - width : anchor.left));

  return createPortal(
    <div
      className="fixed inset-0 z-50"
      // The finger that opened the bar is lifted right after: that release is not a "tap outside".
      onClick={() => Date.now() - openedAt.current > 400 && onClose()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        role="dialog"
        aria-label="Réagir au message"
        onClick={(e) => e.stopPropagation()}
        className={"absolute flex flex-col border border-border bg-surface shadow-lg animate-pop " + (extras || unroll?.open ? "rounded-[26px]" : "rounded-full")}
        style={{ top, left, width, height: barH }}
      >
        {onMore ? (
          // The fixed ones, my last two (in two fixed places), the « + », the Cybwuji's arrow: one row,
          // each in an equal share of it (no strip, no gap left over).
          <div className="flex h-[52px] shrink-0 items-center px-1.5">
            {[...emojis, ...lastTwo].map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => onPick(e)}
                aria-label={`Réagir ${e}`}
                aria-pressed={current === e}
                className="grid h-10 min-w-0 flex-1 place-items-center press"
              >
                <span className={"grid aspect-square w-full max-w-10 place-items-center rounded-full text-2xl leading-none " + (current === e ? "bg-primary/20" : "")}>{draw ? draw(e) : e}</span>
              </button>
            ))}
            <button type="button" onClick={onMore} aria-label="Plus d'emojis" className="grid h-10 min-w-0 flex-1 place-items-center text-text-muted press">
              <span className="grid aspect-square w-full max-w-10 place-items-center rounded-full bg-surface-2">
                <Icon name="plus" size={18} />
              </span>
            </button>
            {unroll && (
              <button type="button" onClick={unroll.onToggle} aria-label={unroll.label} aria-expanded={unroll.open} className="grid h-10 min-w-0 flex-1 place-items-center text-primary press">
                <span className="grid aspect-square w-full max-w-10 place-items-center rounded-[14px] bg-primary/15">{unroll.arrow}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="no-scrollbar flex h-[52px] shrink-0 items-center gap-0.5 overflow-x-auto px-2">{emojis.map(emojiButton)}</div>
        )}
        {unroll?.open && unroll.row}
        {extras > 0 && (
          <div className="flex h-14 items-center justify-around gap-1 border-t border-border px-2">
            {onReply && (
              <BarAction
                icon="reply"
                label="Répondre"
                onClick={() => {
                  onReply();
                  onClose();
                }}
              />
            )}
            {onEdit && (
              <BarAction
                icon="edit"
                label="Modifier"
                onClick={() => {
                  onEdit();
                  onClose();
                }}
              />
            )}
            {copyText && (
              <BarAction
                icon={copied ? "check" : "copy"}
                label={copied ? "Copié" : "Copier"}
                onClick={() => {
                  void navigator.clipboard?.writeText(copyText).then(() => setCopied(true)).catch(() => {});
                  window.setTimeout(onClose, 500);
                }}
              />
            )}
            {onKeep && (
              <BarAction
                icon="download"
                label="Enregistrer"
                onClick={() => {
                  onKeep();
                  onClose();
                }}
              />
            )}
            {onDelete && (
              <BarAction
                icon="trash"
                label="Supprimer"
                onClick={() => {
                  onDelete();
                  onClose();
                }}
              />
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** One action of the bar: our icon in glass, in the app's colour, over its word. */
function BarAction({ icon, label, onClick }: { icon: IconName; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-w-[64px] flex-col items-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-semibold text-text-muted press hover:bg-primary/10 hover:text-text"
    >
      <Icon name={icon} glass size={20} className="text-primary" />
      {label}
    </button>
  );
}

/** The emojis under a message, WhatsApp style (a count when both chose the same). */
export function ReactionPills({ reactions, myId, onOpen, draw, say }: {
  reactions: MessageReaction[];
  myId: number | undefined;
  onOpen: () => void;
  /** (✦) MemoChat: how a reaction is drawn (a Cybwuji alive) and said; elsewhere, the emoji itself. */
  draw?: (emoji: string) => ReactNode;
  say?: (emoji: string) => string;
}) {
  if (reactions.length === 0) return null;
  const counts = new Map<string, number>();
  for (const r of reactions) counts.set(r.emoji, (counts.get(r.emoji) ?? 0) + 1);
  const minePicked = reactions.some((r) => r.userId === myId);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Réactions : ${reactions.map((r) => (say ? say(r.emoji) : r.emoji)).join(" ")}`}
      className={`relative z-[1] mx-2.5 -mt-1.5 flex items-center gap-0.5 rounded-full border bg-surface px-1.5 py-0.5 text-sm leading-none shadow-sm press ${minePicked ? "border-primary/50" : "border-border"}`}
    >
      {[...counts].map(([emoji, n]) => (
        <span key={emoji} className="flex items-center">
          {draw ? draw(emoji) : emoji}
          {n > 1 && <span className="ml-0.5 text-[10px] font-semibold text-text-muted">{n}</span>}
        </span>
      ))}
    </button>
  );
}
