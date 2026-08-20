package com.pharmatrust.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "batches")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Batch {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "batch_number", nullable = false, unique = true, length = 100)
    private String batchNumber;

    @Column(name = "medicine_name", nullable = false, length = 200)
    private String medicineName;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String composition;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "manufacturer_id")
    private Organisation manufacturer;

    @Column(name = "manufacturing_date", nullable = false)
    private LocalDate manufacturingDate;

    @Column(name = "expiry_date", nullable = false)
    private LocalDate expiryDate;

    @Column(nullable = false)
    private Integer quantity;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private BatchStatus status = BatchStatus.MANUFACTURED;

    @Column(name = "blockchain_tx_hash", length = 128)
    private String blockchainTxHash;

    @Column(name = "current_owner_msp", length = 100)
    private String currentOwnerMsp;

    @Enumerated(EnumType.STRING)
    @Column(name = "inspection_status", nullable = false, length = 20)
    private InspectionStatus inspectionStatus = InspectionStatus.PENDING;

    @Column(name = "master_qr_generated", nullable = false)
    private boolean masterQrGenerated = false;

    @Column(name = "expiry_notified_at")
    private Instant expiryNotifiedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by")
    private User createdBy;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public enum BatchStatus {
        MANUFACTURED, IN_TRANSIT, RECEIVED, EXPIRY_WARNING, EXPIRED, FROZEN, RECALLED
    }

    public enum InspectionStatus {
        PENDING, APPROVED, REJECTED
    }

    public boolean isTransferBlocked() {
        return status == BatchStatus.EXPIRY_WARNING
            || status == BatchStatus.EXPIRED
            || status == BatchStatus.FROZEN
            || status == BatchStatus.RECALLED;
    }
}
