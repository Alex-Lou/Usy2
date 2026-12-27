import { useEffect, useState } from "react";

/**
 * True while the page is on the screen: false with the app in the background, the screen off, the
 * tab hidden. A clock (setInterval) waits on it, so nothing ticks out of sight.
 */
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => document.visibilityState === "visible");
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return visible;
}
