import { useCallback, useEffect, useRef, useState, type ButtonHTMLAttributes } from "react";
import { feel } from "../../lib/feel";

export type SaveState = "idle" | "saving" | "done" | "error";

/** Long enough for the paws to be seen walking, even when the server answers at once. */
const MIN_SAVING_MS = 700;
/** « ✓ Enregistré » stays this long, then the button is itself again. */
const DONE_MS = 2000;

/**
 * The state of a « Enregistrer » button (see SaveButton): `run(save)` walks the paws while `save`
 * goes, then a light buzz and ✓ for 2 s, or red and a longer buzz when it throws (true: saved).
 * One save at a time; nothing happens any more once the page is left.
 */
export function useSaving() {
  const [state, setState] = useState<SaveState>("idle");
  const now = useRef<SaveState>("idle");
  const alive = useRef(true);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      window.clearTimeout(timer.current);
    };
  }, []);

  const set = (next: SaveState) => {
    now.current = next;
    if (alive.current) setState(next);
  };

  const run = useCallback(async (save: () => Promise<unknown>): Promise<boolean> => {
    if (now.current === "saving") return false;
    window.clearTimeout(timer.current);
    set("saving");
    const started = Date.now();
    try {
      await save();
      await new Promise((r) => window.setTimeout(r, Math.max(0, MIN_SAVING_MS - (Date.now() - started))));
      if (!alive.current) return true;
      set("done");
      feel.saved();
      timer.current = window.setTimeout(() => set("idle"), DONE_MS);
      return true;
    } catch {
      if (!alive.current) return false;
      set("error");
      feel.failed();
      return false;
    }
  }, []);

  return { state, run };
}

function Paw() {
  return (
    <svg viewBox="0 0 30 28" aria-hidden="true">
      <ellipse cx="15" cy="19" rx="8" ry="7" />
      <ellipse cx="5" cy="11" rx="3.3" ry="4" />
      <ellipse cx="11" cy="5" rx="3.3" ry="4" />
      <ellipse cx="19" cy="5" rx="3.3" ry="4" />
      <ellipse cx="25" cy="11" rx="3.3" ry="4" />
    </svg>
  );
}

/**
 * « Enregistrer », the same in every setting of MemoCat and MemoChat (style.css: .save-btn): while
 * it saves, little paws walk across it; saved, ✓ and `done` for 2 s; failed, red « Réessayer ».
 * It keeps the page's own look (`className`); « Pas enregistré » is said to a screen reader (and
 * felt: a longer buzz). `disabled` counts at rest or failed, never while the paws walk or the ✓ shows.
 */
export function SaveButton({
  state,
  label = "Enregistrer",
  done = "Enregistré",
  disabled,
  className = "",
  onClick,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  state: SaveState;
  label?: string;
  done?: string;
}) {
  const busy = state === "saving" || state === "done";
  return (
    <button
      type="button"
      {...props}
      onClick={(e) => {
        if (busy) e.preventDefault(); // walking or just saved: once is enough (a form is not sent again either)
        else onClick?.(e);
      }}
      disabled={disabled && (state === "idle" || state === "error")}
      aria-disabled={busy || undefined}
      data-save={state}
      className={"save-btn " + className}
    >
      <span className="save-btn__idle" aria-hidden={state !== "idle" || undefined}>
        {label}
      </span>
      <span className="save-btn__paws" aria-hidden="true">
        <Paw />
        <Paw />
        <Paw />
        <Paw />
      </span>
      <span className="save-btn__done" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
        {done}
      </span>
      <span className="save-btn__error" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M12 7v6M12 17h.01" />
        </svg>
        Réessayer
      </span>
      <span className="sr-only" role="status">
        {state === "saving" ? "Enregistrement…" : state === "done" ? done : state === "error" ? "Pas enregistré" : ""}
      </span>
    </button>
  );
}
