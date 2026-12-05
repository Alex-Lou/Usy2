package com.memocat.repository;

import com.memocat.domain.SandboxMessage;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SandboxMessageRepository extends JpaRepository<SandboxMessage, Long> {

    /** The newest first, with their GIF. */
    @EntityGraph(attributePaths = "asset")
    List<SandboxMessage> findByOwnerIdOrderByIdDesc(Long ownerId, Pageable page);

    @EntityGraph(attributePaths = "asset")
    List<SandboxMessage> findByOwnerIdAndIdLessThan(Long ownerId, Long id);

    @EntityGraph(attributePaths = "asset")
    List<SandboxMessage> findByOwnerId(Long ownerId);
}
