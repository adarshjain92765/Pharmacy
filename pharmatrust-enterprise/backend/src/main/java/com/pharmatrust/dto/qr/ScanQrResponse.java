package com.pharmatrust.dto.qr;

import lombok.*;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class ScanQrResponse {
    private boolean authentic;
    private String result;         // GENUINE | COUNTERFEIT_DETECTED | RECALLED | EXPIRED | INVALID
    private String message;
    private Instant firstScannedAt;
    private BatchSummary batch;
    private List<LineageNode> lineage;
    private String aiSummary;

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class BatchSummary {
        private String batchNumber;
        private String medicineName;
        private String composition;
        private LocalDate manufacturingDate;
        private LocalDate expiryDate;
        private String status;
        private String manufacturer;
    }
}
