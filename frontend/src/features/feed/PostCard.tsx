import { Fragment, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Avatar } from "../../components/ui/Avatar";
import { LinkPreview } from "../../components/rich/LinkPreview";
import { firstUrl } from "../../components/rich/links";
import { Icon } from "../../components/ui/Icon";
import { ProfileLink } from "../../components/ui/ProfileLink";
import { ImageViewer } from "../../components/photo/ImageViewer";
import { ReactionBar } from "../chat/MessageReactions";
import { deletePost, react, setLinkImageHidden, unreact, updatePost } from "./api";
import { Comments } from "./Comments";
import { usePeople, withMentions } from "./mentions";
import { PhotoCarousel } from "./PhotoCarousel";
import { useMarkSeen, useOnScreen, usePostNews } from "./postNews";
import { glow } from "../../lib/seen";
import { photoName, type Photo, type Post } from "./types";
import { feel } from "../../lib/feel";
import { withKao } from "../messages/kaoText";
import { floatUp } from "./floatUp";

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "à l'instant";
  if (m < 60) return `il y a ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `il y a ${h} h`;
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

export function PostCard({
  post,
  currentUserId,
  emojis,
  onChanged,
  onDeleted,
  initialShowComments = false,
  highlightCommentId = null,
  className,
}: {
  post: Post;
  currentUserId: number | undefined;
  emojis: string[];
  onChanged: (updated: Post) => void;
  onDeleted: (id: number) => void;
  /** Opened from a comment notification: comments already shown. */
  initialShowComments?: boolean;
  highlightCommentId?: number | null;
  /** (her new post, shown: « mc-fresh ») */
  className?: string;
}) {
  const [beat, setBeat] = useState(0); // « J'aime » touched: its heart beats once
  const isOwn = post.author.id === currentUserId;
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(post.text);
  const people = usePeople();
  const [showComments, setShowComments] = useState(initialShowComments);
  const [commentCount, setCommentCount] = useState(post.commentCount);
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null); // the photo enlarged
  // The photos, in order (a post of before the carousels: its one photo).
  const photos: Photo[] =
    post.photos && post.photos.length > 0
      ? post.photos
      : post.imageAssetId
        ? [{ assetId: post.imageAssetId, width: post.imageWidth, height: post.imageHeight, effect: post.imageEffect }]
        : [];
  const [burst, setBurst] = useState(0); // a heart blooms on the photo (double tap)
  const tapTimer = useRef<number | null>(null);

  // One reaction per person, like Facebook: picking another emoji replaces mine, the same one removes it.
  const mine = post.reactions.filter((r) => r.reactedByMe).map((r) => r.emoji);
  const total = post.reactions.reduce((n, r) => n + r.count, 0);
  const top = [...post.reactions].filter((r) => r.count > 0).sort((a, b) => b.count - a.count).slice(0, 3);
  const [picker, setPicker] = useState<DOMRect | null>(null);
  const likeRef = useRef<HTMLButtonElement>(null);
  const holdTimer = useRef<number | null>(null);
  const held = useRef(false); // the long press opened the picker: the click that follows does nothing

  // What the bell still has about this post: seen here, it glows and is read (see postNews.ts).
  const news = usePostNews(post.id);
  const markSeen = useMarkSeen();
  const [card, setCard] = useState<HTMLElement | null>(null);
  const [reactionsEl, setReactionsEl] = useState<HTMLElement | null>(null);
  const [commentsEl, setCommentsEl] = useState<HTMLElement | null>(null);
  useOnScreen(card, news.post, (el) => markSeen(el, news.post));
  useOnScreen(reactionsEl, news.reactions, (el) => {
    markSeen(el, news.reactions);
    floatUp(el, top.map((r) => r.emoji)); // (her reactions, new: they go up)
  });
  useOnScreen(commentsEl, news.inComments, glow); // read once the comment itself is seen

  async function pick(emoji: string) {
    if (!mine.includes(emoji)) feel.tap(); // a reaction given (not taken back)
    let updated = post;
    for (const e of mine) if (e !== emoji) updated = await unreact(post.id, e);
    updated = mine.includes(emoji) ? await unreact(post.id, emoji) : await react(post.id, emoji);
    onChanged(updated);
  }

  function openPicker() {
    if (likeRef.current) setPicker(likeRef.current.getBoundingClientRect());
  }

  function startHold(delay: number) {
    stopHold();
    held.current = false;
    holdTimer.current = window.setTimeout(() => {
      held.current = true;
      feel.tap();
      openPicker();
    }, delay);
  }

  function stopHold() {
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current);
    holdTimer.current = null;
  }

  // One tap opens the photo; a quick second tap likes it instead (❤️, never un-likes).
  function tapPhoto(index: number) {
    if (tapTimer.current !== null) {
      window.clearTimeout(tapTimer.current);
      tapTimer.current = null;
      setBurst(Date.now());
      if (!mine.includes("❤️")) void pick("❤️");
      return;
    }
    tapTimer.current = window.setTimeout(() => {
      tapTimer.current = null;
      setViewing(index);
    }, 260);
  }

  // The author hides or shows the link's picture: at once on screen, undone if the server refuses.
  async function toggleLinkImage() {
    const hidden = !post.linkImageHidden;
    onChanged({ ...post, linkImageHidden: hidden });
    try {
      onChanged(await setLinkImageHidden(post.id, hidden));
    } catch {
      onChanged(post);
    }
  }

  async function saveEdit() {
    if (!editText.trim()) return;
    setBusy(true);
    try {
      onChanged(await updatePost(post.id, editText, photos.map((p) => p.assetId)));
      setEditing(false);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm("Supprimer ce post ?")) return;
    await deletePost(post.id);
    onDeleted(post.id);
  }

  return (
    <article ref={setCard} data-post-id={post.id} className={"card animate-fade-up overflow-hidden p-4 " + (className ?? "")}>
      <header className="mb-3 flex items-center gap-3">
        <ProfileLink userId={post.author.id} className="shrink-0 rounded-full">
          <Avatar name={post.author.displayName} size={42} assetId={post.author.avatarAssetId} framing={post.author.avatarFraming} />
        </ProfileLink>
        <div className="min-w-0 flex-1">
          <ProfileLink userId={post.author.id} className="block truncate font-semibold hover:underline">
            {post.author.displayName}
          </ProfileLink>
          <p className="text-xs text-text-muted">
            {timeAgo(post.createdAt)}
            {post.edited && " · modifié"}
          </p>
        </div>
        {isOwn && !editing && (
          <div className="flex gap-1">
            <button onClick={() => setEditing(true)} aria-label="Éditer" className="grid h-8 w-8 place-items-center rounded-token-sm text-text-muted hover:text-text press">
              <Icon name="sliders" size={17} />
            </button>
            <button onClick={remove} aria-label="Supprimer" className="grid h-8 w-8 place-items-center rounded-token-sm text-text-muted hover:text-danger press">
              <Icon name="trash" size={17} />
            </button>
          </div>
        )}
      </header>

      {editing ? (
        <div>
          <textarea
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            maxLength={2000}
            rows={3}
            className="w-full resize-none rounded-token border border-border bg-bg-2/60 px-3 py-2 outline-none focus:border-primary/70"
          />
          <div className="mt-2 flex gap-2">
            <button onClick={saveEdit} disabled={busy} className="btn-brand rounded-token px-3 py-1.5 text-sm font-semibold disabled:opacity-50 press">
              Enregistrer
            </button>
            <button onClick={() => { setEditing(false); setEditText(post.text); }} className="rounded-token border border-border px-3 py-1.5 text-sm press">
              Annuler
            </button>
          </div>
        </div>
      ) : (
        <p className="whitespace-pre-wrap break-words leading-relaxed">
          {withKao(post.text, (t) => withMentions(t, people).map((n, i) => <Fragment key={i}>{n}</Fragment>))}
        </p>
      )}

      {!editing && !post.imageAssetId && firstUrl(post.text) && (
        <LinkPreview
          url={firstUrl(post.text)!}
          className="mt-3"
          imageHidden={post.linkImageHidden}
          onToggleImage={isOwn ? toggleLinkImage : undefined}
        />
      )}

      {photos.length > 0 && (
        // Edge to edge in the card, like a photo post should be; several: a carousel.
        <PhotoCarousel
          photos={photos}
          onTap={tapPhoto}
          overlay={
            burst > 0 && (
              <span key={burst} data-heart-burst="" className="mc-heart-burst pointer-events-none absolute inset-0 grid place-items-center" aria-hidden="true">
                <span className="mc-emoji text-7xl drop-shadow-lg">❤️</span>
              </span>
            )
          }
        />
      )}
      {post.albumId && (
        <Link
          to={`/albums/${post.albumId}`}
          className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-sm font-semibold text-primary press hover:border-primary/60"
        >
          <Icon name="folder" glass size={15} />
          <span className="truncate">Voir l'album « {post.albumTitle} »</span>
        </Link>
      )}
      {viewing !== null && photos[viewing] && (
        <ImageViewer
          asset={{ id: photos[viewing].assetId, originalFilename: photoName(`memocat-${post.id}-${viewing + 1}`, photos[viewing]) }}
          onClose={() => setViewing(null)}
          hiddenNotes
          gallery={photos.length > 1 ? { index: viewing, count: photos.length, onGo: setViewing } : undefined}
        />
      )}

      {(total > 0 || commentCount > 0) && (
        <div className="mt-3 flex items-center justify-between gap-2 text-sm text-text-muted">
          {total > 0 ? (
            <button ref={setReactionsEl} type="button" onClick={openPicker} className="-mx-1.5 -my-0.5 flex items-center gap-1.5 rounded-full px-1.5 py-0.5 press hover:text-text" aria-label={`${total} réaction${total > 1 ? "s" : ""}`}>
              <span className="flex -space-x-1">
                {top.map((r) => (
                  <span key={r.emoji} className="grid h-5 w-5 place-items-center rounded-full bg-surface-2 text-xs ring-2 ring-surface">
                    {r.emoji}
                  </span>
                ))}
              </span>
              {total}
            </button>
          ) : (
            <span />
          )}
          {commentCount > 0 && (
            <button ref={setCommentsEl} type="button" onClick={() => setShowComments((s) => !s)} className="-mx-1.5 -my-0.5 rounded-full px-1.5 py-0.5 press hover:text-text hover:underline">
              {commentCount} commentaire{commentCount > 1 ? "s" : ""}
              {news.inComments.length > 0 && (
                <>
                  <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-primary align-middle" aria-hidden="true" />
                  <span className="sr-only"> (nouveau)</span>
                </>
              )}
            </button>
          )}
        </div>
      )}

      <div className="mt-2 grid grid-cols-2 gap-1 border-t border-border pt-1">
        <button
          ref={likeRef}
          type="button"
          onPointerDown={(e) => e.pointerType !== "mouse" && startHold(450)}
          onPointerEnter={(e) => e.pointerType === "mouse" && startHold(600)}
          onPointerUp={stopHold}
          onPointerLeave={stopHold}
          onPointerCancel={stopHold}
          onContextMenu={(e) => e.preventDefault()}
          onClick={() => {
            if (held.current) {
              held.current = false;
              return;
            }
            stopHold();
            if (!mine.length) setBeat((b) => b + 1);
            void pick(mine[0] ?? "❤️");
          }}
          aria-label={mine.length ? "Retirer ma réaction (appui long : changer)" : "J'aime (appui long : autres réactions)"}
          className={
            "flex select-none items-center justify-center gap-2 rounded-token py-2 text-sm font-semibold transition press hover:bg-surface-2 " +
            (mine.length ? "text-primary" : "text-text-muted")
          }
        >
          {mine.length ? <span key={beat} className={"text-base leading-none " + (beat ? "mc-beat" : "")}>{mine[0]}</span> : <Icon name="heart" size={18} />}
          {mine.length && mine[0] !== "❤️" ? "Réagi" : "J'aime"}
        </button>
        <button
          type="button"
          onClick={() => setShowComments((s) => !s)}
          aria-expanded={showComments}
          className="flex items-center justify-center gap-2 rounded-token py-2 text-sm font-semibold text-text-muted transition press hover:bg-surface-2"
        >
          <Icon name="chat" size={18} /> Commenter
        </button>
      </div>

      {picker && (
        <ReactionBar
          anchor={picker}
          mine={false}
          emojis={emojis}
          current={mine[0] ?? null}
          copyText={null}
          onPick={(emoji) => {
            setPicker(null);
            void pick(emoji);
          }}
          onClose={() => setPicker(null)}
        />
      )}

      {showComments && (
        <Comments postId={post.id} emojis={emojis} highlightId={highlightCommentId} news={news.comments} onCountChange={(d) => setCommentCount((c) => c + d)} />
      )}
    </article>
  );
}
