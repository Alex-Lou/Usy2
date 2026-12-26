import { useCallback, useEffect, useRef, useState } from "react";
import type { Asset } from "../../lib/api/assets";
import { useNotifications } from "../../app/notifications";
import { feel } from "../../lib/feel";
import { answerThought, deleteMessage, editMessage, getHistory, reactToMessage, restoreMessage } from "../chat/api";
import { listenToChat, sendCallSignal, sendMessage, sendRead, sendTyping } from "../chat/chatClient";
import type { CallSignal, Message, MessageReaction, ReplyPreview } from "../chat/types";
import { refreshUnread } from "../chat/unread";
import { isLooking, markActive } from "../notifications/notifClient";
import { joinLive, onLiveStatus } from "../../lib/api/live";
import { clearConversationNotifications } from "../notifications/systemNotify";
import { isMuted } from "./quiet";
import { emitScene } from "./scene/sceneBus";

const PAGE = 30;
const SLOW_AFTER_MS = 2500; // « Connexion… » only shows when it takes longer than this
const WAITING_AFTER_MS = 6000; // the messages not there after this long: « Les messages arrivent… Réessayer »
const MY_TYPING_MS = 3000; // for the living scene: I stopped typing after this long without a key

/** A message written while the connection was not there yet: it leaves as soon as it is. */
export interface Outgoing {
  key: number;
  text: string;
  attachments: Asset[];
  replyToId: number | null;
}

/**
 * 🗑️ A reply's quote of a message that was just deleted (« Message supprimé », nothing of it left on
 * screen) or taken back (its words again, as the server would quote them).
 */
function quoteOf(quote: ReplyPreview, m: Message): ReplyPreview {
  if (m.deletedAt) return { ...quote, deleted: true, excerpt: "", attachment: null, attachmentId: null };
  const type = m.attachment?.contentType ?? null;
  const attachment = !type ? null : type === "image/gif" ? "gif" : type.startsWith("image/") ? "image" : type.startsWith("audio/") ? "audio" : type.startsWith("video/") ? "video" : "file";
  return { ...quote, deleted: false, excerpt: m.content.slice(0, 140), attachment, attachmentId: attachment === "image" || attachment === "gif" ? m.attachment?.id ?? null : null };
}

/** Adds messages not seen yet, keeping chronological (id) order. */
function mergeById(prev: Message[], fresh: Message[]): Message[] {
  const known = new Set(prev.map((m) => m.id));
  return [...prev, ...fresh.filter((m) => !known.has(m.id))].sort((a, b) => a.id - b.id);
}

/**
 * The one conversation, live: history by pages, the socket (new messages,
 * reactions, ✓✓, « écrit… », edits), and the actions on it. The same server
 * and the same messages as MemoCat's chat; only the screen differs.
 * {@code reading}: false while the guardian's sandbox is on screen instead: nothing of theirs counts as seen.
 */
