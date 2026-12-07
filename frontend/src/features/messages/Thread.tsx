import { Fragment, lazy, Suspense, useEffect, useRef, useState } from "react";
import { AssetImage } from "../../components/AssetImage";
import { isBare, RichBody } from "../../components/rich/RichBody";
import { LinkPreview } from "../../components/rich/LinkPreview";
import { firstUrl } from "../../components/rich/links";
import type { Asset } from "../../lib/api/assets";
import { flashElement } from "../../lib/flash";
import { Icon } from "../../components/ui/Icon";
import { AttachmentView } from "../chat/AttachmentView";
import { isImage } from "../chat/attachments";
import { CallBubble } from "../calls/CallBubble";
import { kaomojiAlone } from "./kaomoji";
import { signsOf } from "./kaomojiAnatomy";

/** (◕ᴗ◕) Alone in its message, a big face: as big as its length allows (messages.css: .kao-solo-*). */
function soloSize(text: string): string {
  const n = signsOf(text.trim()).length;
  return n <= 8 ? "kao-solo-l" : n <= 13 ? "kao-solo-m" : n <= 18 ? "kao-solo-s" : "kao-solo-xs";
}
import { kaomojiText } from "./KaomojiDrawer";
import { MediaGrid } from "./MediaGrid";
import { ThoughtCloud } from "./ThoughtCloud";
import { LongPress, ReactionBar, ReactionPills } from "../chat/MessageReactions";
import { QuoteText } from "../chat/Quote";
import { EmojiSheet } from "./EmojiSheet";
import { FIXED_REACTIONS, readReactionRecents, rememberReaction } from "./reactionEmojis";
import { cybwujiWords, isCybwuji, parseCybwuji } from "./cybwuji/codes";
import { CybwujiFace } from "./cybwuji/Cybwuji";
import { CybwujiMark } from "./cybwuji/Mark";
import { OwnEmoji } from "./ownEmoji/OwnEmoji";
import { CybwujiArrow, CybwujiRow } from "./cybwuji/Pickers";
import { CybwujiSticker } from "./cybwuji/Stickers";
import { rowStartsOpen, useCybwuji, writeRowOpen } from "./cybwuji/settings";
import { fly, isFlying, useFlying } from "./cybwuji/travel";
import type { Message } from "../chat/types";
import { isMojilabCode, sentRecipe } from "../mojilab/sent";
import type { StickerRecipe } from "../mojilab/render/recipe";

/** (⚗) A Mojilab sticker sent into the conversation: loaded only when one shows (it brings the engine). */
const SentSticker = lazy(() => import("../mojilab/SentSticker"));

const RUN_GAP_MS = 5 * 60_000;

const dayKey = (iso: string) => new Date(iso).toDateString();
// One formatter for every message (toLocaleTimeString with options builds a new one at each call:
// the dearest thing of a long conversation on a slow phone).
const HOUR = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });
const time = (iso: string) => HOUR.format(new Date(iso));

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Aujourd'hui";
  if (d.toDateString() === yesterday.toDateString()) return "Hier";
  return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", ...(d.getFullYear() !== today.getFullYear() && { year: "numeric" }) });
}

/** Same sender, same day, a few minutes apart: one block, the tail on the last one. */
function sameRun(a: Message | undefined, b: Message | undefined): boolean {
  return !!a && !!b && !a.kind && !b.kind && a.sender.id === b.sender.id && dayKey(a.createdAt) === dayKey(b.createdAt)
    && Math.abs(new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) < RUN_GAP_MS;
}

const REMOVED: Record<string, [string, string]> = {
  photo: ["Photo supprimée", "photos supprimées"],
  video: ["Vidéo supprimée", "vidéos supprimées"],
  audio: ["Audio supprimé", "audios supprimés"],
  file: ["Fichier supprimé", "fichiers supprimés"],
};

/** What its sender deleted from it (media gallery): « Photo supprimée », « 2 photos supprimées »… */
function removedLabel(kinds: string[] | undefined): string | null {
  if (!kinds?.length) return null;
  const [one, many] = kinds.every((k) => k === kinds[0]) ? REMOVED[kinds[0]] ?? ["Média supprimé", "médias supprimés"] : ["", "médias supprimés"];
  return kinds.length === 1 ? one : `${kinds.length} ${many}`;
}

