package com.memocat.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

/** An address one of our connected devices was seen at (see auth/IpBans#seenOurs). */
@Entity
@Table(name = "our_address")
public class OurAddress {

    @Id
    @Column(length = 45)
    private String ip;

    @Column(name = "last_seen", nullable = false)
    private Instant lastSeen;

    protected OurAddress() {
    }

    public OurAddress(String ip, Instant lastSeen) {
        this.ip = ip;
        this.lastSeen = lastSeen;
    }

    public String getIp() {
        return ip;
    }

    public Instant getLastSeen() {
        return lastSeen;
    }
}
