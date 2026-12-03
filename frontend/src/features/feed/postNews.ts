import { useCallback, useEffect, useMemo, useRef } from "react";
import { useNotifications } from "../../app/notifications";
import { glow, watchSeen } from "../../lib/seen";
import type { NotificationEntry } from "../notifications/api";
import { clearTaggedNotifications } from "../notifications/systemNotify";

/**
 * 🔔 What is still unread in the bell about one post, by what it points to (the tags PushNotifier
 * gives): the post itself (new, or I'm tagged in it), its reactions (to my post), and its comments
 * (new, a reply, tagged, or a reaction to mine). Seen on screen, each glows briefly and is read:
 * no need to go through the notification.
 */
export interface PostNews {
  post: NotificationEntry[];
  reactions: NotificationEntry[];
  comments: Map<number, NotificationEntry[]>;
  /** All of its comments' entries (the « N commentaires » dot). */
  inComments: NotificationEntry[];
}

const COMMENT = /^comment-(?:reaction-)?(\d+)$/;
const postOf = (url: string) => Number(/^\/posts\/(\d+)/.exec(url)?.[1]);

export function usePostNews(postId: number): PostNews {
  const { items } = useNotifications();
  return useMemo(() => {
    const news: PostNews = { post: [], reactions: [], comments: new Map(), inComments: [] };
    for (const n of items) {
      if (n.read) continue;
      const comment = COMMENT.exec(n.tag);
      if (n.tag === `post-${postId}`) news.post.push(n);
      else if (n.tag === `post-${postId}-reactions`) news.reactions.push(n);
      else if (comment && postOf(n.url) === postId) {
        const id = Number(comment[1]);
        news.comments.set(id, [...(news.comments.get(id) ?? []), n]);
        news.inComments.push(n);
      }
    }
    return news;
  }, [items, postId]);
}

/** Seen: it glows, and these entries are read (the bell everywhere, this device's notifications). */
export function useMarkSeen(): (el: HTMLElement, entries: NotificationEntry[]) => void {
  const { markSeen } = useNotifications();
  return useCallback(
    (el: HTMLElement, entries: NotificationEntry[]) => {
      glow(el);
      markSeen(entries.map((n) => n.id));
      void clearTaggedNotifications(entries.map((n) => n.tag));
    },
    [markSeen],
  );
}

/**
 * Calls {@code onSeen} when {@code el} has been on screen (see watchSeen), while there are
 * {@code entries}; again if new ones come.
 */
export function useOnScreen(el: HTMLElement | null, entries: NotificationEntry[], onSeen: (el: HTMLElement) => void): void {
  const key = entries.map((n) => n.id).join(",");
  const latest = useRef(onSeen);
  latest.current = onSeen;
  useEffect(() => {
    if (!el || !key) return;
    return watchSeen(el, () => latest.current(el));
  }, [el, key]);
}
