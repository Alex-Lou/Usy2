package com.memocat.repository;

import com.memocat.domain.DeviceRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface DeviceRequestRepository extends JpaRepository<DeviceRequest, Long> {

    Optional<DeviceRequest> findBySecretHash(String secretHash);

    long countByStatusAndExpiresAtAfter(DeviceRequest.Status status, Instant after);

    long countByUserIdAndStatusAndExpiresAtAfter(Long userId, DeviceRequest.Status status, Instant after);

    List<DeviceRequest> findByUserIdInAndStatusAndExpiresAtAfterOrderByCreatedAtAsc(Collection<Long> userIds,
                                                                                   DeviceRequest.Status status,
                                                                                   Instant after);

    /** Decides a request still waiting: 1 when this call did it, 0 when it was decided or ran out before. */
    @Modifying
    @Transactional
    @Query("update DeviceRequest r set r.status = :to, r.decidedAt = :now, r.decidedBy = :by "
            + "where r.id = :id and r.status = com.memocat.domain.DeviceRequest.Status.PENDING and r.expiresAt > :now")
    int decide(@Param("id") long id, @Param("to") DeviceRequest.Status to, @Param("now") Instant now,
               @Param("by") Long by);

    /** APPROVED → CLAIMED, once: 1 when this call did it. */
    @Modifying
    @Transactional
    @Query("update DeviceRequest r set r.status = com.memocat.domain.DeviceRequest.Status.CLAIMED "
            + "where r.id = :id and r.status = com.memocat.domain.DeviceRequest.Status.APPROVED")
    int claim(@Param("id") long id);

    /** The same device asking again: its earlier request goes (at once, before the new one is saved). */
    @Modifying
    @Transactional
    @Query("delete from DeviceRequest r where r.secretHash = :secretHash")
    int forgetSecret(@Param("secretHash") String secretHash);

    @Modifying
    @Transactional
    @Query("delete from DeviceRequest r where r.createdAt < :before")
    int forgetBefore(@Param("before") Instant before);
}
