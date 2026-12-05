import { listen, liveConnected, onLiveStatus, publishLive } from "../../lib/api/live";
import type { CoupleActivity } from "../couple/types";
import type { CommentReactionsChange, FeedActivity } from "../feed/activity";
import type { LiveView } from "../live/api";
import type { Ping as CrosswordPing } from "../crossword/api";
import type { NavalPing } from "../naval/api";
import type { Ping as PetitBacPing } from "../petitbac/api";
import type { NotificationEntry } from "./api";

interface Handlers {
  onNotification: (n: NotificationEntry) => void;
  /**
   * Something of mine was read or cleared, here or elsewhere; `conversation`: the conversation itself;
   * `call`: a call stopped ringing, picked up or declined (missing before this server version).
   */
  onRead: (r: { conversation: boolean; call?: boolean }) => void;
  onFeed: (a: FeedActivity) => void;
  onCouple: (a: CoupleActivity) => void;
  onCommentReactions: (c: CommentReactionsChange) => void;
  onLive: (g: LiveView) => void;
  onNaval: (p: NavalPing) => void;
  onCrossword: (p: CrosswordPing) => void;
  onPetitBac: (p: PetitBacPing) => void;
  /** A new device asks to come in, or a request was decided (server: auth/Devices). */
  onDevices: () => void;
}

/**
 * On the app's live connection (lib/api/live, joined by the caller): my new bell entries
 * (/user/queue/notifications, written by the server, sent to me only), what of mine got read
 * (/user/queue/notifications-read, mine only too) and the shared activity the open pages follow live
 * (/topic/feed, /topic/couple, /topic/comment-reactions, /topic/live,
 * /topic/naval, /topic/crossword, /topic/petit-bac). Whether I look at the app is said at every connection.
 * @return stop listening
 */
export function listenToNotifications(h: Handlers): () => void {
  const stops = [
    listen("/user/queue/notifications", h.onNotification),
    listen("/user/queue/notifications-read", h.onRead),
    listen("/topic/feed", h.onFeed),
    listen("/topic/couple", h.onCouple),
    listen("/topic/comment-reactions", h.onCommentReactions),
    listen("/topic/live", h.onLive),
    listen("/topic/naval", h.onNaval),
    listen("/topic/crossword", h.onCrossword),
    listen("/topic/petit-bac", h.onPetitBac),
    listen("/user/queue/devices", h.onDevices),
    onLiveStatus((connected) => connected && reportPresence()),
  ];
  return () => stops.forEach((stop) => stop());
}

/** Untouched for this long, a page left open (a computer at home) no longer counts as being looked at. */
const IDLE_MS = 2 * 60_000;
let lastActive = Date.now();
let lastReported: boolean | null = null;

/** Someone touched, typed or scrolled. */
export function markActive(): void {
  lastActive = Date.now();
}

/** On screen and used recently. */
export function isLooking(): boolean {
  return document.visibilityState === "visible" && Date.now() - lastActive < IDLE_MS;
}

/**
 * Tells the server whether this page is being looked at: it only sends push
 * notifications to someone who isn't (so the phone still rings while a
 * computer sits open and unused). `onlyIfChanged`: skip when nothing changed.
 */
export function reportPresence(onlyIfChanged = false): void {
  if (!liveConnected()) return;
  const visible = isLooking();
  if (onlyIfChanged && visible === lastReported) return;
  if (publishLive("/app/presence", { visible })) lastReported = visible;
}
