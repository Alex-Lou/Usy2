import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Icon } from "../../components/ui/Icon";
import { Skeleton } from "../../components/ui/Skeleton";
import { EmptyState } from "../../components/ui/states";
import { useInfiniteScroll } from "../../hooks/useInfiniteScroll";
import { useOnRefresh } from "../../lib/refresh";
import { useAuth } from "../auth/useAuth";
import { getNewsPrefs } from "../news/api";
import { NewsTab } from "../news/NewsTab";
import { getAllProfiles } from "../profile/api";
import { onFeedActivity } from "./activity";
import { appendPage, saveFeedPosition, scrollToFeedPosition, takeFeedPosition, withLatest, type FeedPosition } from "./feedPosition";
import { getReactionEmojis, listPosts } from "./api";
import { Composer, type ComposerSeed } from "./Composer";
import { CoupleStrip } from "./CoupleStrip";
import { PostCard } from "./PostCard";
import { ShareChoice } from "./ShareChoice";
import { handToChat, takeSharedContent, type SharedContent } from "./sharedContent";
import type { Post } from "./types";
import { AwayDigest } from "./AwayDigest";
import { Neon } from "../../components/ui/Neon";

export function FeedPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<Post[] | null>(null);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [emojis, setEmojis] = useState<string[]>([]);
  const [seed, setSeed] = useState<ComposerSeed | undefined>();
  const [freshFrom, setFreshFrom] = useState<string | null>(null); // partner posted while here
  const [glowTop, setGlowTop] = useState(false);
  const [shared, setShared] = useState<SharedContent | null>(null); // waiting for "post or message?"
  const [partnerName, setPartnerName] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  // The second tab exists only for whoever switched "Actus" on in their profile.
  const [newsOn, setNewsOn] = useState(false);
  useEffect(() => {
    getNewsPrefs()
      .then((p) => setNewsOn(p.enabled))
      .catch(() => {});
  }, []);
  const tab = newsOn && params.get("onglet") === "actus" ? "actus" : "nous";
  const setTab = (t: "nous" | "actus") => {
    const q = new URLSearchParams(params);
    if (t === "nous") q.delete("onglet");
    else q.set("onglet", t);
    setParams(q, { replace: true });
  };
  const nonce = useRef(0);
  const navigate = useNavigate();

  useEffect(() => {
    getReactionEmojis().then(setEmojis).catch(() => {});
  }, []);

  // Opened from another app's "Share" menu: ask whether it becomes a post or a message.
  useEffect(() => {
    takeSharedContent().then((content) => {
      if (window.location.search.includes("share=")) window.history.replaceState(null, "", "/");
      if (!content) return;
      setShared(content);
      getAllProfiles()
        .then((all) => setPartnerName(all.find((p) => p.userId !== user?.id)?.displayName ?? null))
        .catch(() => {});
    });
  }, [user?.id]);

  function shareAsPost() {
    if (!shared) return;
    nonce.current += 1;
    setSeed({ text: shared.text, file: shared.file, nonce: nonce.current });
    setShared(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function shareAsMessage() {
    if (!shared) return;
    handToChat(shared);
    setShared(null);
    navigate("/messages");
  }

  const load = useCallback(async (pageNum: number) => {
    setLoading(true);
    try {
      const p = await listPosts(pageNum, 10);
      setTotalPages(p.totalPages);
      setPage(p.page);
      setItems((prev) => (pageNum === 0 || !prev ? p.content : appendPage(prev, p.content)));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => onFeedActivity((a) => a.kind === "post" && setFreshFrom(a.actorName)), []);

  function showFresh() {
    setFreshFrom(null);
    setGlowTop(true); // (her post, on top: it unfolds with a glow)
    window.setTimeout(() => setGlowTop(false), 2500);
    void load(0);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Where the reader is, saved when the page is hidden or unloaded (see feedPosition.ts).
  const count = useRef(0);
  count.current = items?.length ?? 0;
  useEffect(() => {
    const onHidden = () => document.visibilityState === "hidden" && saveFeedPosition(count.current);
    const onUnload = () => saveFeedPosition(count.current); // a reload (« Actualiser »)
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", onUnload);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", onUnload);
    };
  }, []);

  // First display: the latest posts, or (the page was reloaded on the feed) the posts down to
  // where the reader was, then back to that very post.
  const backTo = useRef<FeedPosition | null>(takeFeedPosition());
  useEffect(() => {
    const target = backTo.current;
    if (!target) {
      void load(0);
      return;
    }
    void (async () => {
      setLoading(true);
      try {
        let p = await listPosts(0, 10);
        let loaded: Post[] = p.content;
        // At most 10 pages, the ones that were loaded, until that post is there.
        while (!loaded.some((x) => x.id === target.id) && loaded.length < target.count && p.page + 1 < p.totalPages && p.page < 9) {
          p = await listPosts(p.page + 1, 10);
          loaded = appendPage(loaded, p.content);
        }
        setItems(loaded);
        setPage(p.page);
        setTotalPages(p.totalPages);
      } catch {
        backTo.current = null;
        void load(0);
      } finally {
        setLoading(false);
      }
    })();
  }, [load]);
  useEffect(() => {
    if (backTo.current && items && scrollToFeedPosition(backTo.current)) backTo.current = null;
  }, [items]);

  // Back in the app after a while: the latest posts on top of the ones already there,
  // so the reader stays where they were (the browser keeps the place).
  const reloadLatest = useCallback(() => {
    setFreshFrom(null);
    listPosts(0, 10)
      .then((p) => {
        setItems((prev) => withLatest(p.content, prev));
        setTotalPages((t) => Math.max(t, p.totalPages));
      })
      .catch(() => {});
  }, []);
  useOnRefresh(reloadLatest);

  const hasMore = page + 1 < totalPages;
  const sentinel = useInfiniteScroll<HTMLDivElement>(() => {
    if (!loading && hasMore) load(page + 1);
  }, !loading && hasMore);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center gap-2 animate-fade-up">
        <p className="text-text-muted">{greeting()} {user?.displayName} <Neon name="bonjour" size={22} className="mc-wave" /></p>
        {newsOn && (
          <div role="tablist" aria-label="Fil" className="ml-auto flex gap-1 rounded-full border border-border bg-surface p-1">
            {(["nous", "actus"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={"flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold transition press " + (tab === t ? "seg-on" : "text-text-muted hover:text-text")}
              >
                <Icon name={t === "nous" ? "hearts" : "news"} glass size={15} />
                {t === "nous" ? "Nous" : "Actus"}
              </button>
            ))}
          </div>
        )}
      </header>

      {tab === "actus" ? (
        <NewsTab />
      ) : (
        <>
          {freshFrom && (
            <button
              onClick={showFresh}
              className="sticky top-[calc(var(--topbar-h)+0.5rem)] z-20 mx-auto flex items-center gap-2 rounded-full btn-brand px-4 py-2 text-sm shadow-glow animate-pop lg:top-4"
            >
              <Icon name="sparkles" size={16} /> Nouveau post de {freshFrom} — Afficher
            </button>
          )}
          {/* From xl it lives in the right rail (RightRail). */}
          <div className="xl:hidden"><CoupleStrip /></div>
          <AwayDigest />
          <Composer onCreated={() => load(0)} seed={seed} />
          {shared && (
            <ShareChoice shared={shared} partnerName={partnerName} onPost={shareAsPost} onMessage={shareAsMessage} onCancel={() => setShared(null)} />
          )}

          {items === null ? (
            <div className="flex flex-col gap-4">
              {[0, 1, 2].map((i) => (
                <div key={i} className="card p-4">
                  <div className="flex gap-3">
                    <Skeleton className="h-10 w-10 rounded-full" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-3 w-32" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                  </div>
                  <Skeleton className="mt-3 h-4 w-full" />
                  <Skeleton className="mt-2 h-4 w-3/4" />
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <EmptyState title="Rien encore ici" subtitle="Touche un « moment » ci-dessus ou écris le tout premier post." />
          ) : (
            <div className="flex flex-col gap-4">
              {items.map((post, i) => (
                <PostCard
                  key={post.id}
                  className={glowTop && i === 0 ? "mc-fresh" : undefined}
                  post={post}
                  currentUserId={user?.id}
                  emojis={emojis}
                  onChanged={(u) => setItems((prev) => prev?.map((p) => (p.id === u.id ? u : p)) ?? prev)}
                  onDeleted={(id) => setItems((prev) => prev?.filter((p) => p.id !== id) ?? prev)}
                />
              ))}
              {hasMore && (
                <div ref={sentinel} className="py-4 text-center text-sm text-text-muted">
                  {loading ? "Chargement…" : ""}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** « Coucou », or the time of day's word. */
function greeting(): string {
  const h = new Date().getHours();
  return h >= 22 || h < 5 ? "Bonne nuit" : h >= 18 ? "Bonsoir" : "Coucou";
}
