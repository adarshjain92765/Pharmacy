package com.pharmatrust.dto.complaint;

import lombok.*;

import java.time.Instant;
import java.util.UUID;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class ComplaintResponse {
    private UUID id;
    private UUID batchId;
    private String batchNumber;
    private String complaintType;
    private String severity;
    private String description;
    private String status;
    private String raisedByName;
    private Instant createdAt;
    private Instant acknowledgedAt;
    private Instant resolvedAt;
    private String blockchainAlertId;
}
