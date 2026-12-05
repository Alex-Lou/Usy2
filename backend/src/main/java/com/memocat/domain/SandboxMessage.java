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

import java.time.Instant;

/** ✎ A message of the guardian's sandbox (see chat/SandboxService): his, or its echo « as received ». */
@Entity
@Table(name = "sandbox_message")
public class SandboxMessage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "owner_id", nullable = false)
    private Long ownerId;

    @Column(nullable = false)
    private boolean echo;

    @Column(nullable = false, length = 2000)
    private String content;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "asset_id")
    private Asset asset;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected SandboxMessage() {
    }

    public SandboxMessage(Long ownerId, boolean echo, String content, Asset asset, Instant createdAt) {
        this.ownerId = ownerId;
        this.echo = echo;
        this.content = content;
        this.asset = asset;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public Long getOwnerId() {
        return ownerId;
    }

    public boolean isEcho() {
        return echo;
    }

    public String getContent() {
        return content;
    }

    public Asset getAsset() {
        return asset;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
