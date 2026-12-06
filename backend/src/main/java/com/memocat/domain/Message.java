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

    /** Null for a usual message; {@link #THINKING} for « … pense à toi 💭 », {@link #CALL} for a call (no text). */
    @Column(length = 16)
    private String kind;

    public static final String THINKING = "thinking";
    /** A voice or video call (MemoChat), see CallService. */
    public static final String CALL = "call";

    /** A call: ringing, then ongoing once picked up; at last ended, missed (no answer) or declined. */
    public static final String RINGING = "ringing";
    public static final String ONGOING = "ongoing";
    public static final String ENDED = "ended";
    public static final String MISSED = "missed";
    public static final String DECLINED = "declined";

    @Column(name = "call_video")
    private Boolean callVideo;

    @Column(name = "call_state", length = 12)
    private String callState;

    @Column(name = "call_ended_at")
    private Instant callEndedAt;

    /** « Moi aussi » from the other one on a « je pense à toi » cloud; when a call was picked up (null until then). */
    @Column(name = "answered_at")
    private Instant answeredAt;

    /** 💭 What was answered to this cloud (chat/ThoughtReplies): its key, and its words when they are one's own. */
    @Column(name = "thought_reply", length = 16)
    private String thoughtReply;

    @Column(name = "thought_text", length = 40)
    private String thoughtText;

    /** Kinds of the files its sender removed ("photo", "video", "audio", "file"), comma-separated. */
    @Column(name = "removed_media", length = 64)
    private String removedMedia;

    /** 🗑️ Its sender deleted it then (« Message supprimé » for both); null otherwise. */
    @Column(name = "deleted_at")
    private Instant deletedAt;

    /** Deleted for good: its words and files are gone (no taking it back any more). */
    @Column(nullable = false)
    private boolean wiped;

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

    /** A call from {@code caller}, ringing (its sender is the caller). */
    public static Message call(User caller, boolean video) {
        Message m = new Message(caller, "", null);
        m.kind = CALL;
        m.callVideo = video;
        m.callState = RINGING;
        return m;
    }

    public String getKind() {
        return kind;
    }

    public Boolean getCallVideo() {
        return callVideo;
    }

    public String getCallState() {
        return callState;
    }

    public Instant getCallEndedAt() {
        return callEndedAt;
    }

    /** Ringing or going on. */
    public boolean isActiveCall() {
        return RINGING.equals(callState) || ONGOING.equals(callState);
    }

    /** The call was picked up. */
    public void pickUp(Instant at) {
        this.callState = ONGOING;
        this.answeredAt = at;
    }

    /** The call is over: {@code state} is ENDED, MISSED or DECLINED. */
    public void closeCall(String state, Instant at) {
        this.callState = state;
        this.callEndedAt = at;
    }

    public Instant getAnsweredAt() {
        return answeredAt;
    }

    /** The other one answered « moi aussi » to this cloud (once). */
    public void answer(Instant when) {
        this.answeredAt = when;
    }

    /** The other one answered this cloud (once): {@code reply} one of the offered ones, {@code text} one's own words. */
    public void answer(Instant when, String reply, String text) {
        this.answeredAt = when;
        this.thoughtReply = reply;
        this.thoughtText = text;
    }

    public String getThoughtReply() {
        return thoughtReply;
    }

    public String getThoughtText() {
        return thoughtText;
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

    public Instant getDeletedAt() {
        return deletedAt;
    }

    public boolean isWiped() {
        return wiped;
    }

    /** 🗑️ Its sender deletes it: « Message supprimé » for both, still whole for a few seconds (undo). */
    public void delete(Instant at) {
        this.deletedAt = at;
    }

    /** Taken back in time: as it was. */
    public void restore() {
        this.deletedAt = null;
    }

    /** For good: its words and its first file go (the extras, in their own table, are the caller's). */
    public void wipe() {
        this.content = "";
        this.attachment = null;
        this.wiped = true;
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
