package com.memocat.repository;

import com.memocat.domain.MojilabSent;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;

public interface MojilabSentRepository extends JpaRepository<MojilabSent, Long> {

    /** (⚗) Frozen copies this account made since {@code after}. */
    long countBySenderIdAndCreatedAtAfter(Long senderId, Instant after);

    /** (⚗) Frozen copies made between {@code from} and {@code to} (one day of them, see the purge). */
    List<MojilabSent> findByCreatedAtBetween(Instant from, Instant to);
}
