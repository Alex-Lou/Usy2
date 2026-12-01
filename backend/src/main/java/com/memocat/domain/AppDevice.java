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

/** A phone with one of the apps (MemoChat or MemoCat), reached through Firebase Cloud Messaging (its token). */
@Entity
@Table(name = "app_device")
public class AppDevice {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "fcm_token", nullable = false, unique = true)
    private String fcmToken;

    /** Which app: {@link #MEMOCHAT} or {@link #MEMOCAT}. */
    @Column(nullable = false, length = 16)
    private String app;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public static final String MEMOCHAT = "memochat";
    public static final String MEMOCAT = "memocat";

    protected AppDevice() {
        // for JPA
    }

    public AppDevice(User user, String fcmToken) {
        this(user, fcmToken, MEMOCHAT);
    }

    public AppDevice(User user, String fcmToken, String app) {
        this.user = user;
        this.fcmToken = fcmToken;
        this.app = app;
    }

    @PrePersist
    void onCreate() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }

    /** Another account logged in on the same app. */
    public void rebind(User user) {
        this.user = user;
    }

    public Long getId() {
        return id;
    }

    public String getApp() {
        return app;
    }

    public User getUser() {
        return user;
    }

    public String getFcmToken() {
        return fcmToken;
    }
}
