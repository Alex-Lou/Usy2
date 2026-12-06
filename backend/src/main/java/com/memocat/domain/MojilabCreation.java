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
import java.util.UUID;

/** (⚗) One Mojilab creation of one account (see mojilab/MojilabService): its recipe, as checked. */
@Entity
@Table(name = "mojilab_creation")
public class MojilabCreation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id")
    private User owner;

    /** Named by the phone that made it: sending it again changes this one. */
    @Column(name = "client_id", nullable = false)
    private UUID clientId;

    @Column(nullable = false, length = 8)
    private String kind;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false)
    private String recipe;

    @Column(name = "recipe_v", nullable = false)
    private short recipeV;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    /** Removed (a mark kept so the account's other phones learn it). */
    @Column(name = "deleted_at")
    private Instant deletedAt;

    protected MojilabCreation() {
    }

    public MojilabCreation(User owner, UUID clientId, String kind, String recipe, int recipeV, Instant now) {
        this.owner = owner;
        this.clientId = clientId;
        this.kind = kind;
        this.recipe = recipe;
        this.recipeV = (short) recipeV;
        this.createdAt = now;
        this.updatedAt = now;
    }

    /** A new recipe (also brings back one that was removed). */
    public void change(String kind, String recipe, int recipeV, Instant now) {
        this.kind = kind;
        this.recipe = recipe;
        this.recipeV = (short) recipeV;
        this.updatedAt = now;
        this.deletedAt = null;
    }

    /** Removed: only its mark is left (what it showed is not kept). */
    public void remove(Instant now) {
        this.recipe = "{}";
        this.deletedAt = now;
        this.updatedAt = now;
    }

    public Long getId() {
        return id;
    }

    public User getOwner() {
        return owner;
    }

    public UUID getClientId() {
        return clientId;
    }

    public String getKind() {
        return kind;
    }

    public String getRecipe() {
        return recipe;
    }

    public int getRecipeV() {
        return recipeV;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public Instant getDeletedAt() {
        return deletedAt;
    }
}
