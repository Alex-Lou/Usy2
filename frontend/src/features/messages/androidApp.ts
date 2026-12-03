import { isNativeApp } from "../../lib/native";

/**
 * MemoChat, the Android app (android/messenger), offered on the sign-in page to an Android phone
 * that is not already in one of the apps. The link goes to its newest APK, found the way the apps
 * find their updates (lib/appUpdate.ts: latestApk); until then, or offline, to its releases.
 */
export const MEMOCHAT_RELEASES_URL = "https://github.com/Alex-Lou/Usy2/releases?q=messenger&expanded=true";

/** On an Android phone, in the browser: worth a « Installer l'app MemoChat ». */
export const offerAndroidApp = typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent) && !isNativeApp();
