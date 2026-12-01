import type { PluginListenerHandle } from "@capacitor/core";
import type { PushNotificationsPlugin } from "@capacitor/push-notifications";
import { apiRequest } from "../../lib/api/client";
import { phoneApp } from "../../lib/native";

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

/**
 * Tells the server this phone has this app (idempotent; once at a time).
 * @return true when the server knows this phone, false without permission or on failure
 */
export function ensureNativePush(): Promise<boolean> {
  registering ??= (async () => {
    try {
      const { PushNotifications: push } = await load();
      if ((await push.checkPermissions()).receive !== "granted") return false;
      await push.createChannel(CHANNEL);
      // Which app, so the server rings the right one (messages: MemoChat, the rest: MemoCat).
      await apiRequest("/api/push/app-devices", { method: "POST", body: { token: await fcmToken(push), app: await phoneApp() } });
      return true;
    } catch {
      return false; // retried on next start
    } finally {
      registering = null;
    }
  })();
  return registering;
}

/** Logout: this install's token is deleted, so the server drops it on its next send. */
export async function unregisterNativePush(): Promise<void> {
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
