package com.memocat.auth;

import com.memocat.chat.GuardianOnly;
import com.memocat.domain.User;
import com.memocat.repository.UserRepository;
import com.memocat.security.TokenGate;
import com.memocat.web.CommonError;
import com.memocat.web.ConflictException;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Sort;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class AccountsAdminTest {

    private static final Instant NOW = Instant.parse("2026-12-13T10:00:00Z");

    private final GuardianOnly guardianOnly = mock(GuardianOnly.class);
    private final UserRepository users = mock(UserRepository.class);
    private final TokenGate tokenGate = mock(TokenGate.class);
    private final AuthService auth = mock(AuthService.class);
    private final AccountsAdmin admin = new AccountsAdmin(guardianOnly, users, tokenGate, auth, Clock.fixed(NOW, ZoneOffset.UTC));

    private final User ilya = user(1L, "ilya", "Ilya");
    private final User anya = user(2L, "anya", "Anya");

    private static User user(long id, String username, String name) {
        User u = new User(username, "hash", name);
        ReflectionTestUtils.setField(u, "id", id);
        return u;
    }

    @BeforeEach
    void setUp() {
        lenient().when(guardianOnly.require("ilya")).thenReturn(ilya);
        lenient().when(guardianOnly.require("anya")).thenThrow(new ResourceNotFoundException(CommonError.NOT_FOUND));
        lenient().when(users.findAll(any(Sort.class))).thenReturn(List.of(ilya, anya));
        lenient().when(users.findById(1L)).thenReturn(Optional.of(ilya));
        lenient().when(users.findById(2L)).thenReturn(Optional.of(anya));
    }

    @Test
    void theListShowsEveryAccountButMine() {
        assertThat(admin.list("ilya")).extracting(AccountsAdmin.AccountView::username).containsExactly("anya");
    }

    @Test
    void anyoneButAccountOneFindsNothingAndChangesNothing() {
        assertThatThrownBy(() -> admin.list("anya")).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> admin.block("anya", 1L, true)).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> admin.unblock("anya", 2L)).isInstanceOf(ResourceNotFoundException.class);

        verify(users, never()).save(any());
        verifyNoInteractions(tokenGate, auth);
    }

    @Test
    void myOwnAccountCannotBeBlocked() {
        assertThatThrownBy(() -> admin.block("ilya", 1L, false))
                .isInstanceOfSatisfying(ContentValidationException.class, e -> assertThat(e.code()).isEqualTo(AuthError.OWN_ACCOUNT));
        assertThat(ilya.isBlocked()).isFalse();
        verifyNoInteractions(tokenGate, auth);
    }

    @Test
    void anUnknownAccountIsNotFound() {
        when(users.findById(9L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> admin.block("ilya", 9L, false))
                .isInstanceOfSatisfying(ResourceNotFoundException.class, e -> assertThat(e.code()).isEqualTo(AuthError.ACCOUNT_NOT_FOUND));
    }

    @Test
    void blockingRefusesItFirstThenEndsEveryConnectionAndKeepsItsData() {
        List<AccountsAdmin.AccountView> list = admin.block("ilya", 2L, false);

        assertThat(anya.getBlockedAt()).isEqualTo(NOW);
        assertThat(anya.isBlockedForGood()).isFalse();
        assertThat(anya.getUsername()).isEqualTo("anya");
        assertThat(anya.getDisplayName()).isEqualTo("Anya");
        var order = inOrder(users, tokenGate, auth);
        order.verify(users).save(anya);
        order.verify(tokenGate).setBlocked("anya", true);
        order.verify(auth).logoutEverywhere("anya");
        verify(users, never()).delete(any());
        verify(users, never()).deleteById(any());
        assertThat(list).singleElement().satisfies(v -> {
            assertThat(v.blockedAt()).isEqualTo(NOW);
            assertThat(v.blockedForGood()).isFalse();
        });
    }

    @Test
    void unblockingOpensItAgain() {
        admin.block("ilya", 2L, false);

        admin.unblock("ilya", 2L);

        assertThat(anya.isBlocked()).isFalse();
        verify(tokenGate).setBlocked("anya", false);
    }

    @Test
    void blockedForGoodItCanNoLongerBeUnblocked() {
        admin.block("ilya", 2L, true);

        assertThatThrownBy(() -> admin.unblock("ilya", 2L))
                .isInstanceOfSatisfying(ConflictException.class, e -> assertThat(e.code()).isEqualTo(AuthError.ACCOUNT_BLOCKED_FOR_GOOD));
        assertThat(anya.isBlocked()).isTrue();
        verify(tokenGate, never()).setBlocked(anyString(), org.mockito.ArgumentMatchers.eq(false));
    }

    @Test
    void blockedFirstThenForGoodKeepsItsFirstDateAndBecomesForGood() {
        anya.block(NOW.minusSeconds(3600), false);

        admin.block("ilya", 2L, true);

        assertThat(anya.getBlockedAt()).isEqualTo(NOW.minusSeconds(3600));
        assertThat(anya.isBlockedForGood()).isTrue();
    }

    @Test
    void blockingAgainNeverUndoesForGood() {
        admin.block("ilya", 2L, true);
        admin.block("ilya", 2L, false);

        assertThat(anya.isBlockedForGood()).isTrue();
        verify(tokenGate, never()).setBlocked(anyString(), org.mockito.ArgumentMatchers.eq(false));
        verify(auth, org.mockito.Mockito.times(2)).logoutEverywhere("anya");
        verify(tokenGate, org.mockito.Mockito.atLeastOnce()).setBlocked(anyString(), anyBoolean());
    }
}
