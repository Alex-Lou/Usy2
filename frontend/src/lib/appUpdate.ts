import { useEffect, useState, useSyncExternalStore } from "react";
import { apiUrl } from "./api/client";
import { appInfo, isCapacitorApp, phoneApp, type PhoneApp } from "./native";
import { updateThroughWuos } from "./wuos";

/**
 * The Android apps (MemoChat, MemoCat) keep themselves up to date, in two ways:
 * - its screens (the web build inside the APK) come from our own server, in the background:
 *   a new version is downloaded, then used at « Redémarrer » or the next time the app is left
 *   (useLiveUpdate() tells where it stands, shown in Infos)
 *   (Capgo's updater, self-hosted: nothing goes to Capgo, see capacitor.config.ts);
 * - a change of the app itself (rare: a permission, an icon) needs a new APK from GitHub:
 *   the app downloads it in the background, then useApkUpdate() offers it and installApk()
 *   opens Android's installer (Android installs an APK only when the person accepts).
 *   Apps older than this (no ApkInstaller in them) open GitHub's link instead.
 * Both modules load only inside the app.
 */

/** Looked for at launch and each time the app comes back (at most once a minute). */
const CHECK_EVERY_MS = 60_000;

/** What the server offers (built and zipped by scripts/app-bundle.mjs at each deployment). */
interface LatestBundle {
  version: string;
  url: string;
  checksum: string;
}

/**
 * Where MemoChat's screens stand, shown in Infos (and the « Redémarrer » pill when ready),
 * so an update is seen arriving rather than guessed:
 * - upToDate: the server has nothing newer; downloading: a newer version is on its way;
 * - ready: downloaded, used at « Redémarrer » or the next time the app is left;
 * - unreachable: the server could not be asked; failed: the download or the switch failed
 *   (`error` says why).
 */
export interface LiveUpdate {
  apk: string | null; // the installed app's number (APK)
  running: string | null; // the version of the screens running now
  latest: string | null; // the server's
  status: "idle" | "upToDate" | "downloading" | "ready" | "unreachable" | "failed";
  error: string | null;
}

let state: LiveUpdate = { apk: null, running: null, latest: null, status: "idle", error: null };
const listeners = new Set<() => void>();
function setState(patch: Partial<LiveUpdate>): void {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** The app's update state (always idle on the website). */
export function useLiveUpdate(): LiveUpdate {
  return useSyncExternalStore(subscribe, () => state);
}

/** The version of the screens running now (written next to index.html by scripts/app-bundle.mjs). */
async function runningVersion(): Promise<string | null> {
  try {
    const response = await fetch("/app-version.json", { cache: "no-store" });
    return response.ok ? ((await response.json()) as { version?: string }).version ?? null : null;
  } catch {
    return null;
  }
}

const reason = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 160);

let lastCheck = 0;
let readyBundle: { id: string; version: string } | null = null;

async function fetchNewScreens(): Promise<void> {
  if (document.visibilityState !== "visible" || Date.now() - lastCheck < CHECK_EVERY_MS || state.status === "downloading") return;
  lastCheck = Date.now();
  const running = await runningVersion();
  let latest: LatestBundle;
  try {
    const response = await fetch(apiUrl("/app/bundle.json"), { cache: "no-store" });
    if (!response.ok) throw new Error(`réponse ${response.status}`);
    latest = (await response.json()) as LatestBundle;
  } catch (e) {
    setState({ running, status: "unreachable", error: reason(e) });
    return;
  }
  if (!running || !latest.version || latest.version === running) {
    setState({ running, latest: latest.version ?? null, status: "upToDate", error: null }); // (no version: a dev build)
    return;
  }
  if (readyBundle?.version === latest.version) {
    setState({ running, latest: latest.version, status: "ready", error: null });
    return;
  }
  setState({ running, latest: latest.version, status: "downloading", error: null });
  try {
    const { CapacitorUpdater } = await import("@capgo/capacitor-updater");
    const bundle = await CapacitorUpdater.download({ url: apiUrl(latest.url), version: latest.version, checksum: latest.checksum });
    await CapacitorUpdater.next({ id: bundle.id }); // used at « Redémarrer », or when the app is next left
    readyBundle = { id: bundle.id, version: latest.version };
    setState({ status: "ready" });
  } catch (e) {
    setState({ status: "failed", error: reason(e) });
  }
}

/** « Vérifier » in Infos: asks the server now. */
export function checkForNewScreens(): void {
  lastCheck = 0;
  void fetchNewScreens();
}

/** « Redémarrer »: switches to the downloaded screens now (the app reloads on them). */
export async function restartOnNewScreens(): Promise<void> {
  if (!readyBundle) return;
  try {
    const { CapacitorUpdater } = await import("@capgo/capacitor-updater");
    await CapacitorUpdater.set({ id: readyBundle.id });
  } catch (e) {
    setState({ status: "failed", error: reason(e) });
  }
}

/**
 * At start: tells the updater these screens work (without it, it goes back to the previous
 * ones after a few seconds), then looks for newer ones now and when the app comes back.
 */
