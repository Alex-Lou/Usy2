import { emitCrossword } from "../crossword/api";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useNotifications } from "../../app/notifications";
import { useAuth } from "../auth/useAuth";
import { emitCoupleActivity } from "../couple/activity";
import { emitCommentReactions, emitFeedActivity } from "../feed/activity";
import { emitLive } from "../live/api";
import { emitNaval } from "../naval/api";
import { emitPetitBac } from "../petitbac/api";
import { feel } from "../../lib/feel";
import type { NotificationEntry } from "./api";
import { emitToast } from "./liveToast";
import { refreshUnread } from "../chat/unread";
import { DEVICES_CHANGED } from "../devices/api";
import { createNotifClient, isLooking, markActive, reportPresence } from "./notifClient";
import { isCapacitorApp } from "../../lib/native";
import { handToChat } from "../feed/sharedContent";
import { listenForShares } from "../messages/shareInbox";
import { openNotification } from "../messages/memoChatApp";
import { ensureNativePush, onNativeNotificationTap, onNativeOpen } from "./nativePush";
import { ensurePushSubscription } from "./push";
import { showSystemNotification } from "./systemNotify";

/**
 * Already seen: the page it points to is the one on screen (a message while
 * reading the chat, or Messages, the app apart), or it is a new post while on
 * the feed (shown there live).
 */
function alreadyThere(n: NotificationEntry): boolean {
  if (document.visibilityState !== "visible") return false;
  const here = window.location.pathname;
  const conversation = n.tag === "chat" || n.tag.startsWith("message-reaction-");
  return new URL(n.url, window.location.origin).pathname === here
    || (here === "/messages" && conversation)
    || (here === "/" && /^post-\d+$/.test(n.tag));
}

/**
 * Invisible: opens the app-wide WebSocket. New bell entries come from the
 * server (the same texts as the push notifications, see PushNotifier); the
 * shared activity is passed on to the open pages. Mounted behind auth.
 */
export function NotificationsListener() {
  const { user } = useAuth();
  const { reload, markRead } = useNotifications();
  const navigate = useNavigate();
  const myId = user?.id ?? -1;

  // Re-sync this device with the server (Web Push, or Firebase in the MemoChat app),
  // and open the right page when a notification is tapped (see sw.js, nativePush.ts).
  useEffect(() => {
    const open = (url: string) => {
      if (!/^\/(?!\/)/.test(url)) return; // in-app paths only
      // Already in Messages and going to the conversation: in place, so « back » leaves instead
      // of walking through every message a notification once opened.
      const inConversation = (path: string) => path.startsWith("/messages") || path.startsWith("/chat");
      navigate(url, { replace: inConversation(window.location.pathname) && inConversation(url) });
    };
    if (isCapacitorApp()) {
      void ensureNativePush();
      // A notification tapped, a call answered from its notification, something shared to MemoChat
      // (into the conversation's input box, nothing sent).
      const stops = [
        onNativeNotificationTap((url) => openNotification(url, () => open(url))), // the messages: MemoChat first
        onNativeOpen(open),
        listenForShares((content) => {
          handToChat(content);
          open("/messages");
        }),
      ];
      return () => stops.forEach((stop) => stop());
    }
    void ensurePushSubscription();
    if (!("serviceWorker" in navigator)) return;
    const onSwMessage = (e: MessageEvent<{ type?: string; url?: string } | null>) => {
      if (e.data?.type === "memocat:navigate" && e.data.url) open(e.data.url);
    };
    navigator.serviceWorker.addEventListener("message", onSwMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onSwMessage);
  }, [navigate]);

  useEffect(() => {
    const onNotification = (n: NotificationEntry) => {
      if (n.tag === "chat") refreshUnread(); // the red bubble on the Messages tab
      if (alreadyThere(n)) {
        void markRead(n.id); // seen on the page itself
        return;
      }
      void reload();
      if (document.visibilityState === "visible") {
        if (n.tag === "thinking") return; // LoveBurst already shows it, with its own sound
        emitToast(n); // banner at the top, live
        feel.notify();
        return;
      }
      // OS banner on a device without Web Push, while the app sits in the background.
      void showSystemNotification(n.excerpt ? `${n.text}\n${n.excerpt}` : n.text, n.url);
    };

    const client = createNotifClient({
      onNotification,
      onFeed: (a) => a.actorId !== myId && emitFeedActivity(a), // lets the feed show "new post" live
      onCouple: emitCoupleActivity, // open views re-fetch (also my other devices)
      onCommentReactions: emitCommentReactions, // open comment lists update live
      onLive: emitLive,
      onNaval: emitNaval,
      onCrossword: emitCrossword,
      onPetitBac: emitPetitBac,
      onDevices: () => window.dispatchEvent(new Event(DEVICES_CHANGED)), // DeviceRequests, DevicesSetting
    });
    const onVisibility = () => {
      if (document.visibilityState === "visible") markActive();
      reportPresence(client);
    };
    const onActivity = () => {
      markActive();
      reportPresence(client, true); // back from idle
    };
    const ACTIVITY = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    document.addEventListener("visibilitychange", onVisibility);
    for (const type of ACTIVITY) window.addEventListener(type, onActivity, { passive: true });
    // Every 20 s: still looked at → said again (the server forgets a "visible" after 45 s,
    // in case the phone froze this page before it could say it was hidden); gone idle → said once.
    const idleCheck = window.setInterval(() => reportPresence(client, !isLooking()), 20_000);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      for (const type of ACTIVITY) window.removeEventListener(type, onActivity);
      window.clearInterval(idleCheck);
      void client.deactivate();
    };
  }, [myId, reload, markRead]);

  return null;
}
