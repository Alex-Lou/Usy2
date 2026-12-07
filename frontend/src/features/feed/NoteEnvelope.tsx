import { useState, type ReactNode } from "react";

const key = (me: number) => `memocat.noteOpened.${me}`;
function lastOpened(me: number): number {
  try {
    return Number(localStorage.getItem(key(me))) || 0;
  } catch {
    return Number.MAX_SAFE_INTEGER; // (nothing remembered: never sealed)
  }
}
function remember(me: number, id: number) {
  try {
    localStorage.setItem(key(me), String(id));
  } catch {
    /* not remembered */
  }
}

/**
 * ✨ Her new little note comes sealed in an envelope: touched, the flap opens and the paper comes out
 * (alive.css: .mc-envelope). Opened once (on this phone), it stays open. My own notes, and hers
 * already read, are shown as they are.
 */
export function NoteEnvelope({ noteId, from, me, children }: { noteId: number; from: string; me: number; children: ReactNode }) {
  const [sealed, setSealed] = useState(() => noteId > lastOpened(me));
  const [opening, setOpening] = useState(false);
  if (!sealed) return <div className={opening ? "mc-envelope-paper" : undefined}>{children}</div>;
  return (
    <button
      type="button"
      className="mc-envelope press relative flex h-14 w-full items-center gap-2 overflow-hidden rounded-token border border-border bg-surface-2 px-3 text-left text-sm text-text"
      onClick={() => {
        remember(me, noteId);
        setOpening(true);
        setSealed(false);
      }}
    >
      <span className="mc-envelope-flap" aria-hidden="true" />
      <span className="relative ml-auto mr-auto pt-4">Un mot de {from} · touche pour l'ouvrir</span>
    </button>
  );
}
