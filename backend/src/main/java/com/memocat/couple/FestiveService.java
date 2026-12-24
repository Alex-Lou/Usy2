package com.memocat.couple;

import com.memocat.chat.GuardianOnly;
import com.memocat.couple.dto.FestiveDto;
import com.memocat.domain.FestiveLook;
import com.memocat.domain.User;
import com.memocat.repository.FestiveLookRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 🎄 Réglages › Ambiance de Noël: account n°1 switches it (anyone else: « not found », nothing
 * changed), both see it, on MemoCat and MemoChat, at once (broadcast, no notification).
 */
@Service
public class FestiveService {

    private final FestiveLookRepository looks;
    private final GuardianOnly guardian;
    private final ApplicationEventPublisher events;

    public FestiveService(FestiveLookRepository looks, GuardianOnly guardian, ApplicationEventPublisher events) {
        this.looks = looks;
        this.guardian = guardian;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public FestiveDto get() {
        return looks.findById(FestiveLook.SINGLETON_ID).map(FestiveService::toDto).orElse(FestiveDto.OFF);
    }

    @Transactional
    public FestiveDto save(String username, FestiveDto request) {
        User me = guardian.require(username);
        FestiveDto r = request == null ? FestiveDto.OFF : request;
        FestiveLook look = looks.findById(FestiveLook.SINGLETON_ID).orElseGet(FestiveLook::create);
        look.set(r.christmas(), r.snow(), r.lights(), r.colors());
        FestiveDto saved = toDto(looks.save(look));
        events.publishEvent(CoupleActivity.of(CoupleActivity.FESTIVE, me, null, null));
        return saved;
    }

    private static FestiveDto toDto(FestiveLook l) {
        return new FestiveDto(l.isChristmas(), l.isSnow(), l.isLights(), l.isColors());
    }
}
