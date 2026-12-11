import type { PluginListenerHandle } from "@capacitor/core";
import type { PushNotificationsPlugin } from "@capacitor/push-notifications";
import { ApiError, apiRequest } from "../../lib/api/client";
import { noteDiag } from "../../lib/diag";
import { phoneApp } from "../../lib/native";
import { forgetCallSession, hasNativeCalls, shareCallSession } from "../calls/callBridge";

/**
 * Notifications of the Android apps, MemoChat and MemoCat (Capacitor): Firebase Cloud Messaging
 * instead of Web Push. Android shows them itself while the app is in the background
 * or closed (the server sends them: see FcmSender). The plugin is loaded only inside
 * the app, so the website does not carry it.
 */
// The package, not the plugin: a plugin answers to any property, "then" included, so
// a promise resolving to it would call PushNotifications.then() (not implemented).
const load = () => import("@capacitor/push-notifications");

/** Where the server's notifications land (FcmSender.CHANNEL): pops up, with sound. */
const CHANNEL = { id: "memochat", name: "Messages et activité", importance: 4 as const, vibration: true };

/** Android's answer, in the browser's words (Notification.permission). */
const asPermission = (receive: string): NotificationPermission =>
  receive === "granted" ? "granted" : receive === "denied" ? "denied" : "default";

export async function nativePermission(): Promise<NotificationPermission> {
  const { PushNotifications } = await load();
  return asPermission((await PushNotifications.checkPermissions()).receive);
}

/** Android's own question (Android 13+), asked once. */
export async function requestNativePermission(): Promise<NotificationPermission> {
  const { PushNotifications } = await load();
  return asPermission((await PushNotifications.requestPermissions()).receive);
}

/** This install's Firebase token (it changes on reinstall: asked at every start). */
async function fcmToken(push: PushNotificationsPlugin): Promise<string> {
  const handles: PluginListenerHandle[] = [];
  try {
    return await new Promise<string>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("no Firebase token")), 20_000);
      void (async () => {
        handles.push(await push.addListener("registration", ({ value }) => { window.clearTimeout(timer); resolve(value); }));
        handles.push(await push.addListener("registrationError", ({ error }) => { window.clearTimeout(timer); reject(new Error(error)); }));
        await push.register();
      })().catch(reject);
    });
  } finally {
    handles.forEach((h) => void h.remove());
  }
}

let registering: Promise<boolean> | null = null;
let lastFailure: string | null = null;

/** Why the last registration failed, in a few words (null: it did not), for the line in Messages. */
export const nativePushFailure = () => lastFailure;

/**
 * Tells the server this phone has this app (idempotent; once at a time). A failure says where:
 * Google's side (no Firebase token) or ours (the server), kept for the screen and in the slowness
 * record (Réglages), instead of a bare « could not register ».
 * @return true when the server knows this phone, false without permission or on failure
 */
export function ensureNativePush(): Promise<boolean> {
  registering ??= (async () => {
    const started = Date.now();
    let step: "firebase" | "server" | "other" = "other";
    try {
      const { PushNotifications: push } = await load();
      if ((await push.checkPermissions()).receive !== "granted") return false;
      await push.createChannel(CHANNEL);
      step = "firebase";
      const token = await fcmToken(push);
      step = "server";
      // Which app, so the server rings the right one (messages: MemoChat, the rest: MemoCat), and
      // whether it shows calls itself (then it gets them as data, see PushNotifier).
      await apiRequest("/api/push/app-devices", {
        method: "POST",
        body: { token, app: await phoneApp(), nativeCalls: await hasNativeCalls() },
      });
      await shareCallSession();
      lastFailure = null;
      return true;
    } catch (e) {
      lastFailure = failureWords(step, e);
      noteDiag({ at: started, kind: "request", what: "inscription aux notifications", ms: Date.now() - started, result: lastFailure });
      return false; // retried by itself (NotifPrompt, and at each start)
    } finally {
      registering = null;
    }
  })();
  return registering;
}

function failureWords(step: "firebase" | "server" | "other", e: unknown): string {
  const said = e instanceof Error ? e.message : String(e);
  if (step === "firebase") return said === "no Firebase token" ? "Google n'a pas répondu (jeton Firebase)" : `Google : ${said}`;
  if (step === "server") return e instanceof ApiError && e.status ? `serveur : ${e.status}` : "serveur injoignable";
  return said;
}

/** Logout: this install's token is deleted, so the server drops it on its next send. */
export async function unregisterNativePush(): Promise<void> {
  await forgetCallSession();
  try {
    const { PushNotifications } = await load();
    await PushNotifications.unregister();
  } catch {
    /* best-effort */
  }
}

/**
 * A tap on a notification (app open, in the background, or started by the tap):
 * its in-app address. @return a function that stops listening
 */
export function onNativeNotificationTap(open: (url: string) => void): () => void {
  let handle: PluginListenerHandle | undefined;
  let stopped = false;
  void load()
    .then(({ PushNotifications }) => PushNotifications.addListener("pushNotificationActionPerformed", ({ notification }) => {
      const url: unknown = notification.data?.url;
      if (typeof url === "string") open(url);
    }))
    .then((h) => (stopped ? void h.remove() : (handle = h)))
    .catch(() => {});
  return () => {
    stopped = true;
    void handle?.remove();
  };
}

let launchRead = false;

/**
 * A page of the app opened from Android (an incoming call's notification, the share sheet's
 * contact): memochat://open?path=/messages… at start (once) or while open.
 * @return a function that stops listening
 */
export function onNativeOpen(open: (path: string) => void): () => void {
  const follow = (url: string | undefined) => {
    if (!url?.startsWith("memochat://open")) return;
    const path = new URL(url).searchParams.get("path");
    if (path) open(path); // (open() keeps in-app paths only)
  };
  let handle: PluginListenerHandle | undefined;
  let stopped = false;
  void import("@capacitor/app")
    .then(async ({ App }) => {
      if (!launchRead) {
        launchRead = true;
        follow((await App.getLaunchUrl())?.url);
      }
      return App.addListener("appUrlOpen", ({ url }) => follow(url));
    })
    .then((h) => (stopped ? void h.remove() : (handle = h)))
    .catch(() => {});
  return () => {
    stopped = true;
    void handle?.remove();
  };
}

/** Removes the notifications still shown whose tag matches (e.g. the conversation's, once read). */
export async function clearNativeNotifications(matches: (tag: string) => boolean): Promise<void> {
  try {
    const { PushNotifications } = await load();
    const { notifications } = await PushNotifications.getDeliveredNotifications();
    const done = notifications.filter((n) => n.tag && matches(n.tag));
    if (done.length) await PushNotifications.removeDeliveredNotifications({ notifications: done });
  } catch {
    /* best-effort */
  }
}
