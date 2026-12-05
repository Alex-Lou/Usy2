package com.memocat.repository;

import com.memocat.domain.KaomojiOurs;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface KaomojiOursRepository extends JpaRepository<KaomojiOurs, Long> {

    /** Newest first, with who made each. */
    @EntityGraph(attributePaths = "createdBy")
    List<KaomojiOurs> findAllByOrderByCreatedAtDescIdDesc();

    boolean existsByKaomoji(String kaomoji);
}
