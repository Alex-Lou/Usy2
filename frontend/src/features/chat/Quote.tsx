import { Icon, type IconName } from "../../components/ui/Icon";
import { cybwujiWords, isCybwuji } from "../messages/cybwuji/codes";
import { isMojilabCode } from "../mojilab/sent";
import type { Message, ReplyPreview } from "./types";

const STICKER = /\[\[s:[a-z0-9-]+\]\]/g;

/**
 * Text as words: a lone sticker reads « ✨ Sticker », one among words « ✨ », a Cybwuji sticker its
 * name and gesture (« Miko, bisou »), never their codes.
 */
export function plainText(text: string): string {
  const t = text.trim();
  if (/^\[\[s:[a-z0-9-]+\]\]$/.test(t)) return "✨ Sticker";
  if (isCybwuji(t)) return cybwujiWords(t);
  if (isMojilabCode(t)) return "✨ Sticker"; // (⚗) a Mojilab sticker
  return t.replace(STICKER, "✨");
}

/** What a message carries, as our icon and its word (no text: a photo, a voice message…). */
const CARRIES: Record<string, { icon: IconName; word: string }> = {
  gif: { icon: "film", word: "GIF" },
  image: { icon: "camera", word: "Photo" },
  audio: { icon: "mic", word: "Message vocal" },
  video: { icon: "video", word: "Vidéo" },
  file: { icon: "paperclip", word: "Fichier" },
};

/** One line for a quoted message: its text, or what it carries (our icon, then its word). */
export function QuoteText({ m }: { m: Pick<Message, "content" | "attachment"> | ReplyPreview }) {
  if ("excerpt" in m && m.deleted) return <span className="italic">Message supprimé</span>;
  const raw = "excerpt" in m ? m.excerpt : m.content;
  if (/^\[\[s:[a-z0-9-]+\]\]$/.test(raw.trim())) {
    return (
      <>
        <Icon name="sparkles" size={13} className="mr-1 inline-block align-[-2px]" />
        Sticker
      </>
    );
  }
  const text = plainText(raw);
  if (text) return <>{text}</>;
  const type = "excerpt" in m ? null : m.attachment?.contentType;
  const kind = "excerpt" in m ? m.attachment
    : !type ? null : type === "image/gif" ? "gif" : type.startsWith("image/") ? "image" : type.startsWith("audio/") ? "audio" : type.startsWith("video/") ? "video" : "file";
  const carries = kind ? CARRIES[kind] : undefined;
  if (!carries) return <>…</>;
  return (
    <>
      <Icon name={carries.icon} size={13} className="mr-1 inline-block align-[-2px]" />
      {carries.word}
    </>
  );
}

/** The quoted message above a reply; a tap scrolls to the original when it is loaded. */
export function Quote({ reply, myId }: { reply: ReplyPreview; myId: number | undefined }) {
  function jump() {
    const el = document.getElementById(`msg-${reply.id}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("mc-flash");
    window.setTimeout(() => el.classList.remove("mc-flash"), 1200);
  }
  return (
    <button
      type="button"
      onClick={jump}
      aria-label={`Message cité de ${reply.senderId === myId ? "toi" : reply.senderName}`}
      className="block w-full min-w-40 max-w-72 rounded-token-sm border-l-4 border-primary bg-surface-2 px-2.5 py-1.5 text-left text-xs press"
    >
      <span className="block font-semibold text-primary">{reply.senderId === myId ? "Toi" : reply.senderName}</span>
      <span className="line-clamp-2 block text-text-muted"><QuoteText m={reply} /></span>
    </button>
  );
}
