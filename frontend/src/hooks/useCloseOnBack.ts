import { useEffect, useRef } from "react";

let steps = 0;

/**
 * A full-screen view (a photo, a slideshow) as one step of the history while `open`: the
 * phone's back button (or the browser's) closes it and stays where it was opened, like its ✕.
 * Closed another way (✕, a tap beside it), its step goes too. The address does not change, and
 * the router's own state is kept on the step (MessagesApp reads its idx).
 */
export function useCloseOnBack(open: boolean, onClose: () => void): void {
  const close = useRef(onClose);
  close.current = onClose;
  const step = useRef<number | null>(null); // this view's step, while it is in the history
  const shown = useRef(false);

  useEffect(() => {
    if (!open) return;
    shown.current = true;
    if (step.current === null) {
      step.current = ++steps;
      window.history.pushState({ ...window.history.state, overlay: step.current }, "");
    }
    const onBack = () => {
      if (window.history.state?.overlay === step.current) return; // back from a view opened over this one
      step.current = null; // its step is gone
      close.current();
    };
    window.addEventListener("popstate", onBack);
    return () => {
      shown.current = false;
      window.removeEventListener("popstate", onBack);
      // Closed another way: its step goes too. A moment later, as React's strict mode (in
      // development) only unmounts it to mount it again at once.
      window.setTimeout(() => {
        if (shown.current || step.current === null) return;
        if (window.history.state?.overlay === step.current) window.history.back();
        step.current = null;
      });
    };
  }, [open]);
}
