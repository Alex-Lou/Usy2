package com.memocat.repository;

import com.memocat.domain.IpBan;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;

public interface IpBanRepository extends JpaRepository<IpBan, String> {

    @Modifying
    @Query("delete from IpBan b where b.until < :before")
    int deleteEndedBefore(@Param("before") Instant before);
}
