package com.memocat.auth;

import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ThornsTest {

    private final IpBans bans = mock(IpBans.class);
    private final Thorns thorns = new Thorns(bans, Duration.ofMillis(50));
    private final FilterChain chain = mock(FilterChain.class);

    private static MockHttpServletRequest request(String path, String ip) {
        MockHttpServletRequest r = new MockHttpServletRequest("GET", path);
        r.setRemoteAddr(ip);
        r.setAsyncSupported(true);
        r.addHeader("User-Agent", "zgrab/0.x");
        return r;
    }

    @Test
    void doorsOnlyRobotsTry() {
        for (String trap : new String[] {"/wp-login.php", "/wp-admin/", "/.env", "/.git/config", "/admin", "/ADMIN/x",
                "/phpmyadmin/index.php", "/index.php", "/x/y.asp", "/backup.sql", "/actuator/health", "/cgi-bin/luci"}) {
            assertThat(Thorns.isTrap(trap)).as(trap).isTrue();
        }
    }

    @Test
    void neverOneOfOurs() {
        for (String ours : new String[] {"/", "/messages", "/api/auth/login", "/api/security/bans/198.51.100.7",
                "/assets/index-abc123.js", "/profile/moi", "/sw.js", "/manifest.webmanifest", "/icons/icon-192.png",
                "/.well-known/assetlinks.json", "/ws", "/jeux/sudoku", "/administration", "", null}) {
            assertThat(Thorns.isTrap(ours)).as(String.valueOf(ours)).isFalse();
        }
    }

    @Test
    void aTrapIsWrittenDownThenAnsweredSlowly() throws Exception {
        MockHttpServletRequest request = request("/wp-login.php", "198.51.100.66");
        MockHttpServletResponse response = new MockHttpServletResponse();

        thorns.doFilter(request, response, chain);

        verify(bans).trap(any(ClientInfo.class), eq("/wp-login.php"));
        verify(chain, never()).doFilter(any(), any());
        assertThat(request.isAsyncStarted()).as("still waiting").isTrue();
        Thread.sleep(300);
        assertThat(response.getStatus()).isEqualTo(404);
    }

    @Test
    void aBannedAddressGetsNothingSlowly() throws Exception {
        when(bans.isBanned("198.51.100.66")).thenReturn(true);
        MockHttpServletRequest request = request("/api/auth/login", "198.51.100.66");
        MockHttpServletResponse response = new MockHttpServletResponse();

        thorns.doFilter(request, response, chain);

        verify(bans).refusedOnce("198.51.100.66");
        verify(chain, never()).doFilter(any(), any());
        Thread.sleep(300);
        assertThat(response.getStatus()).isEqualTo(403);
    }

    @Test
    void everyoneElsePassesThrough() throws Exception {
        MockHttpServletRequest request = request("/api/auth/login", "203.0.113.4");
        MockHttpServletResponse response = new MockHttpServletResponse();

        thorns.doFilter(request, response, chain);

        verify(chain).doFilter(request, response);
        verify(bans, never()).trap(any(), any());
    }

    @Test
    void tooManyWaitingAlreadyAnswersAtOnce() throws Exception {
        Thorns slow = new Thorns(bans, Duration.ofSeconds(5));
        when(bans.isBanned("198.51.100.66")).thenReturn(true);
        for (int i = 0; i < Thorns.MAX_STUCK; i++) {
            slow.doFilter(request("/x", "198.51.100.66"), new MockHttpServletResponse(), chain);
        }
        MockHttpServletRequest last = request("/x", "198.51.100.66");
        MockHttpServletResponse response = new MockHttpServletResponse();

        slow.doFilter(last, response, chain);

        assertThat(last.isAsyncStarted()).isFalse();
        assertThat(response.getStatus()).isEqualTo(403);
    }
}
