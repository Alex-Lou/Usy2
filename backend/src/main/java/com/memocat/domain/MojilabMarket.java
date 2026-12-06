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

/** (⇄) One deposit at Mojilab's common market (see mojilab/MojilabMarketService): a frozen copy of a creation. */
@Entity
@Table(name = "mojilab_market")
public class MojilabMarket {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id")
    private User owner;

    /** The deposited creation's name (its owner's phone): deposited again, the same one. */
    @Column(name = "client_id", nullable = false)
    private UUID clientId;

    @Column(nullable = false, length = 8)
    private String kind;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false)
    private String recipe;

    @Column(name = "recipe_v", nullable = false)
    private short recipeV;

    @Column(name = "deposited_at", nullable = false)
    private Instant depositedAt;

    /** Withdrawn by its owner (no longer shown; what was taken stays taken). */
    @Column(name = "withdrawn_at")
    private Instant withdrawnAt;

    protected MojilabMarket() {
    }

    public MojilabMarket(User owner, UUID clientId, String kind, String recipe, int recipeV, Instant now) {
        this.owner = owner;
        this.clientId = clientId;
        deposit(kind, recipe, recipeV, now);
    }

    /** Deposited (again): this recipe, back on top of the market. */
    public void deposit(String kind, String recipe, int recipeV, Instant now) {
        this.kind = kind;
        this.recipe = recipe;
        this.recipeV = (short) recipeV;
        this.depositedAt = now;
        this.withdrawnAt = null;
    }

    public void withdraw(Instant now) {
        this.withdrawnAt = now;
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

    public Instant getDepositedAt() {
        return depositedAt;
    }

    public Instant getWithdrawnAt() {
        return withdrawnAt;
    }
}
