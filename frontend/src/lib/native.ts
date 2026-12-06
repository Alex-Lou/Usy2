/**
 * The same web code also runs inside native apps: MemoCat (Tauri, see src-tauri/)
 * and, on Android, MemoChat and MemoCat (Capacitor, see capacitor.config.ts). These helpers
 * cover the few places where an app must behave differently from the browser/PWA.
 */
function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

/**
 * MemoChat, the Android app (Capacitor): its native bridge defines window.Capacitor
 * before the page runs (no import: the website stays lighter).
 */
export function isCapacitorApp(): boolean {
  const capacitor = typeof window !== "undefined" ? (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor : undefined;
  return capacitor?.isNativePlatform?.() === true;
}

export function isNativeApp(): boolean {
  return isTauri() || isCapacitorApp();
}

/** The phone apps built from this code (see capacitor.config.ts). */
export type PhoneApp = "memochat" | "memocat" | "mojilab";
/** Their Android packages (capacitor.config.ts: APPS.<app>.appId). */
const PACKAGES: Record<string, PhoneApp> = {
  "com.memocat.messenger": "memochat",
  "com.memocat.mobile": "memocat",
  "com.memocat.mojilab": "mojilab",
};

let info: Promise<{ id: string; build: string } | null> | null = null;

/** The installed app's Android package and build number, asked once; null on the website. */
export function appInfo(): Promise<{ id: string; build: string } | null> {
  info ??= isCapacitorApp()
    ? import("@capacitor/app").then(({ App }) => App.getInfo()).then(({ id, build }) => ({ id, build })).catch(() => null)
    : Promise.resolve(null);
  return info;
}

/** Which phone app this is; null on the website. An unknown package is taken for MemoChat, as before. */
export async function phoneApp(): Promise<PhoneApp | null> {
  const app = await appInfo();
  return app && (PACKAGES[app.id] ?? "memochat");
}

/** Leaves the app for the phone's home screen (in a browser: nothing). */
export function leaveApp(): void {
  if (!isCapacitorApp()) return;
  void import("@capacitor/app").then(({ App }) => App.minimizeApp()).catch(() => {});
}

/**
 * In the Android app (Capacitor), the phone's back button works as in a browser:
 * one page back (e.g. from Anya's profile to Messages), and from the first page the
 * app goes to the background. Messages relies on it (see closeView in MessagesApp).
 * Loaded only inside the app, so the website does not carry the plugin.
 */
export function handleBackButtonNatively(): void {
  if (!isCapacitorApp()) return;
  void import("@capacitor/app")
    .then(({ App }) => App.addListener("backButton", ({ canGoBack }) => (canGoBack ? window.history.back() : void App.minimizeApp())))
    .catch(() => {});
}

/**
 * In the Tauri app, web links meant for another tab (target=_blank or another site)
 * open in the phone's browser or the matching app, instead of doing nothing.
 * Only http(s) links are handed over.
 */
export function openExternalLinksNatively(): void {
  if (!isTauri()) return;
  document.addEventListener(
    "click",
    (e) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || e.defaultPrevented) return;
      let url: URL;
      try {
        url = new URL(a.href, window.location.href);
      } catch {
        return;
      }
      const external = url.origin !== window.location.origin || a.target === "_blank";
      if (!external || (url.protocol !== "http:" && url.protocol !== "https:")) return;
      e.preventDefault();
      void import("@tauri-apps/plugin-opener").then(({ openUrl }) => openUrl(url.href)).catch(() => {});
    },
    true,
  );
}
