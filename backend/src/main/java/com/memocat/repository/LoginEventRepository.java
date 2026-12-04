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

    boolean existsByUsernameKeyAndKind(String usernameKey, LoginEvent.Kind kind);

    // The security console (guard/SecurityConsoleService).

    List<LoginEvent> findByIdLessThanOrderByIdDesc(long before, Pageable page);

    List<LoginEvent> findByIdLessThanAndKindInOrderByIdDesc(long before, Collection<LoginEvent.Kind> kinds, Pageable page);

    @Query("select e.kind, count(e) from LoginEvent e where e.at > :after group by e.kind")
    List<Object[]> countKindsSince(@Param("after") Instant after);

    @Query("select distinct e.usernameKey from LoginEvent e where e.kind in :kinds and e.at > :after and e.usernameKey is not null")
    List<String> namesSince(@Param("kinds") Collection<LoginEvent.Kind> kinds, @Param("after") Instant after);

    Optional<LoginEvent> findFirstByOrderByIdDesc();

    List<LoginEvent> findByAtAfterOrderByIdDesc(Instant after, Pageable page);

    /** The addresses an account came in from, between two instants (« a country never seen » : guard/GeoIp). */
    @Query("select distinct e.ip from LoginEvent e where e.usernameKey = :name and e.kind = :kind and e.at > :after"
            + " and e.at < :before and e.ip is not null")
    List<String> ipsBetween(@Param("name") String name, @Param("kind") LoginEvent.Kind kind,
                            @Param("after") Instant after, @Param("before") Instant before, Pageable page);

    Optional<LoginEvent> findFirstByKindInAndAtAfterOrderByIdDesc(Collection<LoginEvent.Kind> kinds, Instant after);

    @Modifying
    @Query("delete from LoginEvent e where e.at < :before")
    int deleteOlderThan(@Param("before") Instant before);
}
