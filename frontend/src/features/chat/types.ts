import type { Asset } from "../../lib/api/assets";
import type { User } from "../auth/api";

export interface Message {
  id: number;
  sender: User;
  content: string; // may be empty when an attachment is sent alone
  attachment: Asset | null;
  createdAt: string;
  reactions: MessageReaction[]; // one emoji per person, oldest first
  replyTo: ReplyPreview | null; // the earlier message this one answers
  style?: string | null; // bubble style: "shout" | "whisper" | "shake" (see looks.ts)
  effect?: string | null; // full-screen effect played for both (see looks.ts)
  deliveredAt?: string | null; // when it reached the other one's app or phone (✓✓), null until then
  readAt?: string | null; // when the other one saw it (✓✓ in colour), null until then
  editedAt?: string | null; // when its sender last rewrote it ("modifié"), null if never
  kind?: string | null; // null: a usual message; "thinking": « … pense à toi 💭 », no text
  attachments?: Asset[]; // all the files sent together, in order (the first one is also `attachment`)
  answeredAt?: string | null; // a « pense à toi » cloud: when the other one said « moi aussi », null until then
  thoughtReply?: string | null; // 💭 what was answered to it (thoughtReplies.ts: a key, or "own"); null: « Moi aussi » of before
  thoughtText?: string | null; // 💭 the answer's own words, when "own"
  removedMedia?: string[]; // files its sender deleted (media gallery): "photo" | "video" | "audio" | "file"
  // A call (kind "call", its sender called): picked up at answeredAt, over at callEndedAt.
  callVideo?: boolean | null;
  callState?: CallState | null;
  callEndedAt?: string | null;
  /** 🗑️ Its sender deleted it then (« Message supprimé », nothing of it left); its sender may take it back for 30 s. */
  deletedAt?: string | null;
}

export type CallState = "ringing" | "ongoing" | "ended" | "missed" | "declined";

/** What the two phones tell each other to connect (passed on by the server, see CallSignalController). */
export interface CallSignal {
  callId: number;
  type: "offer" | "answer" | "ice" | "camera";
  data: string;
  from?: number; // stamped by the server
}

/** Broadcast on /topic/chat-read: readerId has seen the other one's messages up to upToId. */
export interface ChatRead {
  readerId: number;
  upToId: number;
  readAt: string;
}

/** Broadcast on /topic/chat-delivered: the other one's messages up to upToId reached receiverId. */
export interface ChatDelivered {
  receiverId: number;
  upToId: number;
  deliveredAt: string;
}

/** Broadcast on /topic/chat-typing while someone types (never stored). */
export interface Typing {
  userId: number;
  name: string;
}

/** The quoted message shown above a reply. */
export interface ReplyPreview {
  id: number;
  senderId: number;
  senderName: string;
  excerpt: string;
  attachment: "image" | "gif" | "audio" | "video" | "file" | null;
  /** Its photo or GIF (the first, when several went together): shown small in the quote. */
  attachmentId?: number | null;
  /** 🗑️ The quoted message was deleted: « Message supprimé ». */
  deleted?: boolean;
}

export interface MessageReaction {
  userId: number;
  emoji: string;
}

/** Broadcast on /topic/message-reactions and returned by reactToMessage. */
export interface MessageReactions {
  messageId: number;
  reactions: MessageReaction[];
}

export interface Page<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}
