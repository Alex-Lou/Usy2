package com.memocat.repository;

import com.memocat.domain.MojilabCreation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MojilabCreationRepository extends JpaRepository<MojilabCreation, Long> {

    Optional<MojilabCreation> findByOwnerIdAndClientId(Long ownerId, UUID clientId);

    /** All of one account's (removed ones too), oldest change first. */
    List<MojilabCreation> findByOwnerIdOrderByUpdatedAtAscIdAsc(Long ownerId);

    /** What changed since (removed ones too, so the other phones learn it), oldest change first. */
    List<MojilabCreation> findByOwnerIdAndUpdatedAtAfterOrderByUpdatedAtAscIdAsc(Long ownerId, Instant since);

    long countByOwnerIdAndDeletedAtIsNull(Long ownerId);
}
