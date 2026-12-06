import type { CSSProperties } from "react";

/**
 * Mojilab's way in, first in MemoChat's Options: a wide button with its flask. {@code fresh} (the
 * first time only, see hint.ts): it breathes softly and a few sparks rise from it, until it is
 * opened once. CSS only (transform and opacity): nothing runs when the phone asks for less motion.
 */
export function MojilabEntry({ fresh, onOpen }: { fresh: boolean; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className={"mojilab-entry msg-field relative flex w-full items-center gap-3 overflow-hidden rounded-[18px] px-3.5 py-3 text-left press " + (fresh ? "mojilab-entry--fresh" : "")}>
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
      {fresh && (
        <>
          <span className="mojilab-new rounded-full px-2 py-0.5 text-[10.5px] font-extrabold">Nouveau</span>
          <span className="mojilab-sparks" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5].map((i) => <i key={i} style={{ "--i": i } as CSSProperties} />)}
          </span>
        </>
      )}
    </button>
  );
}