/** ✓ sent, ✓✓ received, ✓✓ in the accent once read. */
function Ticks({ m }: { m: Message }) {
  const state = m.readAt ? "Lu" : m.deliveredAt ? "Reçu" : "Envoyé";
  const double = state !== "Envoyé";
  return (
    <svg viewBox={double ? "0 0 22 12" : "0 0 16 12"} width={double ? 16 : 11} height={10} role="img" aria-label={state}
      className={state === "Lu" ? "msg-read" : ""} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M1.5 6.5 5 10l8.5-8.5" />
      {double && <path d="M9.5 9 10.5 10 19 1.5" />}
    </svg>
  );
}

/**
 * The conversation, sober: day separators, bubbles grouped by sender, the
 * quoted message above a reply, photos, voice notes and files, reactions.
 * A long press opens the reactions and the actions; a swipe answers. The
 * bubble styles and screen effects sent from MemoCat show as plain messages.
 */
/** 🗑️ How long a deleted message may be taken back (the server says the same, MessageService.UNDO). */
const UNDO_MS = 30_000;

/**
 * 🗑️ On my « Message supprimé », for its 30 s: a little ↶ in a ring that empties as they pass; a
 * touch takes the message back for both. Gone once the time is over.
 */
function UndoDelete({ m, onRestore }: { m: Message; onRestore: (m: Message) => Promise<boolean> }) {
  const until = new Date(m.deletedAt!).getTime() + UNDO_MS;
  const [left, setLeft] = useState(() => until - Date.now());
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (left <= 0) return;
    const t = window.setTimeout(() => setLeft(until - Date.now()), Math.min(left, 1000));
    return () => window.clearTimeout(t);
  }, [left, until]);
  if (left <= 0) return null;
  const ring = 2 * Math.PI * 10;
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void onRestore(m).finally(() => setBusy(false));
      }}
      aria-label={`Annuler la suppression (encore ${Math.ceil(left / 1000)} s)`}
      className="relative -my-1 grid h-7 w-7 shrink-0 place-items-center rounded-full not-italic text-primary press disabled:opacity-50"
    >
      <svg viewBox="0 0 24 24" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="2" />
        <circle
          cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"
          strokeDasharray={ring}
          className="msg-undo-ring"
          style={{ strokeDashoffset: ring * (1 - left / UNDO_MS), animationDuration: `${left}ms`, ["--ring" as string]: `${ring}` }}
        />
      </svg>
      <Icon name="undo" size={13} />
    </button>
  );
}

