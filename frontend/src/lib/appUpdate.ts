import { useEffect, useState } from "react";
import { apiUrl } from "./api/client";
import { isCapacitorApp } from "./native";

/**
 * MemoChat (the Android app) keeps itself up to date, in two ways:
 * - its screens (the web build inside the APK) come from our own server, in the background:
 *   a new version is downloaded, then used the next time the app is left or reopened
 *   (Capgo's updater, self-hosted: nothing goes to Capgo, see capacitor.config.ts);
 * - a change of the app itself (rare: a permission, an icon) needs a new APK from GitHub:
 *   useApkUpdate() offers it (Android installs an APK only when the person accepts).
 * Both modules load only inside the app.
 */

const CHECK_EVERY_MS = 30 * 60_000;

/** What the server offers (built and zipped by scripts/app-bundle.mjs at each deployment). */
interface LatestBundle {
  version: string;
  url: string;
  checksum: string;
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

let lastCheck = 0;
let downloaded: string | null = null;

async function fetchNewScreens(): Promise<void> {
  if (document.visibilityState !== "visible" || Date.now() - lastCheck < CHECK_EVERY_MS) return;
  lastCheck = Date.now();
  try {
    const [running, response] = await Promise.all([runningVersion(), fetch(apiUrl("/app/bundle.json"), { cache: "no-store" })]);
    if (!running || !response.ok) return; // no version (dev build) or nothing on the server
    const latest = (await response.json()) as LatestBundle;
    if (!latest.version || latest.version === running || latest.version === downloaded) return;
    const { CapacitorUpdater } = await import("@capgo/capacitor-updater");
    const bundle = await CapacitorUpdater.download({ url: apiUrl(latest.url), version: latest.version, checksum: latest.checksum });
    await CapacitorUpdater.next({ id: bundle.id }); // used when the app is next left or reopened
    downloaded = latest.version;
  } catch {
    /* offline, or the download failed: tried again later */
  }
}

/**
 * At start: tells the updater these screens work (without it, it goes back to the previous
 * ones after a few seconds), then looks for newer ones now and when the app comes back.
 */
export function startLiveUpdates(): void {
  if (!isCapacitorApp()) return;
  void import("@capgo/capacitor-updater").then(({ CapacitorUpdater }) => CapacitorUpdater.notifyAppReady()).catch(() => {});
  void fetchNewScreens();
  document.addEventListener("visibilitychange", () => void fetchNewScreens());
}

/** MemoChat's APKs, published by .github/workflows/android-messenger.yml (tag messenger-v<versionCode>). */
const RELEASES = "https://api.github.com/repos/Alex-Lou/Usy2/releases?per_page=20";
const APK_TAG = /^messenger-v(\d+)$/;

interface Release {
  tag_name?: string;
  assets?: { name: string; browser_download_url: string }[];
}

let newerApk: Promise<string | null> | null = null;

/** Once per launch: the download address of a newer MemoChat APK than this one, else null. */
function findNewerApk(): Promise<string | null> {
  newerApk ??= (async () => {
    try {
      const { App } = await import("@capacitor/app");
      const installed = Number((await App.getInfo()).build);
      const response = await fetch(RELEASES, { headers: { Accept: "application/vnd.github+json" } });
      if (!response.ok) return null;
      for (const release of (await response.json()) as Release[]) {
        const tag = APK_TAG.exec(release.tag_name ?? "");
        if (!tag) continue; // another release (the website's Messages app)
        const apk = release.assets?.find((a) => a.name.endsWith(".apk"));
        return Number(tag[1]) > installed && apk ? apk.browser_download_url : null; // the newest MemoChat one
      }
      return null;
    } catch {
      return null; // offline: next launch
    }
  })();
  return newerApk;
}

/** In MemoChat, the address of a newer APK to install, else null (always null on the website). */
export function useApkUpdate(): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!isCapacitorApp()) return;
    let alive = true;
    void findNewerApk().then((found) => alive && setUrl(found));
    return () => {
      alive = false;
    };
  }, []);
  return url;
}
