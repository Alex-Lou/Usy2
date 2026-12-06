package com.memocat.mojilab;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.memocat.domain.MojilabCreation;
import com.memocat.domain.MojilabMarket;
import com.memocat.domain.User;
import com.memocat.mojilab.MojilabMarketService.ItemDto;
import com.memocat.mojilab.MojilabMarketService.PageDto;
import com.memocat.repository.MojilabCreationRepository;
import com.memocat.repository.MojilabMarketRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.ConflictException;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** (⇄) The common market: deposit (frozen, again: the same), withdraw (mine only), take (once, not mine). */
@ExtendWith(MockitoExtension.class)
class MojilabMarketServiceTest {

    @Mock private MojilabMarketRepository market;
    @Mock private MojilabCreationRepository creations;
    @Mock private MojilabService mojilab;
    @Mock private UserRepository users;

    private final ObjectMapper json = new ObjectMapper();
    private final User lou = user(1, "lou", "Ilya");
    private final User sam = user(2, "sam", "Anya");
    private final Instant now = Instant.parse("2026-12-06T14:00:00Z");
    private final UUID creation = UUID.fromString("7d1f6c1e-0000-4000-8000-000000000001");
    private MojilabMarketService service;

    private static User user(long id, String username, String name) {
        User u = new User(username, "hash", name);
        ReflectionTestUtils.setField(u, "id", id);
        return u;
    }

    private JsonNode sticker() {
        return json.readTree("{\"v\":1,\"kind\":\"sticker\",\"mat\":\"gummy\",\"hue\":345,\"glow\":false,\"neon\":false,\"shadow\":true,\"anim\":\"beat\","
                + "\"items\":[{\"k\":\"fill\",\"l\":\"mat\",\"p\":[2048,1000,2200,1200,1900,1200],\"w\":0}]}");
    }

    private MojilabMarket deposit(long id, User owner) {
        MojilabMarket m = new MojilabMarket(owner, creation, "sticker", "{\"v\":1,\"kind\":\"sticker\"}", 1, now.minusSeconds(id));
        ReflectionTestUtils.setField(m, "id", id);
        return m;
    }

    @BeforeEach
    void setUp() {
        service = new MojilabMarketService(market, creations, mojilab, users, json, Clock.fixed(now, ZoneOffset.UTC));
        lenient().when(users.findByUsername("lou")).thenReturn(Optional.of(lou));
        lenient().when(users.findByUsername("sam")).thenReturn(Optional.of(sam));
        lenient().when(market.saveAndFlush(any())).thenAnswer(i -> {
            MojilabMarket m = i.getArgument(0);
            ReflectionTestUtils.setField(m, "id", 7L);
            return m;
        });
    }

    @Test
    void aDepositIsAFrozenCheckedCopyNamedByItsCreation() {
        ItemDto d = service.deposit("lou", creation, sticker());

        assertThat(d.id()).isEqualTo(7L);
        assertThat(d.mine()).isTrue();
        assertThat(d.clientId()).isEqualTo(creation);
        assertThat(d.recipe().get("mat").stringValue()).isEqualTo("gummy");
    }

    @Test
    void depositedAgainItIsTheSameOneBackOnTop() {
        MojilabMarket old = deposit(3, lou);
        old.withdraw(now.minusSeconds(1));
        when(market.findByOwnerIdAndClientId(1L, creation)).thenReturn(Optional.of(old));

        ItemDto d = service.deposit("lou", creation, sticker());

        assertThat(d.id()).isEqualTo(3L);
        assertThat(old.getWithdrawnAt()).isNull();
        assertThat(old.getDepositedAt()).isEqualTo(now);
        verify(market, never()).saveAndFlush(any());
    }

    @Test
    void aBrokenRecipeIsNotDeposited() {
        assertThatThrownBy(() -> service.deposit("lou", creation, json.readTree("{\"v\":1,\"kind\":\"sticker\"}")))
                .isInstanceOf(ContentValidationException.class);
    }

    @Test
    void theMarketHasALimitPerAccount() {
        when(market.countByOwnerIdAndWithdrawnAtIsNull(1L)).thenReturn((long) MojilabMarketService.MAX);

        assertThatThrownBy(() -> service.deposit("lou", creation, sticker())).isInstanceOf(ConflictException.class);
    }

    @Test
    void onlyItsOwnerWithdrawsADeposit() {
        MojilabMarket m = deposit(3, lou);
        when(market.findById(3L)).thenReturn(Optional.of(m));

        assertThatThrownBy(() -> service.withdraw("sam", 3)).isInstanceOf(ResourceNotFoundException.class);
        assertThat(m.getWithdrawnAt()).isNull();

        service.withdraw("lou", 3);
        assertThat(m.getWithdrawnAt()).isEqualTo(now);
    }

    @Test
    void takingCopiesIntoMyCreationsAlwaysUnderTheSameName() {
        when(market.findById(3L)).thenReturn(Optional.of(deposit(3, lou)));

        service.take("sam", 3);
        service.take("sam", 3);

        verify(mojilab, org.mockito.Mockito.times(2)).put(eq("sam"), eq(MojilabMarketService.takenId(3)), any());
        assertThat(MojilabMarketService.takenId(3)).isNotEqualTo(MojilabMarketService.takenId(4));
    }

    @Test
    void myOwnDepositIsNotTakenAndAWithdrawnOneIsGone() {
        MojilabMarket gone = deposit(4, lou);
        gone.withdraw(now);
        when(market.findById(3L)).thenReturn(Optional.of(deposit(3, lou)));
        when(market.findById(4L)).thenReturn(Optional.of(gone));

        assertThatThrownBy(() -> service.take("lou", 3)).isInstanceOf(ConflictException.class);
        assertThatThrownBy(() -> service.take("sam", 4)).isInstanceOf(ResourceNotFoundException.class);
        verify(mojilab, never()).put(any(), any(), any());
    }

    @Test
    void theListSaysWhoseWhatIsTakenAndHidesTheOthersCreationName() {
        MojilabMarket mine = deposit(2, sam), theirs = deposit(3, lou);
        when(market.findShown(any())).thenReturn(List.of(mine, theirs));
        MojilabCreation copy = new MojilabCreation(sam, MojilabMarketService.takenId(3), "sticker", "{}", 1, now);
        when(creations.findByOwnerIdAndClientIdInAndDeletedAtIsNull(eq(2L), any())).thenReturn(List.of(copy));

        PageDto page = service.list("sam", null, null);

        assertThat(page.cursor()).isNull();
        assertThat(page.items()).extracting(ItemDto::mine).containsExactly(true, false);
        assertThat(page.items()).extracting(ItemDto::taken).containsExactly(false, true);
        assertThat(page.items()).extracting(ItemDto::by).containsExactly("Anya", "Ilya");
        assertThat(page.items().get(1).clientId()).isNull();
    }

    @Test
    void aLongMarketComesAPageAtATime() {
        when(market.findShown(any())).thenReturn(List.of(deposit(1, lou), deposit(2, lou), deposit(3, lou)));

        PageDto page = service.list("sam", null, 2);

        assertThat(page.items()).hasSize(2);
        assertThat(page.cursor()).isEqualTo(now.minusSeconds(2) + "~2");

        when(market.findShownBefore(any(), anyLong(), any())).thenReturn(List.of(deposit(3, lou)));
        assertThat(service.list("sam", page.cursor(), 2).cursor()).isNull();
        assertThatThrownBy(() -> service.list("sam", "n'importe quoi", 2)).isInstanceOf(ContentValidationException.class);
    }
}
