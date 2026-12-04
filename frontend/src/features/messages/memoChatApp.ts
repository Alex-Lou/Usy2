import type { MouseEvent } from "react";
import type { NavigateFunction } from "react-router-dom";
import { isCapacitorApp } from "../../lib/native";
import { openTab } from "../../lib/refresh";

/**
 * « Messages » in MemoCat's menus, and a notification that leads to the messages: in the MemoCat
 * app, the MemoChat app itself when it is on the phone (android/memocat MemoChatPlugin); else, as
 * before, the messages page. On the website, in MemoChat, or in an older MemoCat app (no module),
 * always the page.
 */

interface MemoChatPlugin {
  open(): Promise<{ ok?: boolean }>;
}

let bridge: Promise<{ plugin: MemoChatPlugin } | null> | null = null;

/** The module, in the MemoCat app (since this change), else null. Wrapped: a plugin is not a promise's value. */
function memoChat(): Promise<{ plugin: MemoChatPlugin } | null> {
  bridge ??= import("@capacitor/core")
    .then(({ Capacitor, registerPlugin }) => (Capacitor.isPluginAvailable("MemoChat") ? { plugin: registerPlugin<MemoChatPlugin>("MemoChat") } : null))
    .catch(() => null);
  return bridge;
}

/** Opens the MemoChat app; false when it is not there (or no module). */
async function openMemoChatApp(): Promise<boolean> {
  const own = await memoChat();
  if (!own) return false;
  try {
    return (await own.plugin.open()).ok === true;
  } catch {
    return false;
  }
}

/** A page of the messages (/messages…, or /chat… which leads there): MemoChat shows them itself. */
function isMessagesPage(url: string): boolean {
  return /^\/(?:messages|chat)(?:[/?#]|$)/.test(url);
}

/**
 * A notification opening `url` (the phone's, the bell's, the banner's): a page of the messages, in
 * an app, opens MemoChat first; anything else, or MemoChat not there, `go()` as before.
 */
export function openNotification(url: string, go: () => void): void {
  if (!isCapacitorApp() || !isMessagesPage(url)) {
    go();
    return;
  }
  void openMemoChatApp().then((opened) => {
    if (!opened) go();
  });
}

/** A tap on « Messages » (a NavLink to /messages): on the website the link as before, in an app MemoChat first. */
export function tapMessages(event: MouseEvent, navigate: NavigateFunction): void {
  if (!isCapacitorApp()) {
    openTab();
    return;
  }
  event.preventDefault();
  void openMemoChatApp().then((opened) => {
    if (opened) return;
    openTab();
    navigate("/messages");
  });
}
