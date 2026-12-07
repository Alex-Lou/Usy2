package com.memocat.perf;

import com.memocat.domain.Lag;
import com.memocat.domain.User;
import com.memocat.repository.LagRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * ⏱ The app's freezes on our phones (over 200 ms), sent by the app now and then (lib/lags.ts):
 * what really lags, on which screen, to know what to lighten. Only when, where (a screen's path,
 * never what is in it) and how long. At most {@link #PER_DAY} a day per account, kept 14 days, read
 * by account n°1 alone (WuOS's console).
 */
@Service
public class LagService {

    static final int PER_DAY = 300;
    static final int PER_SEND = 50;
    static final Duration KEPT = Duration.ofDays(14);
    /** A freeze told late (the phone was offline): still taken, up to this old. */
    static final Duration LATE = Duration.ofHours(6);
    static final Pattern SCREEN = Pattern.compile("[a-z0-9/:_-]{1,60}");
    static final Pattern APP = Pattern.compile("memochat|memocat|mojilab|web");

    public record Item(Instant at, String screen, int ms) {
    }

    public record Report(String app, boolean lite, List<Item> items) {
    }

    public record Seen(Instant at, String account, String app, String screen, int ms, boolean lite) {
    }

    public record Screen(String account, String app, String screen, int count, int longestMs, int averageMs) {
    }

    public record Summary(int days, List<Screen> screens, List<Seen> latest) {
    }

    private final LagRepository lags;
    private final UserRepository users;
    private final Clock clock;

    @Autowired
    public LagService(LagRepository lags, UserRepository users) {
        this(lags, users, Clock.systemUTC());
    }

    LagService(LagRepository lags, UserRepository users, Clock clock) {
        this.lags = lags;
        this.users = users;
        this.clock = clock;
    }

    /** What the app saw: each one checked; past the day's share, the rest is dropped quietly. */
    @Transactional
    public void report(String username, Report report) {
        if (report == null || report.app() == null || !APP.matcher(report.app()).matches()
                || report.items() == null || report.items().size() > PER_SEND) {
            throw new ContentValidationException(CommonError.INVALID_FIELD, "lags");
        }
        User me = users.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
        Instant now = clock.instant();
        long room = PER_DAY - lags.countByUserIdAndAtAfter(me.getId(), now.minus(Duration.ofDays(1)));
        List<Lag> kept = new ArrayList<>();
        for (Item item : report.items()) {
            if (kept.size() >= room) {
                break;
            }
            if (item == null || item.screen() == null || !SCREEN.matcher(item.screen()).matches()
                    || item.ms() < 200 || item.ms() > 60_000) {
                throw new ContentValidationException(CommonError.INVALID_FIELD, "lags");
            }
            Instant at = item.at() == null || item.at().isAfter(now) || item.at().isBefore(now.minus(LATE)) ? now : item.at();
            kept.add(new Lag(me.getId(), at, report.app(), item.screen(), item.ms(), report.lite()));
        }
        lags.saveAll(kept);
    }

    /** The last {@code days} days (1 to 14): each screen's freezes, the longest first; and the newest ones. */
    @Transactional(readOnly = true)
    public Summary summary(Integer days) {
        int d = days == null ? 7 : Math.max(1, Math.min(14, days));
        Map<Long, String> names = users.findAll().stream().collect(Collectors.toMap(User::getId, User::getDisplayName));
        List<Lag> all = lags.findTop2000ByAtAfterOrderByAtDesc(clock.instant().minus(Duration.ofDays(d)));
        Function<Lag, String> account = l -> names.getOrDefault(l.getUserId(), "?");
        Map<List<String>, List<Lag>> byScreen = all.stream().collect(Collectors.groupingBy(
                l -> List.of(account.apply(l), l.getApp(), l.getScreen()), LinkedHashMap::new, Collectors.toList()));
        List<Screen> screens = byScreen.entrySet().stream()
                .map(e -> new Screen(e.getKey().get(0), e.getKey().get(1), e.getKey().get(2), e.getValue().size(),
                        e.getValue().stream().mapToInt(Lag::getMs).max().orElse(0),
                        (int) e.getValue().stream().mapToInt(Lag::getMs).average().orElse(0)))
                .sorted(Comparator.comparingLong((Screen s) -> (long) s.count() * s.averageMs()).reversed())
                .limit(50)
                .toList();
        List<Seen> latest = all.stream().limit(100)
                .map(l -> new Seen(l.getAt(), account.apply(l), l.getApp(), l.getScreen(), l.getMs(), l.isLite()))
                .toList();
        return new Summary(d, screens, latest);
    }

    /** Every night: older than 14 days, gone. */
    @Scheduled(cron = "0 40 4 * * *")
    @Transactional
    public void forgetOld() {
        lags.deleteBefore(clock.instant().minus(KEPT));
    }
}
