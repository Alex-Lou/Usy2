package com.memocat.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

/** One line of the security journal (see auth/LoginThrottle): a way in tried, from where. */
@Entity
@Table(name = "login_event")
public class LoginEvent {

    public enum Kind {
        LOGIN_OK, LOGIN_FAILED, UNKNOWN_USER, LOCKED,
        PASSWORD_CHANGED, PASSWORD_CHANGE_FAILED, LOGOUT_ALL, IP_BANNED, TRAP,
        /** Trusted devices (auth/Devices): the right password from an unknown device, then the yes or no. */
        DEVICE_PENDING, DEVICE_APPROVED, DEVICE_REFUSED, DEVICE_REMOVED,
        /** A device already logged in when trusted devices came: trusted from then on. */
        DEVICE_ADOPTED,
        /** A fake credential (auth/Honeytokens, shown in a fake .env) used: a robot, banned a year. */
        HONEYTOKEN,
        /**
         * One of our accounts' logins stopped at the door, before its password (auth/Thorns: a banned
         * address, the world's lists, too many calls): the detail says why.
         */
        LOGIN_HELD,
        /** Anya stopped for a reason (auth/Devices#ask): Ilya is asked whether to let her in. */
        HELP_ASKED
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Instant at;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private Kind kind;

    @Column(name = "username_key", length = 64)
    private String usernameKey;

    @Column(name = "user_id")
    private Long userId;

    @Column(length = 45)
    private String ip;

    @Column(name = "user_agent", length = 255)
    private String userAgent;

    /** What more there is to say: the trap's path, why an address was banned. */
    @Column(length = 120)
    private String detail;

    protected LoginEvent() {
        // for JPA
    }

    public LoginEvent(Instant at, Kind kind, String usernameKey, Long userId, String ip, String userAgent) {
        this(at, kind, usernameKey, userId, ip, userAgent, null);
    }

    public LoginEvent(Instant at, Kind kind, String usernameKey, Long userId, String ip, String userAgent,
                      String detail) {
        this.at = at;
        this.kind = kind;
        this.usernameKey = usernameKey;
        this.userId = userId;
        this.ip = ip;
        this.userAgent = userAgent;
        this.detail = detail == null || detail.length() <= 120 ? detail : detail.substring(0, 120);
    }

    public Long getId() {
        return id;
    }

    public Instant getAt() {
        return at;
    }

    public Kind getKind() {
        return kind;
    }

    public String getUsernameKey() {
        return usernameKey;
    }

    public Long getUserId() {
        return userId;
    }

    public String getIp() {
        return ip;
    }

    public String getUserAgent() {
        return userAgent;
    }

    public String getDetail() {
        return detail;
    }
}
