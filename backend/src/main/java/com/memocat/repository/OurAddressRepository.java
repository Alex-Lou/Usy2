package com.memocat.repository;

import com.memocat.domain.OurAddress;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

public interface OurAddressRepository extends JpaRepository<OurAddress, String> {

    /** Seen now: written, or its time moved on (two at once never clash). */
    @Transactional
    @Modifying
    @Query(value = "insert into our_address (ip, last_seen) values (:ip, :at) "
            + "on conflict (ip) do update set last_seen = excluded.last_seen", nativeQuery = true)
    int seen(@Param("ip") String ip, @Param("at") Instant at);

    boolean existsByIpAndLastSeenAfter(String ip, Instant after);

    @Transactional
    @Modifying
    @Query("delete from OurAddress a where a.lastSeen < :before")
    int forgetBefore(@Param("before") Instant before);
}
