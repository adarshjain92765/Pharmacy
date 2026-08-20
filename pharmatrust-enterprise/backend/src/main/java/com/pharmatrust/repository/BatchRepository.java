package com.pharmatrust.repository;

import com.pharmatrust.model.Batch;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface BatchRepository extends JpaRepository<Batch, UUID> {
    Optional<Batch> findByBatchNumber(String batchNumber);
    boolean existsByBatchNumber(String batchNumber);
    List<Batch> findByCurrentOwnerMsp(String mspId);
    List<Batch> findByStatus(Batch.BatchStatus status);

    @Query("SELECT b FROM Batch b WHERE b.expiryDate <= :targetDate " +
           "AND b.status NOT IN ('EXPIRED','RECALLED','FROZEN') " +
           "AND (b.expiryNotifiedAt IS NULL OR b.expiryNotifiedAt < :yesterday)")
    List<Batch> findExpiringBatches(@Param("targetDate") LocalDate targetDate,
                                    @Param("yesterday") java.time.Instant yesterday);

    @Query("SELECT b FROM Batch b WHERE b.expiryDate <= CURRENT_DATE " +
           "AND b.status NOT IN ('EXPIRED','RECALLED')")
    List<Batch> findExpiredBatches();

    @Query("SELECT COUNT(b) FROM Batch b WHERE b.status = :status")
    long countByStatus(@Param("status") Batch.BatchStatus status);
}
