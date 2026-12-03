package com.memocat.repository;

import com.memocat.domain.LoginEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.Optional;

public interface LoginEventRepository extends JpaRepository<LoginEvent, Long> {

    Optional<LoginEvent> findFirstByUsernameKeyAndKindInOrderByAtDesc(String usernameKey, Collection<LoginEvent.Kind> kinds);

    long countByUsernameKeyAndKindInAndAtAfter(String usernameKey, Collection<LoginEvent.Kind> kinds, Instant after);

    Optional<LoginEvent> findFirstByUsernameKeyAndKindInAndAtAfterOrderByAtDesc(String usernameKey,
                                                                                Collection<LoginEvent.Kind> kinds,
                                                                                Instant after);

    long countByIpAndKindInAndAtAfter(String ip, Collection<LoginEvent.Kind> kinds, Instant after);

    @Modifying
    @Query("delete from LoginEvent e where e.at < :before")
    int deleteOlderThan(@Param("before") Instant before);
}
