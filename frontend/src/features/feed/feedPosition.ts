import type { Post } from "./types";

/**
 * Where the reader is in the feed, so leaving for a moment (a link, YouTube…) never
 * sends them back to the top:
 * - back in the app, the latest posts join the ones already loaded (withLatest);
 * - if Android closed the page meanwhile and it loads again on the feed, the same
 *   post comes back to the same spot (kept for this tab only, at most 30 minutes).
 * A tap on the « Accueil » tab still opens the feed at the top.
 */
const KEY = "memocat.feed.position";
const KEEP_MS = 30 * 60_000;
/** Under the top bar: a card ending above this line is no longer on screen. */
const TOP_BAR = 80;

export interface FeedPosition {
  id: number; // the post at the top of the screen
  top: number; // how far from the top of the screen it started
  count: number; // how many posts were loaded
  at: number;
}

/** Saved when the page is hidden or unloaded (a reload, or Android closing it). */
export function saveFeedPosition(count: number): void {
  for (const card of document.querySelectorAll<HTMLElement>("[data-post-id]")) {
    const { top, bottom } = card.getBoundingClientRect();
    if (bottom <= TOP_BAR) continue;
    const position: FeedPosition = { id: Number(card.dataset.postId), top, count, at: Date.now() };
    try {
      sessionStorage.setItem(KEY, JSON.stringify(position));
    } catch {
      /* private mode: back to the top, as before */
    }
    return;
  }
}

/** Read once, when the page loads: only when it loads on the feed itself. */
const atLoad: FeedPosition | null = (() => {
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    const saved = raw ? (JSON.parse(raw) as FeedPosition) : null;
    const onFeed = window.location.pathname === "/" && !window.location.search.includes("onglet=");
    return saved && onFeed && Date.now() - saved.at < KEEP_MS ? saved : null;
  } catch {
    return null;
  }
})();
let taken = false;

/** The place to come back to, for the feed's first display after the page loaded; else null. */
export function takeFeedPosition(): FeedPosition | null {
  if (taken) return null;
  taken = true;
  return atLoad;
}

/** Puts that post back where it was. @return false while it is not on the page yet */
export function scrollToFeedPosition(position: FeedPosition): boolean {
  const card = document.querySelector<HTMLElement>(`[data-post-id="${position.id}"]`);
  if (!card) return false;
  window.scrollTo({ top: card.getBoundingClientRect().top + window.scrollY - position.top });
  return true;
}

/** The fresh first page, then the older posts already loaded (deleted ones in between go). */
export function withLatest(fresh: Post[], loaded: Post[] | null): Post[] {
  if (!loaded || fresh.length === 0) return fresh;
  const ids = new Set(fresh.map((p) => p.id));
  const oldest = fresh[fresh.length - 1].createdAt;
  return [...fresh, ...loaded.filter((p) => !ids.has(p.id) && p.createdAt < oldest)];
}

/** A page added at the bottom, without the posts already there (new posts shift the pages). */
export function appendPage(loaded: Post[], page: Post[]): Post[] {
  const ids = new Set(loaded.map((p) => p.id));
  return [...loaded, ...page.filter((p) => !ids.has(p.id))];
}
