package com.memocat.auth;

import com.memocat.auth.dto.LoginResponse;
import com.memocat.domain.LoginEvent.Kind;
import com.memocat.domain.User;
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

    @InjectMocks
    private AuthService authService;

    private User user;

    @BeforeEach
    void setUp() {
        user = new User("alice", STORED, "Alice");
    }

    @Test
    void loginSucceedsWithValidCredentialsAndIsWrittenDown() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches(RIGHT, STORED)).thenReturn(true);
        when(jwtService.generate("alice"))
                .thenReturn(new JwtService.IssuedToken("jwt-token", Instant.now().plusSeconds(3600)));

        LoginResponse response = authService.login("alice", RIGHT, CLIENT);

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
        when(jwtService.generate("alice")).thenReturn(new JwtService.IssuedToken("t", Instant.now()));

        authService.login("alice", RIGHT, CLIENT);

        assertThat(user.getPasswordHash()).isEqualTo("new-hash");
        verify(userRepository).save(user);
    }

    @Test
    void loginFailsForUnknownUserAndIsWrittenDown() {
        when(userRepository.findByUsername("ghost")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> authService.login("ghost", WRONG, CLIENT))
                .isInstanceOf(BadCredentialsException.class);
        verify(throttle).failed(Kind.UNKNOWN_USER, "ghost", null, CLIENT);
    }

    @Test
    void loginFailsForWrongPasswordAndIsWrittenDown() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches(WRONG, STORED)).thenReturn(false);

        assertThatThrownBy(() -> authService.login("alice", WRONG, CLIENT))
                .isInstanceOf(BadCredentialsException.class);
        verify(throttle).failed(Kind.LOGIN_FAILED, "alice", user, CLIENT);
        verify(throttle, never()).succeeded(any(), any(), any());
    }

    @Test
    void aDecoyNameBansTheAddressAWeekWithTheSameAnswer() {
        when(userRepository.findByUsername(any())).thenReturn(Optional.empty());

        String decoy = catchMessage(() -> authService.login("Admin", WRONG, CLIENT));
        String other = catchMessage(() -> authService.login("ghost", WRONG, CLIENT));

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

        String unknownMsg = catchMessage(() -> authService.login("ghost", WRONG, CLIENT));
        String wrongPwMsg = catchMessage(() -> authService.login("alice", WRONG, CLIENT));

        assertThat(unknownMsg).isEqualTo(wrongPwMsg);
    }

    @Test
    void aRefusedTryNeverReachesThePassword() {
        when(throttle.refuses("alice", CLIENT)).thenReturn(true);

        assertThatThrownBy(() -> authService.login("alice", RIGHT, CLIENT))
                .isInstanceOf(TooSoonException.class)
                .hasMessage(LoginThrottle.TOO_MANY);
        verify(passwordEncoder, never()).matches(anyString(), anyString());
        verify(jwtService, never()).generate(anyString());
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
