package com.pharmatrust.repository;

import com.pharmatrust.model.Complaint;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Repository
public interface ComplaintRepository extends JpaRepository<Complaint, UUID> {
    List<Complaint> findByBatchId(UUID batchId);
    List<Complaint> findByStatus(Complaint.ComplaintStatus status);

    long countByBatchIdAndStatus(UUID batchId, Complaint.ComplaintStatus status);

    @Query("SELECT c FROM Complaint c WHERE c.status IN ('OPEN','ACKNOWLEDGED') " +
           "AND c.severity IN ('CRITICAL','HIGH') AND c.autoEscalateAt < :now")
    List<Complaint> findOverdueEscalations(@Param("now") Instant now);

    @Query("SELECT COUNT(c) FROM Complaint c WHERE c.status = 'OPEN'")
    long countOpenComplaints();
}
