import { useEffect, useState, useSyncExternalStore } from "react";
import { apiUrl } from "./api/client";
import { appInfo, isCapacitorApp, phoneApp, type PhoneApp } from "./native";
import { updateThroughWuos } from "./wuos";

/**
 * The Android apps (MemoChat, MemoCat) keep themselves up to date, in two ways:
 * - its screens (the web build inside the APK) come from our own server, in the background:
 *   a new version is downloaded, then used at « Redémarrer » or at the next launch, while the
 *   neon cat is on (never when the app is left: in the background Android pauses it, the new
 *   screens could not say in time that they work, and the updater went back and forth)
 *   (useLiveUpdate() tells where it stands, shown in Infos)
 *   (Capgo's updater, self-hosted: nothing goes to Capgo, see capacitor.config.ts);
 * - a change of the app itself (rare: a permission, an icon) needs a new APK, from our server
 *   (apps.DOMAIN, its size and SHA-256 checked), else from GitHub: the app downloads it in the
 *   background, then useApkUpdate() offers it and installApk() opens Android's installer
 *   (Android installs an APK only when the person accepts, and only if signed like the app).
 *   Apps older than this (no ApkInstaller in them) open the APK's link instead.
 * Both modules load only inside the app.
 */

/** Looked for at launch and each time the app comes back (at most once a minute). */
const CHECK_EVERY_MS = 60_000;
/** « Redémarrer » reloads the app at once: still running this long after, it did not happen. */
const STILL_HERE_MS = 15_000;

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
 * - restarting: « Redémarrer » touched, the app reloads on them;
 * - unreachable: the server could not be asked; failed: the download or the switch failed
 *   (`error` says why).
 */
