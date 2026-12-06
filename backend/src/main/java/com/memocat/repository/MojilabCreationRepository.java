package com.memocat.repository;

import com.memocat.domain.MojilabCreation;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MojilabCreationRepository extends JpaRepository<MojilabCreation, Long> {

    Optional<MojilabCreation> findByOwnerIdAndClientId(Long ownerId, UUID clientId);

    /** (⇄) Which of these are mine and not removed (the market's « Pris ✓ »). */
    List<MojilabCreation> findByOwnerIdAndClientIdInAndDeletedAtIsNull(Long ownerId, java.util.Collection<UUID> clientIds);

    /** One account's first page (removed ones too), oldest change first. */
    List<MojilabCreation> findByOwnerIdOrderByUpdatedAtAscIdAsc(Long ownerId, Pageable page);

    /** The page after a cursor (its change time, then its id: two changed at the same instant both come). */
    @Query("select c from MojilabCreation c where c.owner.id = :owner and (c.updatedAt > :at or (c.updatedAt = :at and c.id > :id))"
            + " order by c.updatedAt asc, c.id asc")
    List<MojilabCreation> findPageAfter(@Param("owner") Long ownerId, @Param("at") Instant at, @Param("id") Long id, Pageable page);

    long countByOwnerIdAndDeletedAtIsNull(Long ownerId);

    /** The marks of removed ones, once old enough that no phone still needs them. */
    @Modifying
    @Query("delete from MojilabCreation c where c.deletedAt is not null and c.deletedAt < :before")
    int purgeRemovedBefore(@Param("before") Instant before);
}
