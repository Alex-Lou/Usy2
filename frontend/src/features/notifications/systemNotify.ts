import { isCapacitorApp } from "../../lib/native";
import { clearNativeNotifications, ensureNativePush, nativePermission, requestNativePermission } from "./nativePush";
import { ensurePushSubscription, pushActive } from "./push";

/**
 * OS-level notification banners (lock screen / notification shade). Opt-in per
 * device. When this device is registered for Web Push the server sends them
 * (even with the app closed); otherwise the open page shows them while in the
 * background. Bodies
 * never include message content — only who did what — to keep things private.
 */
export function systemNotificationsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window && "serviceWorker" in navigator;
}

export function systemPermission(): NotificationPermission | "unsupported" {
  return systemNotificationsSupported() ? Notification.permission : "unsupported";
}

/** In the apps, Android's own permission (the page has no Notification there). */
export async function currentPermission(): Promise<NotificationPermission | "unsupported"> {
  return isCapacitorApp() ? nativePermission() : systemPermission();
}

export async function enableSystemNotifications(): Promise<NotificationPermission | "unsupported"> {
  if (isCapacitorApp()) {
    const permission = await requestNativePermission();
    if (permission === "granted") await ensureNativePush();
    return permission;
  }
  if (!systemNotificationsSupported()) return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission === "granted") await ensurePushSubscription();
  return permission;
}

/** `url`: the in-app page a tap opens (see notificationclick in sw.js). */
export async function showSystemNotification(body: string, url = "/"): Promise<void> {
  if (!systemNotificationsSupported() || Notification.permission !== "granted") return;
  if (document.visibilityState === "visible") return; // the in-app bell is enough
  if (pushActive()) return; // this device gets the server's push instead
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const options: NotificationOptions = { body, icon: "/icons/icon-192-v4.png", badge: "/icons/badge-96-v4.png", data: { url } };
    if (reg) await reg.showNotification("MemoCat", options);
    else new Notification("MemoCat", options);
  } catch {
    /* best-effort */
  }
}

/** Tags of the conversation's banners (same as the server's: see NotificationService). */
const isConversationTag = (tag: string) => tag === "chat" || tag.startsWith("message-reaction-");

/**
 * The conversation is on screen (or read): its banners still in the phone's
 * notification shade have nothing left to say, so they go. Only those: the
 * others (posts, dates…) stay until opened.
 */
export function clearConversationNotifications(): Promise<void> {
  return clearShown(isConversationTag);
}

/** Already seen in the app (e.g. a comment scrolled past): their notifications on this device go. */
export function clearTaggedNotifications(tags: string[]): Promise<void> {
  return clearShown((tag) => tags.includes(tag));
}

/** A call picked up or over: its « … t'appelle » banner goes (tag "call", see PushNotifier). */
export function clearCallNotifications(): Promise<void> {
  return clearShown((tag) => tag === "call");
}

async function clearShown(matches: (tag: string) => boolean): Promise<void> {
  if (isCapacitorApp()) return clearNativeNotifications(matches); // shown by Android in the apps
  if (!systemNotificationsSupported()) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const shown = (await reg?.getNotifications()) ?? [];
    shown.filter((n) => matches(n.tag)).forEach((n) => n.close());
  } catch {
    /* best-effort */
  }
}
