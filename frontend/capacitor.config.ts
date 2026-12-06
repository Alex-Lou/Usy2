import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The Android apps built from this web code (Capacitor), independent of Chrome:
 * the web build (dist/) ships inside each APK, only the page they open on differs.
 * MEMOCAT_APP picks one (default: MemoChat): MEMOCAT_APP=memocat npx cap sync android.
 * The API address is baked in at build time (VITE_API_URL=https://<domain>).
 * Built and signed by .github/workflows/android-messenger.yml.
 */
const APPS = {
  /** « MemoChat », the conversation alone. */
  memochat: { appId: "com.memocat.messenger", appName: "MemoChat", start: "/messages", dir: "../android/messenger" },
  /** « MemoCat », everything (src/lib/native.ts knows its package: MEMOCAT_PACKAGE). */
  memocat: { appId: "com.memocat.mobile", appName: "MemoCat", start: "/", dir: "../android/memocat" },
  /** « Mojilab », the stickers and kaomoji workshop alone (src/features/mojilab/app). */
  mojilab: { appId: "com.memocat.mojilab", appName: "Mojilab", start: "/mojilab", dir: "../android/mojilab" },
} as const;

const name = (process.env.MEMOCAT_APP ?? "memochat") as keyof typeof APPS;
const app = APPS[name];
if (!app) throw new Error(`MEMOCAT_APP : ${Object.keys(APPS).join(" ou ")}`);

const config: CapacitorConfig = {
  appId: app.appId,
  appName: app.appName,
  webDir: "dist",
  server: { appStartPath: app.start },
  android: { path: app.dir },
  plugins: {
    // Live updates from our own server only (see src/lib/appUpdate.ts): no automatic checks,
    // and nothing sent to Capgo's servers (no update, channel or statistics calls).
    CapacitorUpdater: { autoUpdate: false, updateUrl: "", channelUrl: "", statsUrl: "" },
  },
};

export default config;
