package com.memocat.auth;

import com.memocat.auth.dto.LoginResponse;
import com.memocat.domain.LoginEvent.Kind;
import com.memocat.domain.TrustedDevice;
import com.memocat.domain.User;
import com.memocat.web.ChallengeException;
import com.memocat.repository.UserRepository;
import com.memocat.chat.LiveSockets;
import com.memocat.push.PushSubscriptionService;
import com.memocat.security.JwtService;
import com.memocat.security.TokenGate;
import com.memocat.web.ContentValidationException;
import com.memocat.web.TooSoonException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Instant;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    /** Stand-ins for passwords: the right one, a wrong one; for a change, the current one and a new one. */
    private static final String RIGHT = "r".repeat(12);
    private static final String WRONG = "w".repeat(12);
    private static final String CURRENT = "c".repeat(12);
    private static final String NEW = "n".repeat(12);
    private static final ClientInfo CLIENT = new ClientInfo("203.0.113.7", "Test/1.0");
    /** What the account has stored. */
    private static final String STORED = "h".repeat(9);

    @Mock
    private UserRepository userRepository;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private JwtService jwtService;
    @Mock
    private LoginThrottle throttle;
    @Mock
    private TokenGate tokenGate;
    @Mock
    private LiveSockets liveSockets;
    @Mock
    private PushSubscriptionService pushSubscriptions;
    @Mock
    private IpBans ipBans;
    @Mock
    private Devices devices;

    @Mock
    private Honeytokens honeytokens;

    @InjectMocks
    private AuthService authService;

    /** Stand-in for a trusted device's secret. */
    private static final String DEVICE = "d".repeat(43);

    private User user;
    private TrustedDevice trusted;

    @BeforeEach
    void setUp() {
        user = new User("alice", STORED, "Alice");
        trusted = org.mockito.Mockito.mock(TrustedDevice.class);
        lenient().when(trusted.getId()).thenReturn(7L);
    }

    @Test
    void loginSucceedsWithValidCredentialsAndIsWrittenDown() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches(RIGHT, STORED)).thenReturn(true);
        when(devices.recognise(user, DEVICE)).thenReturn(trusted);
        when(jwtService.generate("alice", 7L))
                .thenReturn(new JwtService.IssuedToken("jwt-token", Instant.now().plusSeconds(3600)));

        LoginResponse response = authService.login("alice", RIGHT, DEVICE, null, CLIENT).login();

        assertThat(response.token()).isEqualTo("jwt-token");
        assertThat(response.user().username()).isEqualTo("alice");
        assertThat(response.user().displayName()).isEqualTo("Alice");
        verify(throttle).succeeded(Kind.LOGIN_OK, user, CLIENT);
    }

    @Test
    void anOldHashIsStoredAgainPepperedOnceItHasOpened() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches(RIGHT, STORED)).thenReturn(true);
        when(passwordEncoder.upgradeEncoding(STORED)).thenReturn(true);
        when(passwordEncoder.encode(RIGHT)).thenReturn("new-hash");
        when(devices.recognise(user, DEVICE)).thenReturn(trusted);
        when(jwtService.generate("alice", 7L)).thenReturn(new JwtService.IssuedToken("t", Instant.now()));

        authService.login("alice", RIGHT, DEVICE, null, CLIENT);

        assertThat(user.getPasswordHash()).isEqualTo("new-hash");
        verify(userRepository).save(user);
    }

    @Test
    void loginFailsForUnknownUserAndIsWrittenDown() {
        when(userRepository.findByUsername("ghost")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> authService.login("ghost", WRONG, DEVICE, null, CLIENT))
                .isInstanceOf(BadCredentialsException.class);
        verify(throttle).failed(Kind.UNKNOWN_USER, "ghost", null, CLIENT);
    }

    @Test
    void aFakeCredentialFromATrapIsAYearsBanAndNeverChecked() {
        when(honeytokens.isBait("bait-password-from-env-file")).thenReturn(true);

        assertThatThrownBy(() -> authService.login("admin", "bait-password-from-env-file", null, null, CLIENT))
                .isInstanceOf(BadCredentialsException.class);
        verify(ipBans).honeytoken(CLIENT, "connexion");
        verifyNoInteractions(userRepository, jwtService, throttle);
        verify(passwordEncoder, never()).matches(any(), any());
    }

    @Test
    void loginFailsForWrongPasswordAndIsWrittenDown() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches(WRONG, STORED)).thenReturn(false);

        assertThatThrownBy(() -> authService.login("alice", WRONG, DEVICE, null, CLIENT))
                .isInstanceOf(BadCredentialsException.class);
        verify(throttle).failed(Kind.LOGIN_FAILED, "alice", user, CLIENT);
        verify(throttle, never()).succeeded(any(), any(), any());
    }

    @Test
    void aDecoyNameBansTheAddressAWeekWithTheSameAnswer() {
        when(userRepository.findByUsername(any())).thenReturn(Optional.empty());

        String decoy = catchMessage(() -> authService.login("Admin", WRONG, DEVICE, null, CLIENT));
        String other = catchMessage(() -> authService.login("ghost", WRONG, DEVICE, null, CLIENT));

        assertThat(decoy).isEqualTo(other);
        verify(ipBans).ban(CLIENT, "compte-leurre « admin »", IpBans.TRAP_BAN, 1);
        verify(ipBans, times(1)).ban(any(), anyString(), any(), org.mockito.ArgumentMatchers.anyInt());
    }

    @Test
    void loginErrorDoesNotRevealWhetherUserExists() {
        // Unknown user and wrong password must produce the same message.
        when(userRepository.findByUsername("ghost")).thenReturn(Optional.empty());
        lenient().when(userRepository.findByUsername("alice")).thenReturn(Optional.of(user));
        lenient().when(passwordEncoder.matches(WRONG, STORED)).thenReturn(false);

        String unknownMsg = catchMessage(() -> authService.login("ghost", WRONG, DEVICE, null, CLIENT));
        String wrongPwMsg = catchMessage(() -> authService.login("alice", WRONG, DEVICE, null, CLIENT));

        assertThat(unknownMsg).isEqualTo(wrongPwMsg);
    }

    @Test
    void aRefusedTryNeverReachesThePassword() {
        when(throttle.refuses("alice", CLIENT, true)).thenReturn(true);
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(user));
        when(devices.trusts(user, DEVICE)).thenReturn(true);

        assertThatThrownBy(() -> authService.login("alice", RIGHT, DEVICE, null, CLIENT))
                .isInstanceOf(TooSoonException.class)
                .hasMessage(LoginThrottle.TOO_MANY);
        verify(passwordEncoder, never()).matches(anyString(), anyString());
        verify(jwtService, never()).generate(anyString(), org.mockito.ArgumentMatchers.anyLong());
    }

    @Test
    void onADeviceItDoesNotTrustTheRefusalComesWithTheTrapSameMessage() {
        when(throttle.refuses("alice", CLIENT, false)).thenReturn(true);
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(user));
        when(devices.trusts(user, null)).thenReturn(false);

        assertThatThrownBy(() -> authService.login("alice", RIGHT, null, null, CLIENT))
                .isInstanceOf(ChallengeException.class)
                .hasMessage(LoginThrottle.TOO_MANY);
        verify(passwordEncoder, never()).matches(anyString(), anyString());
    }

    @Test
    void theRightPasswordOnAnUnknownDeviceOnlyStartsARequest() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches(RIGHT, STORED)).thenReturn(true);
        when(devices.recognise(user, null)).thenReturn(null);
        Instant until = Instant.now().plusSeconds(600);
        when(devices.ask(user, CLIENT, "MemoChat", null)).thenReturn(new Devices.Asked("s".repeat(43), 47, until, "Ilya"));

        AuthService.LoginOutcome outcome = authService.login("alice", RIGHT, null, "MemoChat", CLIENT);

        assertThat(outcome.login()).isNull();
        assertThat(outcome.pending().code()).isEqualTo(47);
        assertThat(outcome.pending().secret()).isEqualTo("s".repeat(43));
        assertThat(outcome.pending().expiresAt()).isEqualTo(until);
        assertThat(outcome.pending().approver()).isEqualTo("Ilya");
        verify(throttle, never()).succeeded(any(), any(), any());
        verify(jwtService, never()).generate(anyString(), org.mockito.ArgumentMatchers.anyLong());
    }

    @Test
    void onceApprovedTheNewDeviceGetsItsConnectionNamingIt() {
        when(devices.waitFor("s")).thenReturn(new Devices.Waited("approved", user, 9L));
        when(jwtService.generate("alice", 9L)).thenReturn(new JwtService.IssuedToken("t9", Instant.now()));

        var answer = authService.waitForApproval("s", CLIENT);

        assertThat(answer.status()).isEqualTo("approved");
        assertThat(answer.login().token()).isEqualTo("t9");
        verify(throttle).succeeded(Kind.LOGIN_OK, user, CLIENT);
    }

    @Test
    void stillWaitingGivesNothing() {
        when(devices.waitFor("s")).thenReturn(new Devices.Waited("waiting", null, null));

        var answer = authService.waitForApproval("s", CLIENT);

        assertThat(answer.status()).isEqualTo("waiting");
        assertThat(answer.login()).isNull();
        verifyNoInteractions(jwtService, throttle);
    }

    @Test
    void onlyATokenFromBeforeTrustedDevicesCanBeAdopted() {
        when(tokenGate.fromBeforeDevices("Bearer new")).thenReturn(false);
        assertThatThrownBy(() -> authService.adopt("alice", "Bearer new", "MemoCat", CLIENT))
                .isInstanceOf(ContentValidationException.class);

        when(tokenGate.fromBeforeDevices("Bearer old")).thenReturn(true);
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(user));
        when(devices.adopt(user, CLIENT, "MemoCat")).thenReturn(new Devices.Adopted(trusted, "k".repeat(43)));
        when(jwtService.generate("alice", 7L)).thenReturn(new JwtService.IssuedToken("t7", Instant.now()));

        var adopted = authService.adopt("alice", "Bearer old", "MemoCat", CLIENT);

        assertThat(adopted.token()).isEqualTo("t7");
        assertThat(adopted.device()).isEqualTo("k".repeat(43));
    }

    @Test
    void aTrapAnswerIsWrittenDownShortened() {
        authService.trapAnswer("alice", "Combien de marches ?", "  42\n  peut-être  ", CLIENT);
        verify(throttle).trapAnswered("alice", CLIENT, "« 42 peut-être » à « Combien de marches ? »");
    }

    @Test
    void logoutEverywhereRevokesTokensClosesLiveConnectionsAndDropsNotifications() {
        authService.logoutEverywhere("alice");

        var order = org.mockito.Mockito.inOrder(tokenGate, liveSockets, pushSubscriptions);
        order.verify(tokenGate).revokeAll("alice");
        order.verify(liveSockets).closeAllOf("alice");
        order.verify(pushSubscriptions).removeAllOf("alice");
    }

    @Test
    void theRedZoneButtonIsWrittenDownToo() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(user));

        authService.logoutEverywhere("alice", CLIENT);

        verify(tokenGate).revokeAll("alice");
        verify(throttle).succeeded(Kind.LOGOUT_ALL, user, CLIENT);
    }

    @Test
    void changePasswordWithTheCurrentOneThenLogsOutEveryDevice() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches(CURRENT, STORED)).thenReturn(true);
        when(passwordEncoder.encode(NEW)).thenReturn("new-hash");

        authService.changePassword("alice", CURRENT, NEW, CLIENT);

        assertThat(user.getPasswordHash()).isEqualTo("new-hash");
        var order = org.mockito.Mockito.inOrder(userRepository, tokenGate, liveSockets, pushSubscriptions, throttle);
        order.verify(userRepository).save(user);
        order.verify(tokenGate).revokeAll("alice");
        order.verify(liveSockets).closeAllOf("alice");
        order.verify(pushSubscriptions).removeAllOf("alice");
        order.verify(throttle).succeeded(Kind.PASSWORD_CHANGED, user, CLIENT);
    }

    @Test
    void changePasswordRefusesAWrongCurrentOneAndWritesItDownAsAFailure() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches(WRONG, STORED)).thenReturn(false);

        assertThatThrownBy(() -> authService.changePassword("alice", WRONG, NEW, CLIENT))
                .isInstanceOf(ContentValidationException.class)
                .hasMessage("Mot de passe actuel incorrect.");

        verify(throttle).failed(Kind.PASSWORD_CHANGE_FAILED, "alice", user, CLIENT);
        assertThat(user.getPasswordHash()).isEqualTo(STORED);
        verify(userRepository, never()).save(any());
        verifyNoInteractions(tokenGate, liveSockets, pushSubscriptions);
    }

    @Test
    void changePasswordIsRefusedWhileLockedOrBanned() {
        when(throttle.refuses("alice", CLIENT)).thenReturn(true);

        assertThatThrownBy(() -> authService.changePassword("alice", CURRENT, NEW, CLIENT))
                .isInstanceOf(TooSoonException.class);
        verify(passwordEncoder, never()).matches(anyString(), anyString());
        verify(userRepository, never()).save(any());
    }

    @Test
    void changePasswordNeedsTwelveCharactersAndAtMost72Bytes() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(user));
        lenient().when(passwordEncoder.matches(eq(CURRENT), anyString())).thenReturn(true);
        lenient().when(passwordEncoder.encode(anyString())).thenReturn("new-hash");

        for (String wrong : new String[] {"b".repeat(11), "🐾".repeat(11), "é".repeat(37), "a".repeat(73)}) {
            assertThatThrownBy(() -> authService.changePassword("alice", CURRENT, wrong, CLIENT))
                    .isInstanceOf(ContentValidationException.class);
        }
        verify(passwordEncoder, never()).matches(anyString(), anyString()); // not counted as failures
        verify(userRepository, never()).save(any());

        for (String right : new String[] {"b".repeat(12), "🐾".repeat(12), "é".repeat(36), "a".repeat(72)}) {
            authService.changePassword("alice", CURRENT, right, CLIENT);
        }
        verify(userRepository, times(4)).save(user);
    }

    private String catchMessage(Runnable r) {
        try {
            r.run();
            return null;
        } catch (BadCredentialsException e) {
            return e.getMessage();
        }
    }
}
