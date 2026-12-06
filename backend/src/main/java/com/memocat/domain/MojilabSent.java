package com.memocat.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;

/** (⚗) A Mojilab sticker as it was sent (a frozen copy of its recipe, see mojilab/MojilabSentService). */
@Entity
@Table(name = "mojilab_sent")
public class MojilabSent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sender_id")
    private User sender;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false)
    private String recipe;

    @Column(name = "recipe_v", nullable = false)
    private short recipeV;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    /** When its sender first put its code in a message or a reaction (null: never; purged after a while). */
    @Column(name = "used_at")
    private Instant usedAt;

    protected MojilabSent() {
    }

    public MojilabSent(User sender, String recipe, int recipeV, Instant createdAt) {
        this.sender = sender;
        this.recipe = recipe;
        this.recipeV = (short) recipeV;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public User getSender() {
        return sender;
    }

    public String getRecipe() {
        return recipe;
    }

    public Instant getUsedAt() {
        return usedAt;
    }

    public void markUsed(Instant at) {
        if (usedAt == null) {
            usedAt = at;
        }
    }
}
