package com.memocat.repository;

import com.memocat.domain.MojilabSent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;

public interface MojilabSentRepository extends JpaRepository<MojilabSent, Long> {

    /** (⚗) Frozen copies of this account not put in a message or a reaction yet. */
    long countBySenderIdAndUsedAtIsNull(Long senderId);

    /** (⚗) Frozen copies never put in a message or a reaction, made before {@code before}. */
    @Modifying
    @Query("delete from MojilabSent s where s.usedAt is null and s.createdAt < :before")
    int purgeUnusedBefore(Instant before);
}
