import { apiRequest, getToken } from "./api/client";
import { liteOn } from "./lite";
import { phoneApp } from "./native";
import { noteDiag } from "./diag";

/*
 * ⏱ The app's freezes (over 200 ms) on this phone, told to the server now and then (perf/LagService):
 * to see what really lags, on which screen. Only when, the screen's path (numbers left out, never
 * what is shown) and how long; read in WuOS's console alone. The phone's own measure (long tasks):
 * nothing runs to watch, it costs nothing. Where it does not exist: nothing at all.
 */
const LONGEST_KEPT = 50; // waiting to be told; more: the oldest go
const SEND_EVERY_MS = 5 * 60_000;
const AT_LEAST_MS = 200;

interface Lag {
  at: string;
  screen: string;
  ms: number;
}

let waiting: Lag[] = [];

/** The screen's path, without what identifies (ids, names): « /messages/42 » → « /messages/:id » (our routes are lowercase words). */
export function screenOf(path: string): string {
  const parts = path
    .split("/")
    .filter(Boolean)
    .map((p) => (/^[a-z][a-z-]{0,23}$/.test(p) ? p : ":id"));
  return ("/" + parts.join("/")).slice(0, 60);
}

async function send(): Promise<void> {
  if (!waiting.length || !getToken()) return;
  const items = waiting;
  waiting = [];
  try {
    const app = (await phoneApp()) ?? "web";
    await apiRequest<void>("/api/perf/lags", { method: "POST", body: { app, lite: liteOn(), items } });
  } catch {
    /* not told: nothing kept, it was only a measure */
  }
}

export function watchLags(): void {
  const types = typeof PerformanceObserver !== "undefined" ? PerformanceObserver.supportedEntryTypes ?? [] : [];
  if (!types.includes("longtask")) return;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (entry.duration < AT_LEAST_MS) continue;
      waiting.push({ at: new Date().toISOString(), screen: screenOf(location.pathname), ms: Math.min(60_000, Math.round(entry.duration)) });
      noteDiag({ at: Date.now(), kind: "freeze", what: screenOf(location.pathname), ms: Math.round(entry.duration) });
      if (waiting.length > LONGEST_KEPT) waiting.shift();
    }
  }).observe({ type: "longtask", buffered: true });
  window.setInterval(() => void send(), SEND_EVERY_MS);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void send();
  });
}
