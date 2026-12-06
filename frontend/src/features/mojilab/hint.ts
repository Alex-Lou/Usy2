import { useCallback, useState } from "react";

/**
 * Mojilab, the creation workshop (docs/maquettes/atelier). Its screens come in a later step: until
 * then its entry in MemoChat's Options, and the hint that leads to it, stay hidden.
 */
export const MOJILAB_READY = false;

/**
 * The very first time only, on this phone and for this account: MemoChat's ⋮ pulses until Options
 * is opened once, then Mojilab's entry there shines until Mojilab is opened once. After that,
 * never again. Kept on the phone (localStorage); where it cannot be kept (private mode), it shows
 * for this visit only.
 */
type Step = "new" | "options-seen" | "done";

const key = (userId: number) => `memochat.mojilab.hint.${userId}`;

function read(userId: number | undefined): Step {
  if (!userId) return "done";
  try {
    const v = localStorage.getItem(key(userId));
    return v === "options-seen" || v === "done" ? v : "new";
  } catch {
    return "new";
  }
}

function write(userId: number, step: Step): void {
  try {
    localStorage.setItem(key(userId), step);
  } catch {
    /* private mode: for this visit only */
  }
}

export function useMojilabHint(userId: number | undefined) {
  const [step, setStep] = useState<Step>(() => read(userId));
  const advance = useCallback(
    (to: Step) => {
      // While Mojilab is hidden, nothing is kept: its first time is still to come.
      if (!userId || !MOJILAB_READY) return;
      setStep((now) => {
        const next = now === "done" || (now === "options-seen" && to === "options-seen") ? now : to;
        if (next !== now) write(userId, next);
        return next;
      });
    },
    [userId],
  );
  return {
    /** ⋮ pulses. */
    dots: MOJILAB_READY && step === "new",
    /** Mojilab's entry shines. */
    entry: MOJILAB_READY && step !== "done",
    /** Options was opened. */
    seenOptions: useCallback(() => advance("options-seen"), [advance]),
    /** Mojilab was opened: the hint is over for good. */
    opened: useCallback(() => advance("done"), [advance]),
  };
}
