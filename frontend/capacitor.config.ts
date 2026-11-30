import type { CapacitorConfig } from "@capacitor/cli";

/**
 * « MemoChat », the chat as a real Android app (Capacitor), independent of Chrome:
 * the web build (dist/) ships inside the APK and opens straight on /messages.
 * The API address is baked in at build time (VITE_API_URL=https://<domain>).
 * Built and signed by .github/workflows/android-messenger.yml.
 */
const config: CapacitorConfig = {
  appId: "com.memocat.messenger",
  appName: "MemoChat",
  webDir: "dist",
  server: { appStartPath: "/messages" },
  android: { path: "../android/messenger" },
  plugins: {
    // Live updates from our own server only (see src/lib/appUpdate.ts): no automatic checks,
    // and nothing sent to Capgo's servers (no update, channel or statistics calls).
    CapacitorUpdater: { autoUpdate: false, updateUrl: "", channelUrl: "", statsUrl: "" },
  },
};

export default config;
