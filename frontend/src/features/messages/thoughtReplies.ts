import type { Message } from "../chat/types";

/**
 * 💭 The answers offered on a « je pense à toi » cloud: the same keys and words as the server's
 * (backend chat/ThoughtReplies). Words that answer « … pense à toi », said the same whoever says them.
 * « own »: a few words of one's own ({@link OWN_MAX} signs at most).
 */
export const THOUGHT_REPLIES: { key: string; words: string }[] = [
  { key: "metoo", words: "Moi aussi, je pense à toi" },
  { key: "glad", words: "Ça me fait plaisir que tu penses à moi" },
  { key: "timing", words: "Tu tombes bien, je pensais justement à toi" },
  { key: "smile", words: "Ça me donne le sourire" },
  { key: "miss", words: "Toi aussi, tu me manques" },
  { key: "soon", words: "J'ai hâte de te retrouver" },
  { key: "call", words: "Tu m'appelles quand tu peux ?" },
];

export const OWN = "own";
export const OWN_MAX = 40;

/** What was answered to a cloud (one answered before the choice: « Moi aussi »). */
export function thoughtWords(m: Pick<Message, "thoughtReply" | "thoughtText">): string {
  if (m.thoughtReply === OWN && m.thoughtText) return m.thoughtText;
  return THOUGHT_REPLIES.find((r) => r.key === m.thoughtReply)?.words ?? THOUGHT_REPLIES[0].words;
}
