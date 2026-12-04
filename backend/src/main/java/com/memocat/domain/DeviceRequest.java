package com.memocat.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * A new device that gave the right password and waits for a yes from a trusted one (see
 * auth/Devices): the number it shows ({@link #getCode()}) must be touched among {@link #getChoices()}.
 */
@Entity
@Table(name = "device_request")
public class DeviceRequest {

    public enum Status {
        PENDING, APPROVED, CLAIMED, REFUSED
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "secret_hash", nullable = false, unique = true, length = 64)
    private String secretHash;

    @Column(nullable = false, length = 120)
    private String label;

    @Column(length = 45)
    private String ip;

    @Column(name = "user_agent", length = 255)
    private String userAgent;

    @Column(nullable = false)
    private int code;

    /** The three numbers offered on the trusted device, e.g. "12,47,83" (the right one among them). */
    @Column(nullable = false, length = 16)
    private String choices;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Status status;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "decided_at")
    private Instant decidedAt;

    @Column(name = "decided_by")
    private Long decidedBy;

    /** Why it asks, when not for a new device (« adresse bannie », « mot de passe refusé 2 fois »…). */
    @Column(length = 80)
    private String reason;

    protected DeviceRequest() {
    }

    public DeviceRequest(User user, String secretHash, String label, String ip, String userAgent, int code,
                         String choices, Instant now, Instant expiresAt) {
        this.user = user;
        this.secretHash = secretHash;
        this.label = label;
        this.ip = ip;
        this.userAgent = userAgent;
        this.code = code;
        this.choices = choices;
        this.status = Status.PENDING;
        this.createdAt = now;
        this.expiresAt = expiresAt;
    }

    public DeviceRequest(User user, String secretHash, String label, String ip, String userAgent, int code,
                         String choices, Instant now, Instant expiresAt, String reason) {
        this(user, secretHash, label, ip, userAgent, code, choices, now, expiresAt);
        this.reason = reason;
    }

    public String getReason() {
        return reason;
    }

    /** The guardian must touch the right number (a new device), or only say yes (one of hers, stopped). */
    public boolean needsCode() {
        return choices != null && !choices.isBlank();
    }

    public Long getId() {
        return id;
    }

    public User getUser() {
        return user;
    }

    public String getSecretHash() {
        return secretHash;
    }

    public String getLabel() {
        return label;
    }

    public String getIp() {
        return ip;
    }

    public String getUserAgent() {
        return userAgent;
    }

    public int getCode() {
        return code;
    }

    public String getChoices() {
        return choices;
    }

    public Status getStatus() {
        return status;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }

    public Instant getDecidedAt() {
        return decidedAt;
    }

    public Long getDecidedBy() {
        return decidedBy;
    }

    /** Still waiting for a yes at {@code now}. */
    public boolean waiting(Instant now) {
        return status == Status.PENDING && now.isBefore(expiresAt);
    }
}
