package com.memocat.auth;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class BadAddressesTest {

    private static final String LIST = """
            # FireHOL level 1 (an extract, with what such lists also carry)
            0.0.0.0/8
            10.0.0.0/8
            127.0.0.0/8
            172.16.0.0/12
            192.168.0.0/16
            100.64.0.0/10
            198.51.100.0/24
            198.51.100.128/25
            203.0.113.7
            192.0.2.16/28  # a comment after
            45.0.0.0/7
            not an address
            256.1.1.1
            ; also not
            """;

    @Test
    void readsTheListsLeavingOutPrivateReservedAndTooWideRanges() {
        BadAddresses.Ranges ranges = BadAddresses.parse(LIST);
        assertThat(ranges.size()).as("198.51.100.0/24 (with its half merged), 203.0.113.7, 192.0.2.16/28").isEqualTo(3);

        BadAddresses bad = new BadAddresses(false);
        bad.use(ranges);
        assertThat(bad.contains("198.51.100.1")).isTrue();
        assertThat(bad.contains("198.51.100.255")).isTrue();
        assertThat(bad.contains("198.51.101.0")).isFalse();
        assertThat(bad.contains("203.0.113.7")).isTrue();
        assertThat(bad.contains("203.0.113.8")).isFalse();
        assertThat(bad.contains("192.0.2.16")).isTrue();
        assertThat(bad.contains("192.0.2.31")).isTrue();
        assertThat(bad.contains("192.0.2.32")).isFalse();
        assertThat(bad.contains("45.1.2.3")).as("a /7: too wide, left out").isFalse();
        for (String ours : new String[] {"10.0.0.4", "172.18.0.3", "192.168.1.10", "127.0.0.1", "100.64.0.1", "0.0.0.0"}) {
            assertThat(bad.contains(ours)).as(ours).isFalse();
        }
        assertThat(bad.contains("2001:db8::1")).as("IPv6: not on these lists").isFalse();
        assertThat(bad.contains(null)).isFalse();
    }

    @Test
    void nothingLoadedNothingRefused() {
        BadAddresses bad = new BadAddresses(false);
        bad.refresh(); // off: no download at all
        assertThat(bad.size()).isZero();
        assertThat(bad.contains("198.51.100.1")).isFalse();
    }

    @Test
    void addresses() {
        assertThat(BadAddresses.ipv4("1.2.3.4")).isEqualTo(0x01020304L);
        assertThat(BadAddresses.ipv4("255.255.255.255")).isEqualTo(0xFFFFFFFFL);
        assertThat(BadAddresses.ipv4("1.2.3")).isEqualTo(-1);
        assertThat(BadAddresses.ipv4("1.2.3.x")).isEqualTo(-1);
        assertThat(BadAddresses.text(0x01020304L)).isEqualTo("1.2.3.4");
    }
}