export interface LiveUpdate {
  apk: string | null; // the installed app's number (APK)
  running: string | null; // the version of the screens running now
  latest: string | null; // the server's
  status: "idle" | "upToDate" | "downloading" | "ready" | "restarting" | "unreachable" | "failed";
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

/** The screens downloaded, kept for the next launch (this phone). `tried`: already switched to once. */
const READY_KEY = "memocat.liveUpdate.ready";
/** A version that did not start (the updater went back): not downloaded again. */
const FAILED_KEY = "memocat.liveUpdate.failed";
interface Kept {
  id: string;
  version: string;
  tried?: boolean;
}
function readKept(): Kept | null {
  try {
    const v = JSON.parse(localStorage.getItem(READY_KEY) ?? "null") as Kept | null;
    return v && typeof v.id === "string" && typeof v.version === "string" ? v : null;
  } catch {
    return null;
  }
}
function keep(v: Kept | null): void {
  try {
    if (v) localStorage.setItem(READY_KEY, JSON.stringify(v));
    else localStorage.removeItem(READY_KEY);
  } catch {
    /* private storage refused: « Redémarrer » still works */
  }
}
function failedVersion(): string | null {
  try {
    return localStorage.getItem(FAILED_KEY);
  } catch {
    return null;
  }
}

async function fetchNewScreens(): Promise<void> {
  if (document.visibilityState !== "visible" || Date.now() - lastCheck < CHECK_EVERY_MS || state.status === "downloading" || state.status === "restarting") return;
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
  if (readyBundle?.version === latest.version || failedVersion() === latest.version) {
    setState({ running, latest: latest.version, status: "ready", error: null });
    return;
  }
  setState({ running, latest: latest.version, status: "downloading", error: null });
  try {
    const { CapacitorUpdater } = await import("@capgo/capacitor-updater");
    const bundle = await CapacitorUpdater.download({ url: apiUrl(latest.url), version: latest.version, checksum: latest.checksum });
    readyBundle = { id: bundle.id, version: latest.version }; // used at « Redémarrer », or at the next launch
    keep(readyBundle);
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

/**
 * « Redémarrer »: switches to the downloaded screens now (the app reloads on them). Meanwhile
 * « restarting »: the neon cat says « Mise à jour… » over everything (UpdatingScreen).
 */
export async function restartOnNewScreens(): Promise<void> {
  if (!readyBundle) return;
  setState({ status: "restarting", error: null });
  try {
    const { CapacitorUpdater } = await import("@capgo/capacitor-updater");
    keep({ ...readyBundle, tried: true }); // (if they do not start, that version is left)
    await CapacitorUpdater.set({ id: readyBundle.id });
    // It reloads at once. Still here long after: never stuck under the cat, the button comes back.
    window.setTimeout(() => setState({ status: "ready" }), STILL_HERE_MS);
  } catch (e) {
    setState({ status: "failed", error: reason(e) });
  }
}

/**
 * At start: tells the updater these screens work (without it, it goes back to the previous
 * ones after a few seconds). Screens downloaded before: switched to now, the app in front and
 * the neon cat on (once: back on these, they did not start, and that version is left). Then
 * looks for newer ones now and when the app comes back.
 */
export function startLiveUpdates(): void {
  if (!isCapacitorApp()) return;
  void import("@capgo/capacitor-updater")
    .then(async ({ CapacitorUpdater }) => {
      await CapacitorUpdater.notifyAppReady();
      const current = (await CapacitorUpdater.current()).bundle;
      // Nothing waits for the app to be left any more (an older version asked for it).
      await CapacitorUpdater.next({ id: current.id }).catch(() => {});
      const kept = readKept();
      if (!kept) return;
      if (kept.id === current.id) return keep(null); // switched to, and started: done
      if (kept.tried) {
        try {
          localStorage.setItem(FAILED_KEY, kept.version);
        } catch {
          /* then it may be tried again once */
        }
        return keep(null);
      }
      if (document.visibilityState !== "visible") return; // only in front
      keep({ ...kept, tried: true });
      setState({ status: "restarting", error: null });
      try {
        await CapacitorUpdater.set({ id: kept.id }); // the app reloads on them, under the neon cat
        window.setTimeout(() => setState({ status: "idle" }), STILL_HERE_MS); // (still here: never stuck under the cat)
      } catch (e) {
        keep(null);
        setState({ status: "failed", error: reason(e) });
      }
    })
    .catch(() => {});
  void appInfo().then((info) => setState({ apk: info?.build ?? null }));
  void fetchNewScreens();
  document.addEventListener("visibilitychange", () => void fetchNewScreens());
}

/**
 * The apps' APKs, published by .github/workflows/android-messenger.yml: first on our own server
 * (apps.DOMAIN, deploy/Caddyfile: <app>/latest.json and the APK it names), and on GitHub (tag
 * <app>-v<versionCode>), read only when our server does not answer as expected.
 */
const OUR_APPS = "https://apps.memocat.fr";
const RELEASES = "https://api.github.com/repos/Alex-Lou/Usy2/releases?per_page=20";
const APK_TAG: Record<PhoneApp, RegExp> = { memochat: /^messenger-v(\d+)$/, memocat: /^memocat-v(\d+)$/, mojilab: /^mojilab-v(\d+)$/ };

interface Release {
  tag_name?: string;
  assets?: { name: string; browser_download_url: string }[];
}

/** An APK found: its number and address; from our server, also its size and SHA-256 (checked by the installer). */
interface FoundApk {
  version: number;
  url: string;
  sha256?: string;
  size?: number;
}

/** This app's newest APK on our server, or null (none, offline, slow, or not as expected: then GitHub). */
async function latestOnOurServer(app: PhoneApp): Promise<FoundApk | null> {
  const abort = new AbortController();
  const timer = window.setTimeout(() => abort.abort(), 5000);
  try {
    const response = await fetch(`${OUR_APPS}/${app}/latest.json`, { cache: "no-store", signal: abort.signal });
    if (!response.ok) return null;
    const latest = (await response.json()) as { build?: unknown; apk?: unknown; sha256?: unknown; size?: unknown };
    const { build, apk, sha256, size } = latest;
    if (typeof build !== "number" || !Number.isInteger(build) || build <= 0) return null;
    if (typeof apk !== "string" || !/^[A-Za-z0-9._-]+\.apk$/.test(apk) || apk.includes("..")) return null;
    if (typeof sha256 !== "string" || !/^[0-9a-f]{64}$/.test(sha256)) return null;
    if (typeof size !== "number" || !Number.isInteger(size) || size <= 0) return null;
    return { version: build, url: `${OUR_APPS}/${app}/${apk}`, sha256, size };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/** This app's newest APK on GitHub (newest releases first), or null (none, offline). */
async function latestOnGitHub(app: PhoneApp): Promise<FoundApk | null> {
  try {
    const response = await fetch(RELEASES, { headers: { Accept: "application/vnd.github+json" } });
    if (!response.ok) return null;
    for (const release of (await response.json()) as Release[]) {
      const tag = APK_TAG[app].exec(release.tag_name ?? "");
      if (!tag) continue; // another app's release
      const apk = release.assets?.find((a) => a.name.endsWith(".apk"));
      return apk ? { version: Number(tag[1]), url: apk.browser_download_url } : null;
    }
    return null;
  } catch {
    return null;
  }
}

/** This app's newest APK: on our server, else on GitHub. */
async function latestFound(app: PhoneApp): Promise<FoundApk | null> {
  return (await latestOnOurServer(app)) ?? (await latestOnGitHub(app));
}

/** The address of this app's newest APK (our server, else GitHub), null when none or offline. */
export async function latestApk(app: PhoneApp): Promise<string | null> {
  return (await latestFound(app))?.url ?? null;
}

/** A newer APK of this app: its number, its address, and whether the app already holds it. */
export interface ApkUpdate {
  version: number;
  url: string;
  downloaded: boolean;
}

/** The app's own installer (android/<app>/.../ApkInstallerPlugin.java). */
interface ApkInstaller {
  download(options: { url: string; version: number; sha256?: string; size?: number }): Promise<void>;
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
      const found = await latestFound(app);
      if (!found) return null; // offline: next launch
      if (found.version <= Number(info.build)) {
        // this app's newest is the one installed: what an earlier launch downloaded goes
        void apkInstaller().then((own) => own?.plugin.clear()).catch(() => {});
        return null;
      }
      const own = await apkInstaller();
      if (!own) return { version: found.version, url: found.url, downloaded: false }; // an older app: the link
      const download = async (apk: FoundApk): Promise<ApkUpdate> => {
        await own.plugin.download({ url: apk.url, version: apk.version, sha256: apk.sha256, size: apk.size });
        return { version: apk.version, url: apk.url, downloaded: true };
      };
      try {
        return await download(found);
      } catch {
        // not downloaded: network, not the announced file, or an installer older than our server (GitHub only)
      }
      // From our server: GitHub's, as before our server (never our file unchecked).
      const fallback = found.sha256 ? await latestOnGitHub(app) : found;
      if (!fallback || fallback.version <= Number(info.build)) return null;
      if (fallback !== found) {
        try {
          return await download(fallback);
        } catch {
          // not downloaded (network): its link
        }
      }
      return { version: fallback.version, url: fallback.url, downloaded: false };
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
