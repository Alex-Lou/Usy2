import { apiRequest } from "../../lib/api/client";
import type { Message, MessageReactions, Page } from "./types";

export function getHistory(page = 0, size = 30): Promise<Page<Message>> {
  return apiRequest<Page<Message>>(`/api/messages?page=${page}&size=${size}`);
}

/** Sets my emoji on a message; the same emoji again (or null) removes it. */
export function reactToMessage(messageId: number, emoji: string | null): Promise<MessageReactions> {
  return apiRequest<MessageReactions>(`/api/messages/${messageId}/reaction`, { method: "PUT", body: { emoji } });
}

/** Rewrites one of my messages; both screens get the new version live (/topic/message-edited). */
/** « Moi aussi » on the other one's « je pense à toi » cloud. */
export function answerThought(messageId: number): Promise<Message> {
  return apiRequest<Message>(`/api/messages/${messageId}/me-too`, { method: "POST" });
}

/** 🗑️ Deletes one of my messages (« Message supprimé » for both, live); 30 s to take it back. */
export function deleteMessage(messageId: number): Promise<Message> {
  return apiRequest<Message>(`/api/messages/${messageId}`, { method: "DELETE" });
}

/** 🗑️ Takes a deleted message of mine back, within its 30 s. */
export function restoreMessage(messageId: number): Promise<Message> {
  return apiRequest<Message>(`/api/messages/${messageId}/restore`, { method: "POST" });
}

export function editMessage(messageId: number, content: string): Promise<Message> {
  return apiRequest<Message>(`/api/messages/${messageId}`, { method: "PUT", body: { content } });
}
