import { useEffect, useRef } from "react";

/**
 * While something is open (a sheet, a drawer), the phone's back button closes it, nothing else: one
 * step is added to the history when it opens, and taken off again when it closes another way. The
 * app's back button (lib/native.ts) and the browser's are both a « history back », so both close it.
 * The step is added a moment after opening (never twice when React mounts it twice in development).
 */
export function useBackCloses(open: boolean, close: () => void): void {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open) return;
    const id = `${Date.now()}-${Math.random()}`;
    let pushed = false;
    const t = window.setTimeout(() => {
      window.history.pushState({ ...window.history.state, sheet: id }, "");
      pushed = true;
    }, 0);
    const onPop = () => {
      if (pushed && window.history.state?.sheet !== id) {
        pushed = false; // our step is gone: the back button
        closeRef.current();
      }
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("popstate", onPop);
      if (pushed && window.history.state?.sheet === id) window.history.back(); // closed another way: our step goes too
    };
  }, [open]);
}
