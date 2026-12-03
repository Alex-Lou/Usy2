package com.memocat.repository;

import com.memocat.domain.LoginEvent;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface LoginEventRepository extends JpaRepository<LoginEvent, Long> {

    Optional<LoginEvent> findFirstByUsernameKeyAndKindInOrderByAtDesc(String usernameKey, Collection<LoginEvent.Kind> kinds);

    long countByUsernameKeyAndKindInAndAtAfter(String usernameKey, Collection<LoginEvent.Kind> kinds, Instant after);

    Optional<LoginEvent> findFirstByUsernameKeyAndKindInAndAtAfterOrderByAtDesc(String usernameKey,
                                                                                Collection<LoginEvent.Kind> kinds,
                                                                                Instant after);

    long countByIpAndKindInAndAtAfter(String ip, Collection<LoginEvent.Kind> kinds, Instant after);

    boolean existsByIpAndKindAndAtAfter(String ip, LoginEvent.Kind kind, Instant after);

    // The security console (guard/SecurityConsoleService).

    List<LoginEvent> findByIdLessThanOrderByIdDesc(long before, Pageable page);

    List<LoginEvent> findByIdLessThanAndKindInOrderByIdDesc(long before, Collection<LoginEvent.Kind> kinds, Pageable page);

    @Query("select e.kind, count(e) from LoginEvent e where e.at > :after group by e.kind")
    List<Object[]> countKindsSince(@Param("after") Instant after);

    @Query("select distinct e.usernameKey from LoginEvent e where e.kind in :kinds and e.at > :after and e.usernameKey is not null")
    List<String> namesSince(@Param("kinds") Collection<LoginEvent.Kind> kinds, @Param("after") Instant after);

    Optional<LoginEvent> findFirstByOrderByIdDesc();

    List<LoginEvent> findByAtAfterOrderByIdAsc(Instant after, Pageable page);

    Optional<LoginEvent> findFirstByKindInAndAtAfterOrderByIdDesc(Collection<LoginEvent.Kind> kinds, Instant after);

    @Modifying
    @Query("delete from LoginEvent e where e.at < :before")
    int deleteOlderThan(@Param("before") Instant before);
}