export function Thread({ messages, myId, partnerName, onOpenImage, onReact, onReply, onEdit, onMeToo, onCall, actions = true, onDelete, onRestore, onKeepSticker }: {
  messages: Message[];
  myId: number | undefined;
  partnerName: string;
  /** A photo was tapped: these photos of the message, opened on that one. */
  onOpenImage: (photos: Asset[], index: number) => void;
  onReact: (messageId: number, emoji: string | null) => void;
  onReply: (m: Message) => void;
  onEdit: (m: Message) => void;
  /** 💭 An answer on their « je pense à toi » cloud (one offered, or « own » and its words). */
  onMeToo: (m: Message, reply: string, text: string | null) => void;
  /** « Rappeler » on a missed call. */
  onCall: (video: boolean) => void;
  /** false: no reactions or actions on a bubble (the guardian's sandbox: nothing there is a real message). */
  actions?: boolean;
  /** 🗑️ My own message: deleted (« Supprimer » after « Copier »), then taken back within 30 s. */
  onDelete?: (m: Message) => void;
  onRestore?: (m: Message) => Promise<boolean>;
  /** (⚗) A received Mojilab sticker, kept among my creations (« Enregistrer »). */
  onKeepSticker?: (recipe: StickerRecipe) => void;
}) {
  const [menu, setMenu] = useState<{ message: Message; anchor: DOMRect } | null>(null);
  const [more, setMore] = useState<Message | null>(null); // every emoji, for this message
  const myReaction = (m: Message) => m.reactions.find((r) => r.userId === myId)?.emoji ?? null;
  /** {@code from}: where a Cybwuji was touched: it goes to the message from there (its mark waits for it). */
  const react = (m: Message, emoji: string, from?: DOMRect) => {
    const again = myReaction(m) === emoji; // the same one again takes it back
    if (!again && !isCybwuji(emoji)) rememberReaction(emoji); // the recents are emojis
    if (!again && from && isCybwuji(emoji)) void fly(emoji, m.id, from, theme);
    onReact(m.id, again ? null : emoji);
  };
  // (✦) The Cybwuji: offered or not (mine, on my account), their row as I want it, their colours.
  // Received ones always show.
  const cyb = useCybwuji();
  const theme = cyb.colours === "theme";
  const [rowOpen, setRowOpen] = useState<boolean | null>(null); // null: as the settings start it
  useEffect(() => {
    if (!menu) setRowOpen(null);
  }, [menu]);
  const rowIsOpen = cyb.enabled && (rowOpen ?? rowStartsOpen(cyb));
  // (✦) Their marks under the messages: those already there when a message is first shown stay still;
  // one that comes after (theirs live, or mine once landed) pops in.
  useFlying(); // (a mark shows once its Cybwuji has landed)
  const knownMarks = useRef(new Map<number, Set<string>>());
  const cybMarks = (m: Message) => {
    const counts = new Map<string, number>();
    for (const r of m.reactions) if (isCybwuji(r.emoji)) counts.set(r.emoji, (counts.get(r.emoji) ?? 0) + 1);
    return [...counts];
  };
  useEffect(() => {
    for (const m of messages) knownMarks.current.set(m.id, new Set(cybMarks(m).map(([code]) => code)));
  });
  /** Words to copy or rewrite (a sticker has none: its code is not for that). */
  const wordy = (m: Message) => !!m.content.trim() && !isCybwuji(m.content.trim()) && !isMojilabCode(m.content);
  const drawReaction = (e: string) => {
    if (isMojilabCode(e)) return <MojiMark code={e} />;
    const c = parseCybwuji(e);
    return c ? <CybwujiFace who={c.who} gesture={c.gesture} size={22} plays={3} theme={theme} className="-my-1" /> : <OwnEmoji emoji={e} />; // (☺) ours, where we have one
  };

  /** (⚗) A received Mojilab sticker, once drawn here: « Enregistrer » keeps it among mine. */
  const keepable = (m: Message) => {
    const code = m.content.trim();
    const recipe = onKeepSticker && m.sender.id !== myId && isMojilabCode(code) ? sentRecipe(code) : undefined;
    return recipe ? () => {
      onKeepSticker!(recipe);
      rememberReaction(code); // and ready to react with, among my last two
    } : undefined;
  };

  return (
    <div className="flex flex-col">
      {messages.map((m, i) => {
        const prev = messages[i - 1];
        const next = messages[i + 1];
        const mine = m.sender.id === myId;
        const lastOfRun = !sameRun(m, next);
        const firstOfRun = !sameRun(prev, m);
        const text = m.content.trim();
        const files = m.attachments?.length ? m.attachments : m.attachment ? [m.attachment] : [];
        const photos = files.filter(isImage);
        const others = files.filter((f) => !isImage(f));
        const removed = removedLabel(m.removedMedia);
        const sticker = text && files.length === 0 && !removed ? parseCybwuji(text) : null; // (✦) a Cybwuji alone: the sticker
        const moji = !!text && files.length === 0 && !removed && isMojilabCode(text); // (⚗) a Mojilab sticker: alive, no bubble
        const kaoAlone = !sticker && !moji && !!text && files.length === 0 && !removed && kaomojiAlone(m.content) !== null; // (◕ᴗ◕) alone: big, no bubble
        const bare = !!text && files.length === 0 && !removed && (!!sticker || moji || kaoAlone || isBare(m.content));
        const url = text && files.length === 0 && !sticker && !moji ? firstUrl(m.content) : null;
        const photoOnly = !text && !removed && files.length > 0 && others.length === 0;
        const day = (!prev || dayKey(prev.createdAt) !== dayKey(m.createdAt)) && (
          <div className="my-3 flex justify-center">
            <span className="msg-day rounded-full px-3 py-1 text-[11px] font-semibold first-letter:uppercase">{dayLabel(m.createdAt)}</span>
          </div>
        );
        if (m.deletedAt && !m.kind) {
          // 🗑️ « Message supprimé », for both; mine keeps its ↶ for 30 s.
          return (
            <Fragment key={m.id}>
              {day}
              <div id={`msg-${m.id}`} className={`flex flex-col ${mine ? "msg-out items-end" : "msg-in items-start"} ${lastOfRun ? "msg-tail" : ""} ${firstOfRun ? "mt-2.5" : "mt-0.5"}`}>
                <div className="msg-bubble msg-deleted flex max-w-[82%] items-center gap-2 text-[13.5px] italic">
                  <Icon name="trash" size={14} className="shrink-0 opacity-80" />
                  Message supprimé
                  {mine && onRestore && <UndoDelete key={m.deletedAt} m={m} onRestore={onRestore} />}
                  <span className="msg-meta ml-1 not-italic leading-none">{time(m.createdAt)}</span>
                </div>
              </div>
            </Fragment>
          );
        }
        if (m.kind === "call") {
          return (
            <Fragment key={m.id}>
              {day}
              <CallBubble m={m} mine={mine} partnerName={partnerName} onCall={onCall} />
            </Fragment>
          );
        }
        if (m.kind === "thinking") {
          // 💭 « Je pense à toi »: a little cloud in the middle; theirs is answered from it (ThoughtCloud).
          return (
            <Fragment key={m.id}>
              {day}
              <ThoughtCloud m={m} mine={mine} partnerName={partnerName} canAnswer={!mine && !m.answeredAt && actions} time={time} onAnswer={onMeToo} />
            </Fragment>
          );
        }
        return (
          <Fragment key={m.id}>
            {day}
            <div id={`msg-${m.id}`} className={`flex flex-col ${mine ? "msg-out items-end" : "msg-in items-start"} ${lastOfRun ? "msg-tail" : ""} ${firstOfRun ? "mt-2.5" : "mt-0.5"}`}>
              <div className={`flex max-w-[82%] flex-col ${mine ? "items-end" : "items-start"}`}>
                <div className="relative">
                <LongPress onLongPress={(anchor) => actions && setMenu({ message: m, anchor })} onSwipe={actions ? () => onReply(m) : undefined}>
                  <div className={bare ? "" : "msg-bubble" + (photoOnly ? " msg-bubble-media" : "")}>
                    {m.replyTo && (
                      <button type="button" onClick={() => flashElement(`msg-${m.replyTo!.id}`)} className="msg-quote mb-1.5 flex w-full items-center gap-2 px-2 py-1 text-left text-[12.5px]">
                        {m.replyTo.attachmentId && (
                          // The photo or GIF it answers, small: which one, when there are several.
                          <AssetImage assetId={m.replyTo.attachmentId} thumbnail className="h-10 w-10 shrink-0 rounded-lg object-cover" />
                        )}
                        <span className="min-w-0 flex-1">
                          <b className="block text-xs">{m.replyTo.senderId === myId ? "Toi" : partnerName}</b>
                          <span className="line-clamp-2 opacity-90"><QuoteText m={m.replyTo} /></span>
                        </span>
                      </button>
                    )}
                    {removed && (
                      <p className={"flex items-center gap-1.5 text-[13px] italic opacity-70 " + (text || files.length ? "mb-1" : "")}>
                        <Icon name="trash" size={13} />
                        {removed}
                      </p>
                    )}
                    {files.length === 1 && (
                      <div className={text ? "mb-1" : ""}>
                        <AttachmentView asset={files[0]} mine={mine} onOpenImage={(a) => onOpenImage([a], 0)} />
                      </div>
                    )}
                    {files.length > 1 && (
                      // Sent together: the photos as one mosaic, then the other files one under the other.
                      <div className={"flex flex-col gap-1.5 " + (text ? "mb-1" : "")}>
                        {photos.length === 1 && <AttachmentView asset={photos[0]} mine={mine} onOpenImage={(a) => onOpenImage([a], 0)} />}
                        {photos.length > 1 && <MediaGrid photos={photos} onOpen={(i) => onOpenImage(photos, i)} />}
                        {others.map((f) => <AttachmentView key={f.id} asset={f} mine={mine} onOpenImage={(a) => onOpenImage([a], 0)} />)}
                      </div>
                    )}
                    {sticker ? (
                      <CybwujiSticker id={m.id} code={text} who={sticker.who} gesture={sticker.gesture} theme={theme} />
                    ) : moji ? (
                      <Suspense fallback={<span className="inline-block h-[132px] w-[132px]" aria-hidden="true" />}>
                        <SentSticker code={text} size={132} />
                      </Suspense>
                    ) : (
                      text && <RichBody text={m.content} className={kaoAlone ? `kao-solo ${soloSize(m.content)}` : "text-[14.5px]"} renderText={kaomojiText} />
                    )}
                    {!bare && (
                      <span className="msg-meta float-right ml-4 mt-1 inline-flex items-center gap-1 leading-none">
                        {m.editedAt && <span className="italic">modifié</span>}
                        {time(m.createdAt)}
                        {mine && <Ticks m={m} />}
                      </span>
                    )}
                  </div>
                </LongPress>
                  {/* (✦) The Cybwuji who reacted: their head beside the bubble, level with its bottom (out of it, never over it). */}
                  {cybMarks(m).length > 0 && (
                    <div className={`absolute bottom-0.5 flex items-center gap-0.5 ${mine ? "right-full mr-1 flex-row-reverse" : "left-full ml-1"}`}>
                      {cybMarks(m).map(([code, n]) => {
                        const c = parseCybwuji(code)!;
                        const known = knownMarks.current.get(m.id);
                        return (
                          <CybwujiMark
                            key={code}
                            messageId={m.id}
                            code={code}
                            who={c.who}
                            gesture={c.gesture}
                            count={n}
                            theme={theme}
                            fresh={!!known && !known.has(code)}
                            waiting={isFlying(m.id, code)}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
                {bare && (
                  <span className="msg-meta mt-1 inline-flex items-center gap-1 px-1">
                    {time(m.createdAt)}
                    {mine && <Ticks m={m} />}
                  </span>
                )}
                {m.reactions.some((r) => !isCybwuji(r.emoji)) && (
                  <div className="mt-0.5 self-start px-1">
                    <ReactionPills
                      reactions={m.reactions.filter((r) => !isCybwuji(r.emoji))}
                      myId={myId}
                      draw={drawReaction}
                      say={(e) => (isMojilabCode(e) ? "sticker" : cybwujiWords(e))}
                      onOpen={() => {
                        const el = document.getElementById(`msg-${m.id}`);
                        if (el) setMenu({ message: m, anchor: el.getBoundingClientRect() });
                      }}
                    />
                  </div>
                )}
                {url && <LinkPreview url={url} className="mt-1 w-72 max-w-full" />}
              </div>
            </div>
          </Fragment>
        );
      })}
      {menu && (
        <ReactionBar
          anchor={menu.anchor}
          mine={menu.message.sender.id === myId}
          emojis={[...FIXED_REACTIONS]}
          recents={readReactionRecents()}
          draw={(e) => (isMojilabCode(e) ? <MojiMark code={e} /> : <OwnEmoji emoji={e} />)}
          onMore={() => {
            setMore(menu.message);
            setMenu(null);
          }}
          current={myReaction(menu.message)}
          copyText={wordy(menu.message) ? menu.message.content : null}
          onReply={() => onReply(menu.message)}
          onKeep={keepable(menu.message)}
          onEdit={menu.message.sender.id === myId && wordy(menu.message) ? () => onEdit(menu.message) : undefined}
          onDelete={onDelete && menu.message.sender.id === myId && !menu.message.kind ? () => onDelete(menu.message) : undefined}
          onPick={(emoji) => {
            react(menu.message, emoji);
            setMenu(null);
          }}
          onClose={() => setMenu(null)}
          unroll={
            cyb.enabled
              ? {
                  open: rowIsOpen,
                  label: rowIsOpen ? "Ranger les Cybwuji" : "Les Cybwuji",
                  onToggle: () => {
                    setRowOpen(!rowIsOpen);
                    writeRowOpen(!rowIsOpen);
                  },
                  arrow: <CybwujiArrow open={rowIsOpen} theme={theme} />,
                  row: (
                    <CybwujiRow
                      current={myReaction(menu.message)}
                      theme={theme}
                      onPick={(code, from) => {
                        react(menu.message, code, from);
                        setMenu(null);
                      }}
                    />
                  ),
                }
              : undefined
          }
        />
      )}
      {more && (
        <EmojiSheet
          onPick={(emoji, from) => {
            react(more, emoji, from);
            setMore(null);
          }}
          onClose={() => setMore(null)}
          cybwuji={cyb.enabled ? { theme } : undefined}
        />
      )}
    </div>
  );
}

/** (⚗) A Mojilab sticker as a reaction: its small head, still (as the Cybwuji's). */
function MojiMark({ code }: { code: string }) {
  return (
    <Suspense fallback={<span className="inline-block h-[22px] w-[22px]" aria-hidden="true" />}>
      <span className="-my-1 inline-flex">
        <SentSticker code={code} size={22} still />
      </span>
    </Suspense>
  );
}
