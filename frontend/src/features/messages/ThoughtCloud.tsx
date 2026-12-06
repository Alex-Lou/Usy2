import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Message } from "../chat/types";
import { Icon } from "../../components/ui/Icon";
import { useBackCloses } from "../../lib/useBackCloses";
import { OWN, OWN_MAX, THOUGHT_REPLIES, thoughtWords } from "./thoughtReplies";

/** Just arrived (or just answered): it settles in; seen later, it is simply there. */
const fresh = (at: string | null | undefined) => !!at && Date.now() - Date.parse(at) < 15_000;

/**
 * 💭 « Je pense à toi », in the middle of the conversation: a little cloud of glass tinted by the
 * theme, its two puffs. Theirs opens, at a touch, a short list of answers (and « Écrire… », a few
 * words of one's own): one answer per cloud. The answer is a smaller cloud just below, on the side
 * of the one who answered. Arriving, it settles in once (transform, opacity), then stays still.
 */
export function ThoughtCloud({ m, mine, partnerName, canAnswer, time, onAnswer }: {
  m: Message;
  /** I sent it (I thought of them). */
  mine: boolean;
  partnerName: string;
  canAnswer: boolean;
  time: (iso: string) => string;
  onAnswer: (m: Message, reply: string, text: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const answered = !!m.answeredAt;
  return (
    <div id={`msg-${m.id}`} className="relative my-3 flex flex-col items-center">
      <div
        className={"msg-thought flex items-center gap-1.5 py-2 pl-4 text-[14px] " + (canAnswer ? "pr-1.5" : "pr-4") + (fresh(m.createdAt) ? " msg-thought--new" : "")}
        onClick={canAnswer ? () => setOpen((o) => !o) : undefined}
      >
        <span className="flex items-center">
          <Icon name="thought" glass size={17} className="mr-1.5 shrink-0 text-primary" />
          {/* One span: in the flex row, the name and the words would be two items and lose the space between. */}
          <span>{mine ? <>Tu as pensé à <b>{partnerName}</b></> : <><b>{partnerName}</b> pense à toi</>}</span>
        </span>
        {canAnswer && (
          <button
            type="button"
            aria-label={`Répondre à ${partnerName}`}
            aria-expanded={open}
            className="msg-thought-answer grid h-7 w-7 shrink-0 place-items-center rounded-full press"
          >
            <Icon name="chevronDown" size={15} className={"transition-transform " + (open ? "rotate-180" : "")} />
          </button>
        )}
        {!mine && answered && <span className="msg-thought-tick ml-0.5 text-[11.5px]" aria-label="Répondu">✓</span>}
      </div>
      <span className="msg-meta mt-1.5 text-[11px]">{time(m.createdAt)}</span>
      {open && canAnswer && (
        <AnswerMenu
          onClose={() => setOpen(false)}
          onPick={(reply, text) => {
            setOpen(false);
            onAnswer(m, reply, text);
          }}
        />
      )}
      {answered && (
        // The one who answered is the one it was sent to: the other side from the sender.
        <div className={"mt-2 flex max-w-[78%] flex-col " + (mine ? "-translate-x-8 items-start self-center" : "translate-x-8 items-end self-center")}>
          <div className={"msg-thought px-3.5 py-1.5 text-[13.5px] leading-snug " + (mine ? "" : "msg-thought--right") + (fresh(m.answeredAt) ? " msg-thought--new" : "")}>
            {mine ? <><b>{partnerName}</b> · {thoughtWords(m)}</> : thoughtWords(m)}
          </div>
          <span className="msg-meta mt-4 px-1 text-[11px]">{time(m.answeredAt!)}</span>
        </div>
      )}
    </div>
  );
}

/** The answers, unrolling from the cloud (upwards when it is low on the screen); a few words of one's own last. */
function AnswerMenu({ onPick, onClose }: { onPick: (reply: string, text: string | null) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [up, setUp] = useState(true);
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState("");
  useBackCloses(true, onClose);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const cloud = el.parentElement!.getBoundingClientRect();
    setUp(window.innerHeight - cloud.bottom < el.offsetHeight + 96); // the message box is below
  }, [writing]);
  useEffect(() => {
    const away = (e: PointerEvent) => !ref.current?.parentElement?.contains(e.target as Node) && onClose();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [onClose]);
  const send = () => text.trim() && onPick(OWN, text.trim());
  return (
    <div ref={ref} role="menu" className={"msg-thought-menu absolute left-1/2 z-20 w-[min(286px,calc(100vw-32px))] -translate-x-1/2 p-1.5 " + (up ? "bottom-[calc(100%-18px)]" : "top-[calc(100%-14px)]")}>
      {writing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="flex items-center gap-1.5"
        >
          <input
            autoFocus
            value={text}
            maxLength={OWN_MAX}
            onChange={(e) => setText(e.target.value)}
            placeholder={`Ta réponse (${OWN_MAX} signes)`}
            aria-label="Ta réponse"
            className="msg-thought-input min-w-0 flex-1 rounded-[10px] px-2.5 py-2 text-[14px]"
          />
          <button type="submit" disabled={!text.trim()} className="msg-thought-answer grid h-9 w-9 shrink-0 place-items-center rounded-full press disabled:opacity-40" aria-label="Envoyer">
            <Icon name="check" size={16} />
          </button>
        </form>
      ) : (
        <>
          {THOUGHT_REPLIES.map((r) => (
            <button key={r.key} type="button" role="menuitem" onClick={() => onPick(r.key, null)} className="msg-thought-item block w-full rounded-[11px] px-2.5 py-2 text-left text-[14px] leading-tight">
              {r.words}
            </button>
          ))}
          <div className="msg-thought-sep mx-2 my-1 h-px" />
          <button type="button" role="menuitem" onClick={() => setWriting(true)} className="msg-thought-item msg-meta block w-full rounded-[11px] px-2.5 py-2 text-left text-[14px]">
            Écrire…
          </button>
        </>
      )}
    </div>
  );
}
