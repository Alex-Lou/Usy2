package com.memocat.auth;

import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ThornsTest {

    private final IpBans bans = mock(IpBans.class);
    private final BadAddresses bad = mock(BadAddresses.class);
    private final com.memocat.security.TokenGate tokens = mock(com.memocat.security.TokenGate.class);
    private final Thorns thorns = new Thorns(bans, bad, tokens, Duration.ofMillis(50));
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
    void anAddressOnTheWorldsBlocklistsIsBannedAtItsFirstTry() throws Exception {
        when(bad.contains("198.51.100.99")).thenReturn(true);
        when(bans.ban(any(ClientInfo.class), eq("liste noire mondiale"), eq(Duration.ofDays(1)), eq(1)))
                .thenReturn(new com.memocat.domain.IpBan("198.51.100.99", java.time.Instant.now(),
                        java.time.Instant.now().plus(Duration.ofDays(1)), 1, "liste noire mondiale"));
        MockHttpServletRequest request = request("/", "198.51.100.99");
        MockHttpServletResponse response = new MockHttpServletResponse();

        thorns.doFilter(request, response, chain);

        verify(chain, never()).doFilter(any(), any());
        Thread.sleep(300);
        assertThat(response.getStatus()).isEqualTo(403);
    }

    @Test
    void butNeverOneOfOursEvenIfListed() throws Exception {
        when(bad.contains("198.51.100.98")).thenReturn(true); // ban() says no: ours, or private
        MockHttpServletRequest request = request("/", "198.51.100.98");
        MockHttpServletResponse response = new MockHttpServletResponse();

        thorns.doFilter(request, response, chain);

        verify(chain).doFilter(request, response);
    }

    @Test
    void ourAppsWithAValidTokenAreNeverTurnedAwayByAList() throws Exception {
        when(bad.contains("198.51.100.97")).thenReturn(true);
        when(tokens.authenticate("good")).thenReturn(java.util.Optional.of("sam"));
        MockHttpServletRequest request = request("/api/messages", "198.51.100.97");
        request.addHeader("Authorization", "Bearer good");
        MockHttpServletResponse response = new MockHttpServletResponse();

        thorns.doFilter(request, response, chain);

        verify(chain).doFilter(request, response);
        verify(bans, never()).ban(any(), anyString(), any(), org.mockito.ArgumentMatchers.anyInt());
    }

    @Test
    void sixtyTokenLessApiCallsAMinuteThenRefused() throws Exception {
        for (int i = 0; i < Thorns.ANONYMOUS_PER_MINUTE; i++) {
            MockHttpServletResponse ok = new MockHttpServletResponse();
            thorns.doFilter(request("/api/auth/login", "203.0.113.50"), ok, chain);
            assertThat(ok.getStatus()).isEqualTo(200);
        }
        MockHttpServletResponse refused = new MockHttpServletResponse();
        thorns.doFilter(request("/api/auth/login", "203.0.113.50"), refused, chain);
        assertThat(refused.getStatus()).isEqualTo(429);

        MockHttpServletRequest withToken = request("/api/messages", "203.0.113.50");
        withToken.addHeader("Authorization", "Bearer x");
        MockHttpServletResponse app = new MockHttpServletResponse();
        thorns.doFilter(withToken, app, chain);
        assertThat(app.getStatus()).as("our apps, logged in, never slowed").isEqualTo(200);

        MockHttpServletResponse page = new MockHttpServletResponse();
        thorns.doFilter(request("/messages", "203.0.113.50"), page, chain);
        assertThat(page.getStatus()).as("the pages themselves").isEqualTo(200);

        for (int i = 0; i < 100; i++) {
            MockHttpServletResponse local = new MockHttpServletResponse();
            thorns.doFilter(request("/api/auth/login", "172.18.0.3"), local, chain);
            assertThat(local.getStatus()).as("never a private address").isEqualTo(200);
        }
    }

    @Test
    void tooManyWaitingAlreadyAnswersAtOnce() throws Exception {
        Thorns slow = new Thorns(bans, bad, tokens, Duration.ofSeconds(5));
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
