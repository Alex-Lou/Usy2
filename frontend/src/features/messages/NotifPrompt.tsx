import { useEffect, useState } from "react";
import { isCapacitorApp } from "../../lib/native";
import { ensureNativePush, nativePermission, nativePushFailure, requestNativePermission } from "../notifications/nativePush";
import { ensurePushSubscription, pushSupported } from "../notifications/push";
import { enableSystemNotifications } from "../notifications/systemNotify";

type State = "checking" | "on" | "ask" | "blocked" | "failed";

/** A failed registration is tried again by itself: soon once (unseen), then every few minutes. */
const FIRST_RETRY_MS = 10_000;
const RETRY_MS = 2 * 60_000;

/**
 * A line under the header, only when this phone would not ring for a new
 * message: notifications never allowed (or reset, e.g. after a reinstall),
 * blocked in Android's settings, or the registration with the server failed.
 * In MemoChat (the Android app) the same, with Android's permission and Firebase.
 * A failed registration needs nobody: it is tried again by itself (soon, then every few minutes
 * and each time the app comes back), and the line only shows once it failed twice, with why,
 * without a button to press again and again; it goes away as soon as it works.
 */
export function NotifPrompt() {
  const [state, setState] = useState<State>("checking");
  const [why, setWhy] = useState<string | null>(null);
  const [failures, setFailures] = useState(0); // in a row

  const app = isCapacitorApp();

  async function check() {
    if (!app && !pushSupported()) return setState("on"); // nothing to offer here
    let permission: NotificationPermission;
    try {
      permission = app ? await nativePermission() : Notification.permission;
    } catch {
      return failed("l'appli n'a pas pu lire l'autorisation");
    }
    if (permission === "denied") return setState("blocked");
    if (permission === "default") return setState("ask");
    if (await (app ? ensureNativePush() : ensurePushSubscription())) {
      setFailures(0);
      setWhy(null);
      return setState("on");
    }
    failed(app ? nativePushFailure() : null);
  }

  function failed(reason: string | null) {
    setWhy(reason);
    setFailures((n) => n + 1);
    setState("failed");
  }

  useEffect(() => {
    void check();
  }, []);

  // Failed: tried again by itself, soon after the first time, then every few minutes and whenever
  // the app comes back on screen; nothing to press.
  useEffect(() => {
    if (state !== "failed") return;
    const timer = window.setTimeout(() => void check(), failures >= 2 ? RETRY_MS : FIRST_RETRY_MS);
    const back = () => document.visibilityState === "visible" && void check();
    document.addEventListener("visibilitychange", back);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", back);
    };
  }, [state, failures]);

  async function enable() {
    setState("checking");
    let permission: NotificationPermission | "unsupported";
    try {
      permission = app ? await requestNativePermission() : await enableSystemNotifications();
    } catch {
      return failed("l'appli n'a pas pu demander l'autorisation");
    }
    if (permission === "denied") return setState("blocked");
    await check();
  }

  // The first failure shows nothing: often a moment's trouble (the server restarting).
  if (state === "checking" || state === "on" || (state === "failed" && failures < 2)) return null;
  return (
    <div role="status" className="msg-sheet mx-auto mt-2 flex w-[calc(100%-1.5rem)] max-w-3xl items-center gap-3 rounded-2xl px-4 py-2.5 text-[13px]">
      <span className="min-w-0 flex-1">
        {state === "blocked"
          ? `Notifications bloquées : autorise-les dans Réglages › Applis › ${app ? "MemoChat" : "Messages"} › Notifications.`
          : state === "failed"
            ? `Notifications pas encore branchées${why ? ` (${why})` : ""} : nouvel essai automatique.`
            : "Les notifications sont coupées sur ce téléphone."}
      </span>
      {state === "ask" && (
        <button type="button" onClick={() => void enable()} className="msg-cta shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold press">
          Activer
        </button>
      )}
    </div>
  );
}
