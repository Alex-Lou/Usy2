package com.memocat.chat.dto;

import com.memocat.domain.Message;
import com.memocat.push.Previews;

/**
 * The quoted message shown above a reply: who wrote it and a short excerpt.
 * {@code attachment} is "image", "gif", "audio", "video", "file" or null; for a photo or a GIF,
 * {@code attachmentId} is that picture (the first, when several went together), shown small.
 */
public record ReplyPreviewDto(Long id, Long senderId, String senderName, String excerpt, String attachment,
                              Long attachmentId, boolean deleted) {

    static final int MAX_EXCERPT = 140;

    public ReplyPreviewDto(Long id, Long senderId, String senderName, String excerpt, String attachment, Long attachmentId) {
        this(id, senderId, senderName, excerpt, attachment, attachmentId, false);
    }

    public static ReplyPreviewDto from(Message m) {
        if (m.getDeletedAt() != null) {
            // 🗑️ The quoted message was deleted: « Message supprimé », nothing of what it said.
            return new ReplyPreviewDto(m.getId(), m.getSender().getId(), m.getSender().getDisplayName(), "", null, null, true);
        }
        // One line, never cut inside an emoji, a sticker in words (as in a notification).
        String shortened = Previews.shorten(m.getContent(), MAX_EXCERPT);
        String excerpt = shortened == null ? "" : shortened;
        String type = m.getAttachment() == null ? null : m.getAttachment().getContentType();
        String attachment = type == null ? null
                : type.equals("image/gif") ? "gif" : type.startsWith("image/") ? "image" : type.startsWith("audio/") ? "audio"
                : type.startsWith("video/") ? "video" : "file";
        Long picture = "image".equals(attachment) || "gif".equals(attachment) ? m.getAttachment().getId() : null;
        return new ReplyPreviewDto(m.getId(), m.getSender().getId(), m.getSender().getDisplayName(), excerpt, attachment, picture);
    }
}
