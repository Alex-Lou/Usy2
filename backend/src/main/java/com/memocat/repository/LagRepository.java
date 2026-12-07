package com.memocat.repository;

import com.memocat.domain.Lag;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface LagRepository extends JpaRepository<Lag, Long> {

    long countByUserIdAndAtAfter(Long userId, Instant after);

    /** The newest first, since then (at most 2000: 14 days of two phones, capped a day each). */
    List<Lag> findTop2000ByAtAfterOrderByAtDesc(Instant after);

    @Modifying
    @Query("delete from Lag l where l.at < :before")
    int deleteBefore(@Param("before") Instant before);
}
