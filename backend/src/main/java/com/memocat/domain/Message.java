package com.memocat.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * A chat message in the single conversation between the two users. The recipient
 * is implicit (the other user). {@code deliveredAt}: when it reached the other
 * one's app or phone (✓✓); {@code readAt}: when they saw it on screen (✓✓ in
 * colour); both null until then.
 */
@Entity
@Table(name = "message")
public class Message {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sender_id", nullable = false)
    private User sender;

    @Column(nullable = false)
    private String content;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "read_at")
    private Instant readAt;

    @Column(name = "delivered_at")
    private Instant deliveredAt;

    /** Last time its sender changed the text (null: never). */
    @Column(name = "edited_at")
    private Instant editedAt;

    /** Optional photo, GIF or document sent with the message. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "attachment_asset_id")
    private Asset attachment;

    /** Optional earlier message this one answers. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reply_to_id")
    private Message replyTo;

    /** Optional bubble style: "shout", "whisper" or "shake" (see MessageLooks). */
    @Column(length = 16)
    private String style;

    /** Optional full-screen effect played for both: "confetti", "hearts"… (see MessageLooks). */
    @Column(length = 16)
    private String effect;

    /** Null for a usual message; {@link #THINKING} for « … pense à toi 💭 » (no text). */
    @Column(length = 16)
    private String kind;

    public static final String THINKING = "thinking";

    /** « Moi aussi » from the other one on a « je pense à toi » cloud (null until then). */
    @Column(name = "answered_at")
    private Instant answeredAt;

    /** Kinds of the files its sender removed ("photo", "video", "audio", "file"), comma-separated. */
    @Column(name = "removed_media", length = 64)
    private String removedMedia;

    protected Message() {
        // for JPA
    }

    public Message(User sender, String content, Asset attachment) {
        this(sender, content, attachment, null);
    }

    public Message(User sender, String content, Asset attachment, Message replyTo) {
        this(sender, content, attachment, replyTo, null, null);
    }

    public Message(User sender, String content, Asset attachment, Message replyTo, String style, String effect) {
        this.sender = sender;
        this.content = content;
        this.attachment = attachment;
        this.replyTo = replyTo;
        this.style = style;
        this.effect = effect;
    }

    /** « Je pense à toi », kept in the conversation as a little cloud. */
    public static Message thought(User sender) {
        Message m = new Message(sender, "", null);
        m.kind = THINKING;
        return m;
    }

    public String getKind() {
        return kind;
    }

    public Instant getAnsweredAt() {
        return answeredAt;
    }

    /** The other one answered « moi aussi » to this cloud (once). */
    public void answer(Instant when) {
        this.answeredAt = when;
    }

    public String getStyle() {
        return style;
    }

    public String getEffect() {
        return effect;
    }

    public Message getReplyTo() {
        return replyTo;
    }

    @PrePersist
    void onCreate() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }

    public Long getId() {
        return id;
    }

    public User getSender() {
        return sender;
    }

    public String getContent() {
        return content;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getReadAt() {
        return readAt;
    }

    public Instant getDeliveredAt() {
        return deliveredAt;
    }

    public Instant getEditedAt() {
        return editedAt;
    }

    /** Its sender rewrote it. */
    public void edit(String newContent, Instant at) {
        this.content = newContent;
        this.editedAt = at;
    }

    public Asset getAttachment() {
        return attachment;
    }

    public String getRemovedMedia() {
        return removedMedia;
    }

    /**
     * Its sender removed this file (the media gallery): it leaves the message, a mark of its
     * kind stays in the bubble. An extra file is unlinked by the caller (its own table).
     */
    public void removeFile(Asset asset, String kind) {
        if (attachment != null && attachment.getId().equals(asset.getId())) {
            attachment = null;
        }
        String marks = removedMedia == null ? kind : removedMedia + "," + kind;
        if (marks.length() <= 64) {
            removedMedia = marks;
        }
    }
}
