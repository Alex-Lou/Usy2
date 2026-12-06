import { useEffect, useRef, useState } from "react";
import { cybwujiWords, type Gesture, type Who } from "./codes";
import { CybwujiFace } from "./Cybwuji";

/**
 * (✦) A Cybwuji's reaction under a message: its head alone, with the face of its gesture, glowing a
 * little (no pill). {@code fresh}: it just came (theirs live, or mine once landed): it pops in and
 * the message gets a small « boum ». {@code waiting}: still on its way (travel.ts), kept in place,
 * unseen. A touch plays its gesture again.
 */
export function CybwujiMark({ messageId, code, who, gesture, count, theme, fresh, waiting }: {
  messageId: number;
  code: string;
  who: Who;
  gesture: Gesture;
  count: number;
  theme: boolean;
  fresh: boolean;
  waiting: boolean;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [round, setRound] = useState(0);
  const toPop = useRef(fresh); // (only the first time it shows)

  useEffect(() => {
    const el = ref.current;
    if (waiting || !toPop.current || !el) return;
    toPop.current = false;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.animate([{ transform: "scale(0)" }, { transform: "scale(1.4)" }, { transform: "scale(1)" }], { duration: 420, easing: "cubic-bezier(.3,1.6,.5,1)" });
    document
      .getElementById(`msg-${messageId}`)
      ?.querySelector(".msg-bubble")
      ?.animate([{ transform: "scale(1)" }, { transform: "scale(1.04) rotate(-1deg)" }, { transform: "scale(1)" }], { duration: 360 });
  }, [waiting, messageId]);

  return (
    <button
      ref={ref}
      type="button"
      data-cyb-mark={`${messageId}|${code}`}
      onClick={() => setRound((r) => r + 1)}
      aria-label={`${cybwujiWords(code)}${count > 1 ? ` (${count})` : ""}, toucher pour le rejouer`}
      className={"cyb-mark relative z-[1] flex items-center press" + (waiting ? " invisible" : "")}
    >
      <CybwujiFace who={who} gesture={gesture} size={24} head plays={3} replay={round} theme={theme} />
      {count > 1 && <span className="ml-0.5 text-[10px] font-semibold text-text-muted">{count}</span>}
    </button>
  );
}