export function useConversation(myId: number | undefined, reading = true) {
  const [messages, setMessages] = useState<Message[]>([]);
  // What is on screen now, for telling the living scene only what is new (not in a state updater).
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [connected, setConnected] = useState(false);
  const [page, setPage] = useState(0);
  const [hasOlder, setHasOlder] = useState(false);
  const [typing, setTyping] = useState(false);
  const [slow, setSlow] = useState(false);
  const [outbox, setOutbox] = useState<Outgoing[]>([]);
  const outboxKey = useRef(0);
  const callListeners = useRef(new Set<(s: CallSignal) => void>());
  const myIdRef = useRef(myId);
  myIdRef.current = myId;
  const typingTimer = useRef<number | null>(null);
  const myTypingTimer = useRef<number | null>(null);
  const everConnected = useRef(false);
  const { reload, items: bell, markSeen } = useNotifications();
  const reloadBell = useRef(reload);
  reloadBell.current = reload;

  const loadLatest = useCallback(() => {
    getHistory(0, PAGE)
      .then((p) => {
        setMessages((prev) => mergeById(prev, [...p.content].reverse()));
        setHasOlder((h) => h || p.totalPages > 1);
        setLoaded(true);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, []);
  useEffect(loadLatest, [loadLatest]);

  // Still not there (a request that hung or failed): never an empty screen without a word. After a
  // few seconds, « Réessayer » (waiting); and asked again by itself when the live connection opens
  // (the server answers: the first time too) and when the app comes back to the front.
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (loaded) {
      setWaiting(false);
      return;
    }
    const t = window.setTimeout(() => setWaiting(true), WAITING_AFTER_MS);
    return () => window.clearTimeout(t);
  }, [loaded]);
  const loadedRef = useRef(loaded);
  loadedRef.current = loaded;
  useEffect(() => {
    const back = () => {
      if (document.visibilityState === "visible" && !loadedRef.current) loadLatest();
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [loadLatest]);

  // A rewritten message keeps what this screen knows better (ticks that moved since).
  // Its files may have changed too: its sender deleted some (media gallery); a call, its state.
  const replace = useCallback((edited: Message) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === edited.id ? {
        ...m, content: edited.content, editedAt: edited.editedAt, reactions: edited.reactions, answeredAt: edited.answeredAt,
        thoughtReply: edited.thoughtReply ?? null, thoughtText: edited.thoughtText ?? null,
        attachment: edited.attachment, attachments: edited.attachments, removedMedia: edited.removedMedia,
        callState: edited.callState, callEndedAt: edited.callEndedAt, deletedAt: edited.deletedAt ?? null,
        // 🗑️ Deleted: its own quote goes too; taken back: the one this screen knew comes back.
        replyTo: edited.deletedAt ? null : edited.replyTo ?? m.replyTo,
      } : m.replyTo?.id === edited.id ? { ...m, replyTo: quoteOf(m.replyTo, edited) } : m)),
    );
  }, []);
  const setReactions = useCallback((messageId: number, reactions: MessageReaction[]) => {
    setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, reactions } : m)));
  }, []);

  useEffect(() => {
    const stopTyping = () => {
      if (typingTimer.current !== null) {
        window.clearTimeout(typingTimer.current);
        emitScene({ type: "typing", side: "her", on: false });
      }
      typingTimer.current = null;
      setTyping(false);
    };
    const leave = joinLive(); // the app's one live connection (lib/api/live): shared with the notifications
    const stopListening = listenToChat({
      onMessage: (m) => {
        const mine = m.sender.id === myIdRef.current;
        if (!mine) {
          stopTyping();
          if (document.visibilityState === "visible" && !isMuted()) feel.message(); // 🔕 not under the sourdine
        }
        if (!messagesRef.current.some((x) => x.id === m.id)) emitScene({ type: "msg", side: mine ? "me" : "her", id: m.id, replyToId: m.replyTo?.id ?? null });
        setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
      },
      onReactions: (r) => {
        // Theirs only: mine was told when I chose it (react, below).
        const before = messagesRef.current.find((m) => m.id === r.messageId)?.reactions ?? [];
        const added = r.reactions.some((n) => n.userId !== myIdRef.current && !before.some((b) => b.userId === n.userId && b.emoji === n.emoji));
        if (added) emitScene({ type: "react", side: "her", id: r.messageId });
        setReactions(r.messageId, r.reactions);
      },
      onRead: (r) => {
        if (r.readerId === myIdRef.current) {
          refreshUnread();
          void reloadBell.current(); // the server marked the conversation's notifications read
          void clearConversationNotifications(); // and the phone's shade lets them go too
          return;
        }
        const newlyRead = messagesRef.current.filter((m) => m.sender.id !== r.readerId && m.id <= r.upToId && !m.readAt);
        if (newlyRead.length) emitScene({ type: "seen", id: newlyRead[newlyRead.length - 1].id });
        setMessages((prev) =>
          prev.map((m) => (m.sender.id !== r.readerId && m.id <= r.upToId && !m.readAt ? { ...m, readAt: r.readAt, deliveredAt: m.deliveredAt ?? r.readAt } : m)),
        );
      },
      onTyping: (t) => {
        if (t.userId === myIdRef.current) return;
        setTyping(true);
        if (typingTimer.current !== null) window.clearTimeout(typingTimer.current);
        else emitScene({ type: "typing", side: "her", on: true });
        typingTimer.current = window.setTimeout(stopTyping, 5000);
      },
      onDelivered: (d) => {
        if (d.receiverId === myIdRef.current) return;
        setMessages((prev) => prev.map((m) => (m.sender.id !== d.receiverId && m.id <= d.upToId && !m.deliveredAt ? { ...m, deliveredAt: d.deliveredAt } : m)));
      },
      onEdited: replace,
      onCallSignal: (signal) => callListeners.current.forEach((listener) => listener(signal)),
    });
    const stopStatus = onLiveStatus(setConnected);
    return () => {
      stopTyping();
      stopStatus();
      stopListening();
      leave();
    };
  }, [replace, setReactions]);

  // « Connexion… » only when it really takes a while (no flash on every opening).
  useEffect(() => {
    if (connected) {
      setSlow(false);
      return;
    }
    const t = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => window.clearTimeout(t);
  }, [connected]);

  // Connected: what was written meanwhile leaves, in order.
  useEffect(() => {
    if (!connected || outbox.length === 0) return;
    const sent = new Set<number>();
    for (const o of outbox) {
      if (!sendMessage(o.text, o.attachments.map((a) => a.id), o.replyToId)) break; // the socket fell again: the rest leave at the next connection
      sent.add(o.key);
    }
    if (sent.size > 0) setOutbox((list) => list.filter((o) => !sent.has(o.key)));
  }, [connected, outbox]);

  // Back online after a while (the phone slept): catch up on what was missed.
  useEffect(() => {
    if (!connected) return;
    if (!everConnected.current) {
      everConnected.current = true;
      return;
    }
    loadLatest();
  }, [connected, loadLatest]);
  // Connected while the messages are still not there (above, the first connection asks nothing).
  useEffect(() => {
    if (connected && !loaded) loadLatest();
  }, [connected, loaded, loadLatest]);

  // On screen, the conversation's banners in the phone's shade are already seen.
  useEffect(() => {
    const clear = () => document.visibilityState === "visible" && void clearConversationNotifications();
    clear();
    document.addEventListener("visibilitychange", clear);
    return () => document.removeEventListener("visibilitychange", clear);
  }, []);

  // Looked at (on screen and touched lately), their newest message counts as seen:
  // their ticks turn to colour. A screen left open with nobody in front (a computer)
  // reads nothing, so the phone still rings. Seen as soon as someone comes back.
  const lastReadSent = useRef(0);
  useEffect(() => {
    const tell = () => {
      if (!reading || !connected || !isLooking()) return; // (in the guardian's sandbox, nothing of theirs is on screen)
      const theirs = messages.filter((m) => m.sender.id !== myId);
      const newest = theirs[theirs.length - 1];
      if (newest && newest.id > lastReadSent.current && !newest.readAt) {
        lastReadSent.current = newest.id;
        sendRead(newest.id);
      }
    };
    const back = () => {
      if (document.visibilityState !== "visible") return;
      markActive(); // a touch, a key, or the app brought back: someone is there
      tell();
    };
    const ACTIVITY = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    tell();
    document.addEventListener("visibilitychange", back);
    for (const type of ACTIVITY) window.addEventListener(type, back, { passive: true });
    return () => {
      document.removeEventListener("visibilitychange", back);
      for (const type of ACTIVITY) window.removeEventListener(type, back);
    };
  }, [messages, connected, myId, reading]);

  // Looked at, the conversation shows its « pense à toi » clouds (and their « … aussi ») and its calls
  // (a missed one included): their entries are seen too, so MemoCat's bell and the phones' shades let
  // them go (NotificationsListener).
  useEffect(() => {
    const sent = new Set<number>(); // until the bell shows them read (several events in one touch)
    const seen = () => {
      if (!reading || !isLooking()) return;
      const ids = bell.filter((n) => (n.tag === "thinking" || n.tag === "call") && !n.read && !sent.has(n.id)).map((n) => n.id);
      if (!ids.length) return;
      ids.forEach((id) => sent.add(id));
      markSeen(ids);
    };
    const back = () => {
      if (document.visibilityState !== "visible") return;
      markActive();
      seen();
    };
    const ACTIVITY = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    seen();
    document.addEventListener("visibilitychange", back);
    for (const type of ACTIVITY) window.addEventListener(type, back, { passive: true });
    return () => {
      document.removeEventListener("visibilitychange", back);
      for (const type of ACTIVITY) window.removeEventListener(type, back);
    };
  }, [bell, markSeen, reading]);

  const loadOlder = useCallback(async () => {
    const next = page + 1;
    const p = await getHistory(next, PAGE);
    setMessages((prev) => mergeById(prev, [...p.content].reverse()));
    setPage(next);
    setHasOlder(next + 1 < p.totalPages);
  }, [page]);

  // I stopped typing (sent, or no key for a while): my living scene calms down.
  const stopMyTyping = useCallback(() => {
    if (myTypingTimer.current === null) return;
    window.clearTimeout(myTypingTimer.current);
    myTypingTimer.current = null;
    emitScene({ type: "typing", side: "me", on: false });
  }, []);
  useEffect(() => stopMyTyping, [stopMyTyping]);

  const send = useCallback((text: string, attachments: Asset[], replyToId: number | null) => {
    feel.tap();
    stopMyTyping();
    if (sendMessage(text, attachments.map((a) => a.id), replyToId)) return;
    // Not connected (or closed in between): it waits, and leaves at the next connection.
    setOutbox((list) => [...list, { key: ++outboxKey.current, text, attachments, replyToId }]);
  }, [stopMyTyping]);

  // Optimistic: my emoji shows at once, and goes back if the server refuses.
  const react = useCallback(
    (messageId: number, emoji: string | null) => {
      if (myId == null) return;
      const before = messages.find((m) => m.id === messageId)?.reactions ?? [];
      const others = before.filter((r) => r.userId !== myId);
      if (emoji) emitScene({ type: "react", side: "me", id: messageId });
      setReactions(messageId, emoji ? [...others, { userId: myId, emoji }] : others);
      reactToMessage(messageId, emoji)
        .then((r) => setReactions(r.messageId, r.reactions))
        .catch(() => setReactions(messageId, before));
    },
    [messages, myId, setReactions],
  );

  // 🗑️ Mine, deleted at once on this screen (the server tells both); back as it was if refused.
  const remove = useCallback(
    (target: Message) => {
      replace({ ...target, content: "", attachment: null, attachments: [], reactions: [], deletedAt: new Date().toISOString() });
      deleteMessage(target.id)
        .then(replace)
        .catch(() => replace(target));
    },
    [replace],
  );
  // 🗑️ Taken back within its 30 s: as it was (or still deleted, if too late).
  const restore = useCallback(
    (target: Message) =>
      restoreMessage(target.id)
        .then(replace)
        .then(() => true)
        .catch(() => false),
    [replace],
  );

  const edit = useCallback(
    (target: Message, text: string) => {
      replace({ ...target, content: text, editedAt: new Date().toISOString() });
      editMessage(target.id, text)
        .then(replace)
        .catch(() => replace(target)); // refused: back as it was
    },
    [replace],
  );

  // While I type: tell the other one, every few seconds at most (and my living scene, while it lasts).
  const lastTypingSent = useRef(0);
  const notifyTyping = useCallback(() => {
    if (myTypingTimer.current === null) emitScene({ type: "typing", side: "me", on: true });
    else window.clearTimeout(myTypingTimer.current);
    myTypingTimer.current = window.setTimeout(stopMyTyping, MY_TYPING_MS);
    if (Date.now() - lastTypingSent.current < 2500) return;
    lastTypingSent.current = Date.now();
    sendTyping();
  }, [stopMyTyping]);

  // 💭 An answer on their cloud: shown at once, taken back if the server refuses.
  const meToo = useCallback(
    (cloud: Message, reply = "metoo", text: string | null = null) => {
      replace({ ...cloud, answeredAt: new Date().toISOString(), thoughtReply: reply, thoughtText: text });
      answerThought(cloud.id, reply, text)
        .then(replace)
        .catch(() => replace(cloud));
    },
    [replace],
  );

  // Calls (features/calls): what the other phone says, and saying it back.
  const onCallSignal = useCallback((listener: (s: CallSignal) => void) => {
    callListeners.current.add(listener);
    return () => void callListeners.current.delete(listener);
  }, []);
  const callSignal = useCallback((signal: CallSignal) => sendCallSignal(signal), []);

  return { messages, loaded, failed, waiting, connected, slow, outbox, hasOlder, typing, loadLatest, loadOlder, send, react, edit, remove, restore, meToo, notifyTyping, onCallSignal, callSignal };
}
