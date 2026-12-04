package com.memocat.repository;

import com.memocat.domain.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByUsername(String username);

    /** The login's name as typed, whatever its capitals (« Anya », a phone's keyboard). */
    Optional<User> findByUsernameIgnoreCase(String username);

    boolean existsByUsername(String username);

    /** Account n°1, the first created: Ilya's (the security console is his alone). */
    Optional<User> findFirstByOrderByIdAsc();
}
