import { useEffect, useState } from "react";
import { useAuth } from "../../features/auth/useAuth";
import { NeonScreen } from "../ui/NeonCat";

/** Long enough for the cat to be drawn whole, open its eyes and blink once (neon.css, on the page's clock). */
const BOOT_MIN_MS = 2600;
/** The fade towards the app (neon.css: .neon-leaving). */
const FADE_MS = 350;

/** Shown once per start of the app: coming back from the background, the page is still there and this stays false. */
let done = false;

/**
 * The neon cat when the app starts (it was closed): over everything until it is drawn whole
 * (BOOT_MIN_MS from the page's start) and the account is checked, then a fade to the app. Never
 * again while the app stays open, in the background or not. It carries on index.html's cat.
 */
export function BootSplash() {
  const { loading } = useAuth();
  const [phase, setPhase] = useState<"on" | "leaving" | "gone">(done ? "gone" : "on");

  useEffect(() => {
    if (phase !== "on" || loading) return;
    const t = window.setTimeout(() => setPhase("leaving"), Math.max(0, BOOT_MIN_MS - performance.now()));
    return () => window.clearTimeout(t);
  }, [phase, loading]);

  useEffect(() => {
    if (phase !== "leaving") return;
    done = true;
    const t = window.setTimeout(() => setPhase("gone"), FADE_MS);
    return () => window.clearTimeout(t);
  }, [phase]);

  if (phase === "gone") return null;
  const app = document.documentElement.dataset.boot === "chat" ? "MemoChat" : "MemoCat";
  return <NeonScreen app={app} over leaving={phase === "leaving"} />;
}