export function startLiveUpdates(): void {
  if (!isCapacitorApp()) return;
  void import("@capgo/capacitor-updater").then(({ CapacitorUpdater }) => CapacitorUpdater.notifyAppReady()).catch(() => {});
  void appInfo().then((info) => setState({ apk: info?.build ?? null }));
  void fetchNewScreens();
  document.addEventListener("visibilitychange", () => void fetchNewScreens());
}

/** The apps' APKs, published by .github/workflows/android-messenger.yml (tag <app>-v<versionCode>). */
const RELEASES = "https://api.github.com/repos/Alex-Lou/Usy2/releases?per_page=20";
const APK_TAG: Record<PhoneApp, RegExp> = { memochat: /^messenger-v(\d+)$/, memocat: /^memocat-v(\d+)$/ };

interface Release {
  tag_name?: string;
  assets?: { name: string; browser_download_url: string }[];
}

/** The address of this app's newest APK on GitHub (newest releases first), null when none or offline. */
export async function latestApk(app: PhoneApp): Promise<string | null> {
  try {
    const response = await fetch(RELEASES, { headers: { Accept: "application/vnd.github+json" } });
    if (!response.ok) return null;
    const release = ((await response.json()) as Release[]).find((r) => APK_TAG[app].test(r.tag_name ?? ""));
    return release?.assets?.find((a) => a.name.endsWith(".apk"))?.browser_download_url ?? null;
  } catch {
    return null;
  }
}

/** A newer APK of this app: its number, its address on GitHub, and whether the app already holds it. */
export interface ApkUpdate {
  version: number;
  url: string;
  downloaded: boolean;
}

/** The app's own installer (android/<app>/.../ApkInstallerPlugin.java). */
interface ApkInstaller {
  download(options: { url: string; version: number }): Promise<void>;
  install(options: { version: number }): Promise<void>;
  clear(): Promise<void>;
}

let installer: Promise<{ plugin: ApkInstaller } | null> | null = null;

/**
 * The installer, in the apps that have it (since this change), else null. Wrapped: a plugin
 * cannot be a promise's value (it would be taken for a promise itself).
 */
function apkInstaller(): Promise<{ plugin: ApkInstaller } | null> {
  installer ??= import("@capacitor/core")
    .then(({ Capacitor, registerPlugin }) => (Capacitor.isPluginAvailable("ApkInstaller") ? { plugin: registerPlugin<ApkInstaller>("ApkInstaller") } : null))
    .catch(() => null);
  return installer;
}

let newerApk: Promise<ApkUpdate | null> | null = null;

/**
 * Once per launch: a newer APK of this app than this one, downloaded in the background when the
 * app can install it itself, else null (and what an earlier launch downloaded goes).
 */
function findNewerApk(): Promise<ApkUpdate | null> {
  newerApk ??= (async () => {
    try {
      const [info, app] = await Promise.all([appInfo(), phoneApp()]);
      if (!info || !app) return null;
      const response = await fetch(RELEASES, { headers: { Accept: "application/vnd.github+json" } });
      if (!response.ok) return null;
      for (const release of (await response.json()) as Release[]) {
        const tag = APK_TAG[app].exec(release.tag_name ?? "");
        if (!tag) continue; // another app's release
        const apk = release.assets?.find((a) => a.name.endsWith(".apk"));
        const version = Number(tag[1]);
        if (!apk || version <= Number(info.build)) break; // this app's newest is the one installed
        const update = { version, url: apk.browser_download_url, downloaded: false };
        const own = await apkInstaller();
        if (!own) return update; // an older app: GitHub's link
        try {
          await own.plugin.download({ url: update.url, version });
          return { ...update, downloaded: true };
        } catch {
          return update; // not downloaded (network): GitHub's link
        }
      }
      void apkInstaller().then((own) => own?.plugin.clear()).catch(() => {});
      return null;
    } catch {
      return null; // offline: next launch
    }
  })();
  return newerApk;
}

/**
 * The pill's tap: through WuOS when the phone has it (it fetches and installs our apps, see
 * lib/wuos.ts); else Android's installer on the downloaded APK (it asks the person; the first
 * time, also to let the app install), else GitHub's link, opened in the browser.
 */
export async function installApk(update: ApkUpdate): Promise<void> {
  if (await updateThroughWuos()) return;
  const own = update.downloaded ? await apkInstaller() : null;
  try {
    if (own) return await own.plugin.install({ version: update.version });
  } catch {
    // gone from the cache: GitHub's link below
  }
  window.location.assign(update.url);
}

/** In the apps, a newer APK of this one to install, else null (always null on the website). */
export function useApkUpdate(): ApkUpdate | null {
  const [update, setUpdate] = useState<ApkUpdate | null>(null);
  useEffect(() => {
    if (!isCapacitorApp()) return;
    let alive = true;
    void findNewerApk().then((found) => alive && setUpdate(found));
    return () => {
      alive = false;
    };
  }, []);
  return update;
}
