import { useEffect, useRef, useState, type CSSProperties } from "react";

/**
 * Mojilab's way in, first in MemoChat's Options: a wide button with its flask. {@code fresh} (the
 * first time only, see hint.ts): the button breathes, and Bulle, the green Cybwuji, sits on its
 * corner pointing at it, with « Viens voir ! ». At the first touch Bulle smiles, hops and goes in a
 * few sparks, then Mojilab opens; never again after. CSS only (transform and opacity); still, and
 * opening at once, when the phone asks for less motion.
 */
export function MojilabEntry({ fresh, onOpen }: { fresh: boolean; onOpen: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const open = () => {
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!fresh || still) return onOpen();
    if (leaving) return;
    setLeaving(true);
    timer.current = window.setTimeout(onOpen, 650);
  };
  return (
    <button
      type="button"
      onClick={open}
      aria-label={fresh ? "Mojilab : nouveau, viens voir" : undefined}
      className={(fresh ? "mt-6 " : "") + "mojilab-entry msg-field relative flex w-full items-center gap-3 rounded-[18px] px-3.5 py-3 text-left press " + (fresh && !leaving ? "mojilab-entry--fresh" : "")}
    >
      <span className="msg-opt-glyph relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9.5 3h5M10.5 3v5.5L5.2 17.6A2 2 0 0 0 7 20.6h10a2 2 0 0 0 1.8-3L13.5 8.5V3" />
          <path d="M7.6 14.5h8.8" />
        </svg>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold">Mojilab</span>
        <span className="block truncate text-xs text-text-muted">Crée tes kaomoji et tes stickers</span>
      </span>
      {fresh && <Bulle leaving={leaving} />}
    </button>
  );
}

/**
 * Bulle (cybwuji/draw.ts: the same body, eyes and cheeks), here with one arm pointing left, at the
 * button; its words beside it. {@code leaving}: happy eyes, a hop, gone in sparks.
 */
function Bulle({ leaving }: { leaving: boolean }) {
  return (
    <span className={"mojilab-bulle " + (leaving ? "mojilab-bulle--bye" : "")} aria-hidden="true">
      {!leaving && <span className="mojilab-say">Viens voir !</span>}
      <svg viewBox="0 0 120 120">
        <g className="mojilab-bulle-bob">
          <path className="b-ln b-gl" d="M24 38 Q24 24 38 24 H82 Q96 24 96 38 V64 Q96 78 82 78 H60 L46 92 L49 78 H38 Q24 78 24 64 Z" />
          <g className="mojilab-bulle-point">
            <path className="b-ln" d="M24 56 q-9 0 -15 -1" />
            <circle className="b-tip" cx="8" cy="55" r="2.2" />
          </g>
          <path className="b-ln" d="M96 56 q9 1 11 -8" />
          <ellipse className="b-cheek" cx="40" cy="58" rx="4.4" ry="2.5" />
          <ellipse className="b-cheek" cx="80" cy="58" rx="4.4" ry="2.5" />
          {leaving ? (
            <g>
              <path className="b-ln" d="M44 49.6 q4 -5.6 8 0" />
              <path className="b-ln" d="M68 49.6 q4 -5.6 8 0" />
            </g>
          ) : (
            <g className="mojilab-bulle-eyes">
              <ellipse className="b-eye" cx="48" cy="48" rx="3.6" ry="4.6" />
              <circle className="b-shine" cx="49.3" cy="46.2" r="1.2" />
              <ellipse className="b-eye" cx="72" cy="48" rx="3.6" ry="4.6" />
              <circle className="b-shine" cx="73.3" cy="46.2" r="1.2" />
            </g>
          )}
          <path className="b-ln" d="M55 59 q5 5 10 0" />
        </g>
      </svg>
      {leaving && (
        <span className="mojilab-poof">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <i key={i} style={{ "--a": `${i * 45}deg` } as CSSProperties} />)}
        </span>
      )}
    </span>
  );
}
