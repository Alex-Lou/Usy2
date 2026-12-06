import { useEffect } from "react";

/** While MemoChat (or Mojilab, alone) is on screen, the whole page wears its look (see messages.css). */
export function useMessagesLook() {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("msg-mode");
    return () => root.classList.remove("msg-mode");
  }, []);
}
