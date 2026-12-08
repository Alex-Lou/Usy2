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

    /** This version of the app shows incoming calls itself (data messages, see PushNotifier). */
    @Column(name = "native_calls", nullable = false)
    private boolean nativeCalls;

    /** This version of MemoChat shows messages itself, for WuOS's bands (data messages, see PushNotifier). */
    @Column(name = "native_messages", nullable = false)
    private boolean nativeMessages;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    /** The trusted device that registered it (removing that device removes this, see V69); null before. */
    @Column(name = "trusted_device_id")
    private Long trustedDeviceId;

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

    /** Told again at each start: which app holds this token (an early wrong label is set right). */
    public void setApp(String app) {
        this.app = app;
    }

    /** Told again at each start: an update can bring it. */
    public void setNativeCalls(boolean nativeCalls) {
        this.nativeCalls = nativeCalls;
    }

    public boolean hasNativeCalls() {
        return nativeCalls;
    }

    /** Told again at each start: an update can bring it. */
    public void setNativeMessages(boolean nativeMessages) {
        this.nativeMessages = nativeMessages;
    }

    public boolean hasNativeMessages() {
        return nativeMessages;
    }

    public void setTrustedDeviceId(Long trustedDeviceId) {
        this.trustedDeviceId = trustedDeviceId;
    }

    public Long getTrustedDeviceId() {
        return trustedDeviceId;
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
