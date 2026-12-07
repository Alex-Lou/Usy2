package com.memocat.auth;

import com.memocat.repository.TrustedDeviceRepository;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;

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
    private final Honeytokens honey = new Honeytokens("a-test-secret-that-is-long-enough-1234");
    private final ThornStats stats = new ThornStats();
    private final TrustedDeviceRepository trusted = mock(TrustedDeviceRepository.class);
    private final Thorns thorns = new Thorns(bans, bad, tokens, honey, stats, trusted,
            Duration.ofMillis(10), Duration.ofMillis(50));
    private final FilterChain chain = mock(FilterChain.class);

    private static MockHttpServletRequest request(String path, String ip) {
        MockHttpServletRequest r = new MockHttpServletRequest("GET", path);
        r.setRemoteAddr(ip);
        r.setAsyncSupported(true);
        r.addHeader("User-Agent", "zgrab/0.x");
        return r;
    }

    private static MockHttpServletRequest login(String ip, String body) {
        MockHttpServletRequest r = new MockHttpServletRequest("POST", Thorns.LOGIN);
        r.setRemoteAddr(ip);
        r.setAsyncSupported(true);
        r.setContentType("application/json");
        r.setContent(body.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        return r;
    }

    /** The value of {@code name=} in the fake .env. */
    private String fromEnv(String name) {
        return honey.fileFor("/.env").lines().filter(l -> l.startsWith(name + "=")).findFirst().orElseThrow()
                .substring(name.length() + 1);
    }

    @Test
    void doorsOnlyRobotsTry() {
        for (String trap : new String[] {"/wp-login.php", "/wp-admin/", "/.env", "/.env.local", "/.env.production",
                "/.aws/credentials", "/.git/config", "/admin", "/ADMIN/x", "/phpmyadmin/index.php", "/index.php",
                "/x/y.asp", "/backup.sql", "/actuator/health", "/cgi-bin/luci", "/config.php"}) {
            assertThat(Thorns.isTrap(trap)).as(trap).isTrue();
        }
    }

    @Test
    void neverOneOfOurs() {
        for (String ours : new String[] {"/", "/messages", "/api/auth/login", "/api/security/bans/198.51.100.7",
                "/assets/index-abc123.js", "/profile/moi", "/sw.js", "/manifest.webmanifest", "/icons/icon-192.png",
                "/.well-known/assetlinks.json", "/ws", "/jeux/sudoku", "/administration", "/environment", "", null}) {
            assertThat(Thorns.isTrap(ours)).as(String.valueOf(ours)).isFalse();
        }
    }

    @Test
    void aTrapIsWrittenDownThenLeadsIntoTheMazeSlowly() throws Exception {
        MockHttpServletRequest request = request("/wp-login.php", "198.51.100.66");
        MockHttpServletResponse response = new MockHttpServletResponse();

        thorns.doFilter(request, response, chain);

        verify(bans).trap(any(ClientInfo.class), eq("/wp-login.php"));
        verify(chain, never()).doFilter(any(), any());
        assertThat(request.isAsyncStarted()).as("still waiting").isTrue();
        assertThat(response.getStatus()).as("a page that seems real").isEqualTo(200);
        Thread.sleep(300);
        assertThat(response.getContentAsString()).contains("Index of /wp-login.php").contains("<a href=\"/");
        assertThat(stats.since(Instant.now().minusSeconds(60)).pages()).isEqualTo(1);
    }

    @Test
    void aFakeEnvFileHoldsFakeCredentials() throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();

        thorns.doFilter(request("/.env", "198.51.100.66"), response, chain);

        Thread.sleep(300);
        assertThat(response.getContentAsString()).contains("DB_PASSWORD=").contains("AWS_SECRET_ACCESS_KEY=");
        assertThat(honey.isBait(fromEnv("DB_PASSWORD"))).isTrue();
        assertThat(honey.isBait(fromEnv("AWS_ACCESS_KEY_ID"))).isTrue();
    }

    @Test
    void aBannedAddressWanderingInTheMazeIsCountedNotBannedAgain() throws Exception {
        when(bans.isBanned("198.51.100.66")).thenReturn(true);

        thorns.doFilter(request("/wp-admin/setup.php", "198.51.100.66"), new MockHttpServletResponse(), chain);

        verify(bans).refusedOnce("198.51.100.66");
        verify(bans, never()).trap(any(), any());
    }

    @Test
    void aFakeCredentialInTheAuthorizationHeaderIsAYearsBan() throws Exception {
        MockHttpServletRequest request = request("/api/messages", "198.51.100.70");
        request.addHeader("Authorization", "Bearer " + fromEnv("AWS_SECRET_ACCESS_KEY"));
        MockHttpServletResponse response = new MockHttpServletResponse();

        thorns.doFilter(request, response, chain);

        verify(bans).honeytoken(any(ClientInfo.class), eq("en-tête Authorization"));
        verify(chain, never()).doFilter(any(), any());
        assertThat(response.getStatus()).isEqualTo(403);
    }

    @Test
    void aBannedAddressGetsNothingSlowly() throws Exception {
        when(bans.isBanned("198.51.100.66")).thenReturn(true);
        MockHttpServletRequest request = request("/api/auth/login", "198.51.100.66");
        MockHttpServletResponse response = new MockHttpServletResponse();

        thorns.doFilter(request, response, chain);

        verify(bans).refusedOnce("198.51.100.66");
        verify(chain, never()).doFilter(any(), any());
        assertThat(request.isAsyncStarted()).as("drop by drop").isTrue();
        assertThat(response.getStatus()).isEqualTo(403);
        Thread.sleep(300);
        assertThat(response.getContentAsString()).contains("403 Forbidden");
    }

    @Test
    void ourTrustedDeviceAlwaysPassesEvenFromABannedAddress() throws Exception {
        when(bans.isBanned("198.51.100.66")).thenReturn(true);
        String secret = "a-trusted-device-secret-0123456789abcdef";
        when(trusted.existsBySecretHash(Devices.hash(secret))).thenReturn(true);
        MockHttpServletRequest request = request("/api/auth/login", "198.51.100.66");
        request.addHeader(Thorns.DEVICE_HEADER, secret);
        MockHttpServletResponse response = new MockHttpServletResponse();

        thorns.doFilter(request, response, chain);

        verify(chain).doFilter(request, response);
        verify(bans, never()).refusedOnce(anyString());
    }

    @Test
    void anUnknownDeviceKeyFromABannedAddressIsRefused() throws Exception {
        when(bans.isBanned("198.51.100.66")).thenReturn(true);
        MockHttpServletRequest request = request("/api/auth/login", "198.51.100.66");
        request.addHeader(Thorns.DEVICE_HEADER, "not-one-of-ours-0123456789abcdef-xyz");
        MockHttpServletResponse response = new MockHttpServletResponse();

        thorns.doFilter(request, response, chain);

        verify(chain, never()).doFilter(any(), any());
        verify(bans).refusedOnce("198.51.100.66");
    }

    @Test
    void aLoginHeldAtABannedAddressIsToldWithTheNameTyped() throws Exception {
        when(bans.isBanned("198.51.100.66")).thenReturn(true);

        thorns.doFilter(login("198.51.100.66", "{\"username\":\"Anya\",\"password\":\"x\",\"app\":\"MemoCat\"}"),
                new MockHttpServletResponse(), chain);

        verify(bans).held(any(ClientInfo.class), eq("Anya"), eq("adresse bannie"));
        verify(bans).refusedOnce("198.51.100.66");
        verify(chain, never()).doFilter(any(), any());
    }

    @Test
    void oneOfOursStoppedAtTheDoorGoesOnToItsPasswordWithItsBodyKept() throws Exception {
        when(bans.isBanned("198.51.100.67")).thenReturn(true);
        when(bans.held(any(ClientInfo.class), eq("anya"), eq("adresse bannie"))).thenReturn(true);
        String body = "{\"username\":\"anya\",\"password\":\"x\"}";
        MockHttpServletRequest request = login("198.51.100.67", body);
        org.mockito.ArgumentCaptor<jakarta.servlet.ServletRequest> passed =
                org.mockito.ArgumentCaptor.forClass(jakarta.servlet.ServletRequest.class);

        thorns.doFilter(request, new MockHttpServletResponse(), chain);

        verify(chain).doFilter(passed.capture(), any());
        assertThat(passed.getValue().getAttribute(Thorns.HELD)).isEqualTo("adresse bannie");
        assertThat(new String(passed.getValue().getInputStream().readAllBytes(), java.nio.charset.StandardCharsets.UTF_8))
                .as("the body, kept for the login").isEqualTo(body);
        verify(bans, never()).refusedOnce(anyString());
    }

    @Test
    void aRobotTypingHerNameCannotMakeTheServerWorkForNothing() throws Exception {
        when(bans.isBanned("198.51.100.68")).thenReturn(true);
        when(bans.held(any(ClientInfo.class), eq("anya"), anyString())).thenReturn(true);
        for (int i = 0; i < Thorns.LET_THROUGH_PER_MINUTE + 5; i++) {
            thorns.doFilter(login("198.51.100.68", "{\"username\":\"anya\"}"), new MockHttpServletResponse(), chain);
        }
        verify(chain, org.mockito.Mockito.atMost(Thorns.LET_THROUGH_PER_MINUTE)).doFilter(any(), any());
        verify(bans, org.mockito.Mockito.atLeast(5)).refusedOnce("198.51.100.68");
    }

    @Test
    void onlyALoginsNameIsRead() {
        assertThat(Thorns.typedName(login("203.0.113.4", "{ \"username\" : \"lou1\" }"))).isEqualTo("lou1");
        assertThat(Thorns.typedName(login("203.0.113.4", "{\"password\":\"x\"}"))).isNull();
        assertThat(Thorns.typedName(login("203.0.113.4", "not json"))).isNull();
        assertThat(Thorns.typedName(request(Thorns.LOGIN, "203.0.113.4"))).as("a GET").isNull();
        MockHttpServletRequest other = new MockHttpServletRequest("POST", "/api/messages");
        other.setContent("{\"username\":\"lou1\"}".getBytes(java.nio.charset.StandardCharsets.UTF_8));
        assertThat(Thorns.typedName(other)).isNull();
    }

    @Test
    void ourAppsLoggedInAlwaysPassEvenFromABannedAddress() throws Exception {
        when(bans.isBanned("198.51.100.66")).thenReturn(true);
        when(tokens.authenticate("good")).thenReturn(Optional.of("sam"));
        MockHttpServletRequest request = request("/api/messages", "198.51.100.66");
        request.addHeader("Authorization", "Bearer good");
        MockHttpServletResponse response = new MockHttpServletResponse();

        thorns.doFilter(request, response, chain);

        verify(chain).doFilter(request, response);
    }

    @Test
    void everyoneElsePassesThrough() throws Exception {
        MockHttpServletRequest request = request("/api/auth/login", "203.0.113.4");
        MockHttpServletResponse response = new MockHttpServletResponse();

        thorns.doFilter(request, response, chain);

        verify(chain).doFilter(request, response);
        verify(bans, never()).trap(any(), any());
        verify(bans, never()).honeytoken(any(), any());
    }

    @Test
    void anAddressOnTheWorldsBlocklistsIsBannedAtItsFirstApiCall() throws Exception {
        when(bad.contains("198.51.100.99")).thenReturn(true);
        when(bans.ban(any(ClientInfo.class), eq("liste noire mondiale"), eq(Duration.ofDays(1)), eq(1)))
                .thenReturn(new com.memocat.domain.IpBan("198.51.100.99", Instant.now(),
                        Instant.now().plus(Duration.ofDays(7)), 1, "liste noire mondiale"));
        MockHttpServletRequest request = request("/api/messages", "198.51.100.99");
        MockHttpServletResponse response = new MockHttpServletResponse();

        thorns.doFilter(request, response, chain);

        verify(chain, never()).doFilter(any(), any());
        assertThat(response.getStatus()).isEqualTo(403);
    }

    @Test
    void theAppsPublicFilesNeverBanAListedAddress() throws Exception {
        when(bad.contains("198.51.100.94")).thenReturn(true);
        for (String file : new String[] {"/", "/messages", "/assets/index-abc.js", "/icons/icon-192.png"}) {
            MockHttpServletRequest request = request(file, "198.51.100.94");
            MockHttpServletResponse response = new MockHttpServletResponse();

            thorns.doFilter(request, response, chain);

            verify(chain).doFilter(request, response);
        }
        verify(bans, never()).ban(any(), anyString(), any(), org.mockito.ArgumentMatchers.anyInt());
    }

    @Test
    void ourAppConnectedMakesItsAddressOurs() throws Exception {
        when(bad.contains("198.51.100.93")).thenReturn(true);
        when(tokens.authenticate("good")).thenReturn(Optional.of("sam"));
        MockHttpServletRequest request = request("/api/messages", "198.51.100.93");
        request.addHeader("Authorization", "Bearer good");
        MockHttpServletResponse response = new MockHttpServletResponse();

        thorns.doFilter(request, response, chain);

        verify(chain).doFilter(request, response);
        verify(bans).seenOurs("198.51.100.93");
    }

    @Test
    void ourTokenRunOutButRenewableIsNotBannedByAList() throws Exception {
        when(bad.contains("198.51.100.92")).thenReturn(true);
        when(tokens.authenticate("old")).thenReturn(Optional.empty());
        when(tokens.renewable("old", AuthService.RENEW_WITHIN))
                .thenReturn(Optional.of(new com.memocat.security.JwtService.Verified("sam", Instant.now(), 1L)));
        MockHttpServletRequest request = request("/api/messages", "198.51.100.92");
        request.addHeader("Authorization", "Bearer old");
        MockHttpServletResponse response = new MockHttpServletResponse();

        thorns.doFilter(request, response, chain);

        verify(chain).doFilter(request, response);
        verify(bans, never()).ban(any(), anyString(), any(), org.mockito.ArgumentMatchers.anyInt());
        verify(bans, never()).seenOurs(anyString()); // not connected: its address is not made ours
    }

    @Test
    void aForgedTokenIsBannedByAListLikeAnyone() throws Exception {
        when(bad.contains("198.51.100.91")).thenReturn(true);
        when(tokens.authenticate("forged")).thenReturn(Optional.empty());
        when(tokens.renewable("forged", AuthService.RENEW_WITHIN)).thenReturn(Optional.empty());
        MockHttpServletRequest request = request("/api/messages", "198.51.100.91");
        request.addHeader("Authorization", "Bearer forged");

        thorns.doFilter(request, new MockHttpServletResponse(), chain);

        verify(bans).ban(any(ClientInfo.class), eq("liste noire mondiale"), eq(Duration.ofDays(1)), eq(1));
        verify(bans, never()).seenOurs(anyString());
    }

    @Test
    void butNeverOneOfOursEvenIfListed() throws Exception {
        when(bad.contains("198.51.100.98")).thenReturn(true); // ban() says no: ours, or private
        MockHttpServletRequest request = request("/api/messages", "198.51.100.98");
        MockHttpServletResponse response = new MockHttpServletResponse();

        thorns.doFilter(request, response, chain);

        verify(chain).doFilter(request, response);
    }

    @Test
    void ourTrustedDeviceIsNeverBannedByAListEvenLoggedOut() throws Exception {
        when(bad.contains("198.51.100.96")).thenReturn(true);
        String secret = "a-trusted-device-secret-0123456789abcdef";
        when(trusted.existsBySecretHash(Devices.hash(secret))).thenReturn(true);
        MockHttpServletRequest request = login("198.51.100.96", "{\"username\":\"anya\",\"password\":\"x\"}");
        request.addHeader(Thorns.DEVICE_HEADER, secret);
        MockHttpServletResponse response = new MockHttpServletResponse();

        thorns.doFilter(request, response, chain);

        verify(chain).doFilter(request, response);
        verify(bans, never()).ban(any(), anyString(), any(), org.mockito.ArgumentMatchers.anyInt());
    }

    @Test
    void aLoginTurnedAwayByAListIsToldToo() throws Exception {
        when(bad.contains("198.51.100.95")).thenReturn(true);
        when(bans.ban(any(ClientInfo.class), eq("liste noire mondiale"), eq(Duration.ofDays(1)), eq(1)))
                .thenReturn(new com.memocat.domain.IpBan("198.51.100.95", Instant.now(),
                        Instant.now().plus(Duration.ofDays(1)), 1, "liste noire mondiale"));

        thorns.doFilter(login("198.51.100.95", "{\"username\":\"anya\",\"password\":\"x\"}"),
                new MockHttpServletResponse(), chain);

        verify(bans).held(any(ClientInfo.class), eq("anya"), eq("liste noire mondiale"));
        verify(chain, never()).doFilter(any(), any());
    }

    @Test
    void ourAppsWithAValidTokenAreNeverTurnedAwayByAList() throws Exception {
        when(bad.contains("198.51.100.97")).thenReturn(true);
        when(tokens.authenticate("good")).thenReturn(Optional.of("sam"));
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
        thorns.doFilter(login("203.0.113.50", "{\"username\":\"anya\",\"password\":\"x\"}"), refused, chain);
        assertThat(refused.getStatus()).isEqualTo(429);
        verify(bans).held(any(ClientInfo.class), eq("anya"), eq("trop d'appels sans connexion"));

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
    void tooManyHeldAlreadyAnswersAtOnce() throws Exception {
        Thorns slow = new Thorns(bans, bad, tokens, honey, stats, trusted, Duration.ofSeconds(5), Duration.ofMinutes(3));
        when(bans.isBanned("198.51.100.66")).thenReturn(true);
        for (int i = 0; i < Thorns.MAX_HELD; i++) {
            slow.doFilter(request("/x", "198.51.100.66"), new MockHttpServletResponse(), chain);
        }
        MockHttpServletRequest last = request("/x", "198.51.100.66");
        MockHttpServletResponse response = new MockHttpServletResponse();

        slow.doFilter(last, response, chain);

        assertThat(last.isAsyncStarted()).isFalse();
        assertThat(response.getStatus()).isEqualTo(403);
        assertThat(response.getContentAsString()).contains("403 Forbidden");
    }

    @Test
    void aShortBodyIsPaddedToLastTheWholeDrip() {
        assertThat(Thorns.padded("ab".getBytes(), 5)).containsExactly('\n', '\n', '\n', 'a', 'b');
        assertThat(Thorns.padded("abcdef".getBytes(), 5)).containsExactly('a', 'b', 'c', 'd', 'e', 'f');
    }
}
