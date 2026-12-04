package com.memocat.repository;

import com.memocat.domain.IpBan;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface IpBanRepository extends JpaRepository<IpBan, String> {

    @Modifying
    @Query("delete from IpBan b where b.until < :before")
    int deleteEndedBefore(@Param("before") Instant before);

    @Modifying
    @Query("update IpBan b set b.attempts = b.attempts + 1 where b.ip = :ip")
    int countRefused(@Param("ip") String ip);

    long countByUntilAfter(Instant now);

    /** The bans in force at {@code now}. */
    List<IpBan> findAllByUntilAfter(Instant now);

    /** Tries refused from the addresses banned at some point since then (counted since each ban). */
    @Query("select coalesce(sum(b.attempts), 0) from IpBan b where b.until > :since")
    long attemptsSince(@Param("since") Instant since);

    List<IpBan> findAllByOrderByCreatedAtDesc();
}
