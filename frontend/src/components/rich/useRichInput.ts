import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";

/**
 * Text state + ref for a box that can receive emojis at the caret position
 * (shared by the comment box and the chat box). While the picker is open the
 * box is not focused (the picker replaces the phone keyboard), so the caret is
 * remembered instead of re-focusing — which would pop the keyboard back up.
 */
export function useRichInput<T extends HTMLInputElement | HTMLTextAreaElement>() {
  const [text, setTextState] = useState("");
  const ref = useRef<T>(null);
  const textRef = useRef(text); // latest value, also between quick successive inserts
  const caret = useRef<number | null>(null);

  const setText = useCallback((value: string) => {
    textRef.current = value;
    setTextState(value);
  }, []);

  const insert = useCallback(
    (value: string) => {
      const el = ref.current;
      const current = textRef.current;
      const focused = !!el && document.activeElement === el;
      const start = focused ? el.selectionStart ?? current.length : Math.min(caret.current ?? current.length, current.length);
      const end = focused ? el.selectionEnd ?? start : start;
      const pos = start + value.length;
      caret.current = pos;
      setText(current.slice(0, start) + value + current.slice(end));
      if (focused) requestAnimationFrame(() => el.setSelectionRange(pos, pos));
    },
    [setText],
  );

  // Typing or moving the caret by hand updates the remembered position.
  const rememberCaret = useCallback(() => {
    caret.current = ref.current?.selectionStart ?? null;
  }, []);

  return { text, setText, ref, insert, rememberCaret };
}

/** Grows a textarea with its content, up to `maxPx` (then it scrolls). */
export function useAutoGrow(ref: RefObject<HTMLTextAreaElement>, text: string, maxPx = 132): void {
  const length = useRef(text.length);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Measured again from nothing only when text went away (it may shrink): each letter typed
    // would otherwise lay the whole screen out twice (a lagging keyboard on a modest phone).
    if (text.length < length.current) el.style.height = "auto";
    length.current = text.length;
    const h = `${Math.min(el.scrollHeight, maxPx)}px`;
    if (el.style.height !== h) el.style.height = h;
    // It scrolls only once taller than its maximum (no bar on a box that fits its text).
    el.style.overflowY = el.scrollHeight > maxPx ? "auto" : "hidden";
  }, [text, ref, maxPx]);
}

// On phones Enter adds a line (the send button sends); with a keyboard, Enter sends. A phone is told
// by its touch screen, or by being an Android or an iPhone: some Android phones report a « fine »
// pointer, and the Enter that ends a keyboard's dictation then sent the message by itself.
const touchFirst =
  typeof window !== "undefined" &&
  (!!window.matchMedia?.("(pointer: coarse)").matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent));

export function isSendKey(e: KeyboardEvent<HTMLTextAreaElement>): boolean {
  // 229: the keyboard is still busy (composing, dictating): never a send.
  return e.key === "Enter" && !e.shiftKey && !touchFirst && !e.nativeEvent.isComposing && e.keyCode !== 229;
}
