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

@Entity
@Table(name = "comment")
public class Comment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "post_id", nullable = false)
    private Post post;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "author_id", nullable = false)
    private User author;

    @Column(nullable = false)
    private String text;

    /** The comment this one answers (always a top-level one), or null. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "parent_id")
    private Comment parent;

    /** A photo or GIF with (or instead of) the text. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "image_asset_id")
    private Asset imageAsset;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    /** When its author last changed it; null: never. */
    @Column(name = "edited_at")
    private Instant editedAt;

    protected Comment() {
        // for JPA
    }

    public Comment(Post post, User author, String text) {
        this(post, author, text, null);
    }

    public Comment(Post post, User author, String text, Comment parent) {
        this.post = post;
        this.author = author;
        this.text = text;
        this.parent = parent;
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

    public Post getPost() {
        return post;
    }

    public User getAuthor() {
        return author;
    }

    public String getText() {
        return text;
    }

    public Asset getImageAsset() {
        return imageAsset;
    }

    public void setImageAsset(Asset imageAsset) {
        this.imageAsset = imageAsset;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Comment getParent() {
        return parent;
    }

    public Instant getEditedAt() {
        return editedAt;
    }

    /** Its author's new words (already checked), marked as changed at {@code at}. */
    public void edit(String text, Instant at) {
        this.text = text;
        this.editedAt = at;
    }
}
