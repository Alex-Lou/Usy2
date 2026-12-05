import { listen, publishLive } from "../../lib/api/live";
import type { CallSignal, ChatDelivered, ChatRead, Message, MessageReactions, Typing } from "./types";
import { NO_LOOK, type MessageLook } from "./looks";

/**
 * The conversation on the app's live connection (lib/api/live, joined by the caller): new
 * messages, reactions, the ✓✓ of received and read messages, "… écrit", edits, the calls' signals.
 * @return stop listening
 */
export function listenToChat(h: {
  onMessage: (m: Message) => void;
  onReactions: (r: MessageReactions) => void;
  onRead: (r: ChatRead) => void;
  onTyping: (t: Typing) => void;
  onDelivered: (d: ChatDelivered) => void;
  onEdited: (m: Message) => void;
  onCallSignal: (s: CallSignal) => void;
}): () => void {
  const stops = [
    listen("/topic/messages", h.onMessage),
    listen("/topic/message-reactions", h.onReactions),
    listen("/topic/chat-read", h.onRead),
    listen("/topic/message-edited", h.onEdited),
    listen("/topic/chat-delivered", h.onDelivered),
    listen("/topic/chat-typing", h.onTyping),
    listen("/topic/call-signal", h.onCallSignal),
  ];
  return () => stops.forEach((stop) => stop());
}

/**
 * `attachmentIds`: up to 10 photos/GIFs/files uploaded first, in order (see attachments.ts);
 * `replyToId`: the earlier message this one answers.
 * @return false when not connected (nothing sent: it waits in the outbox)
 */
export function sendMessage(content: string, attachmentIds: number[] = [], replyToId: number | null = null, look: MessageLook = NO_LOOK): boolean {
  return publishLive("/app/chat.send", { content, attachmentAssetId: attachmentIds[0] ?? null, attachmentAssetIds: attachmentIds, replyToId, style: look.style, effect: look.effect });
}

/** The conversation is on screen up to this message: the other one sees it read (✓✓ in colour). */
export function sendRead(upToId: number): void {
  publishLive("/app/chat.read", { upToId });
}

/** I am typing (the server passes it on at most once a second). */
export function sendTyping(): void {
  publishLive("/app/chat.typing", {});
}

/** To the other phone, during a call (offer, answer, network paths, camera on/off). */
export function sendCallSignal(signal: CallSignal): boolean {
  return publishLive("/app/call.signal", signal);
}
