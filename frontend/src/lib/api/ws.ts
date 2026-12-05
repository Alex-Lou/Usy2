const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8080";

/**
 * WebSocket endpoint for STOMP. Cross-origin dev derives it from the configured
 * API URL; same-origin production (VITE_API_URL="") derives it from the page.
 * Shared by every STOMP client (chat, games, notifications).
 */
export function wsUrl(): string {
  if (API_URL) {
    return API_URL.replace(/^http/, "ws") + "/ws";
  }
  const proto = window.location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${window.location.host}/ws`;
}

/** How long the app may stay out of sight before its live connections close. */
const HIDDEN_GRACE_MS = 30_000;
/** A call going on (ringing or talking): the connections stay, even out of sight. */
let held = false;

/** Set by the calls (useCall): while true, nothing closes. */
export function holdConnections(on: boolean): void {
  held = on;
}

/**
 * The app out of sight (another app, the screen off) for 30 s: `close` runs, so no connection keeps
 * the phone busy while the push notifications take over. During a call it waits for the call to end.
 * Back on screen before: nothing happens; the caller reopens on its return.
 * @return a function that stops watching
 */
export function closeWhenLongHidden(close: () => void): () => void {
  let timer: number | null = null;
  const check = () => {
    timer = null;
    if (document.visibilityState !== "hidden") return;
    if (held) timer = window.setTimeout(check, HIDDEN_GRACE_MS);
    else close();
  };
  const onVisibility = () => {
    if (document.visibilityState === "hidden") {
      timer ??= window.setTimeout(check, HIDDEN_GRACE_MS);
    } else if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
  };
  onVisibility(); // opened out of sight (a push woke the app)
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    document.removeEventListener("visibilitychange", onVisibility);
    if (timer !== null) window.clearTimeout(timer);
  };
}
