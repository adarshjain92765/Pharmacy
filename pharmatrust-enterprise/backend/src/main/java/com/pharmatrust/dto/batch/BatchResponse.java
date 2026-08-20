package com.pharmatrust.dto.batch;

import lombok.*;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class BatchResponse {
    private UUID id;
    private String batchNumber;
    private String medicineName;
    private String composition;
    private LocalDate manufacturingDate;
    private LocalDate expiryDate;
    private int quantity;
    private String status;
    private String currentOwnerMsp;
    private String blockchainTxHash;
    private boolean masterQrGenerated;
    private Instant createdAt;
}
