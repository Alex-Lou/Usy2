package com.memocat.repository;

import com.memocat.domain.AppDevice;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AppDeviceRepository extends JpaRepository<AppDevice, Long> {

    Optional<AppDevice> findByFcmToken(String fcmToken);

    List<AppDevice> findByUserIdOrderByCreatedAtAsc(Long userId);
}
