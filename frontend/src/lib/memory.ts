/**
 * Caches given back: at once when Android runs short of memory (the shells' onTrimMemory sends the
 * window event TRIM_EVENT), and after a few minutes out of sight. Each cache says here what to drop;
 * it fills again on demand, nothing visible changes.
 */
export const TRIM_EVENT = "usytrimmemory";
const AWAY_MS = 3 * 60_000;

const releases = new Set<() => void>();
let installed = false;
let away = 0;

/** What a cache drops when memory is given back; returns its unsubscription. */
export function onMemoryTrim(release: () => void): () => void {
  install();
  releases.add(release);
  return () => releases.delete(release);
}

/** Every registered cache emptied, now. */
export function trimMemory(): void {
  for (const release of releases) {
    try {
      release();
    } catch {
      // one that fails does not keep the others
    }
  }
}

function install() {
  if (installed || typeof document === "undefined") return;
  installed = true;
  window.addEventListener(TRIM_EVENT, trimMemory);
  // Out of sight for a while: one timer, cleared on the return (not a clock).
  document.addEventListener("visibilitychange", () => {
    window.clearTimeout(away);
    away = document.visibilityState === "hidden"
      ? window.setTimeout(() => document.visibilityState === "hidden" && trimMemory(), AWAY_MS)
      : 0;
  });
}
