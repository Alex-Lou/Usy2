package com.memocat.repository;

import com.memocat.domain.MojilabMarket;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MojilabMarketRepository extends JpaRepository<MojilabMarket, Long> {

    Optional<MojilabMarket> findByOwnerIdAndClientId(Long ownerId, UUID clientId);

    long countByOwnerIdAndWithdrawnAtIsNull(Long ownerId);

    /** The market's first page: what is there, newest first. */
    @Query("select m from MojilabMarket m join fetch m.owner where m.withdrawnAt is null order by m.depositedAt desc, m.id desc")
    List<MojilabMarket> findShown(Pageable page);

    /** The page after a cursor (its last one's deposit time and id). */
    @Query("select m from MojilabMarket m join fetch m.owner where m.withdrawnAt is null "
            + "and (m.depositedAt < :at or (m.depositedAt = :at and m.id < :id)) order by m.depositedAt desc, m.id desc")
    List<MojilabMarket> findShownBefore(@Param("at") Instant at, @Param("id") long id, Pageable page);
}
