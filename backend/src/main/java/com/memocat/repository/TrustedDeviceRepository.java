package com.memocat.repository;

import com.memocat.domain.TrustedDevice;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

public interface TrustedDeviceRepository extends JpaRepository<TrustedDevice, Long> {

    Optional<TrustedDevice> findBySecretHashAndUserId(String secretHash, Long userId);

    /** One of our trusted devices, whoever's (Thorns: ours always pass, even from a banned address). */
    boolean existsBySecretHash(String secretHash);

    List<TrustedDevice> findByUserIdOrderByLastSeenAtDesc(Long userId);

    /** Removes this device if it is one of this account's: 1, else 0. Its notifications go with it (on delete cascade). */
    @Modifying
    @Transactional
    @Query("delete from TrustedDevice d where d.id = :id and d.user.id = :userId")
    int removeOwned(@Param("id") long id, @Param("userId") long userId);
}
