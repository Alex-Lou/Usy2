import type { CapacitorConfig } from "@capacitor/cli";

/**
 * « Messages », the chat as a real Android app (Capacitor), independent of Chrome:
 * the web build (dist/) ships inside the APK and opens straight on /messages.
 * The API address is baked in at build time (VITE_API_URL=https://<domain>).
 * Built and signed by .github/workflows/android-messenger.yml.
 */
const config: CapacitorConfig = {
  appId: "com.memocat.messenger",
  appName: "Messages β",
  webDir: "dist",
  server: { appStartPath: "/messages" },
  android: { path: "../android/messenger" },
};

export default config;
