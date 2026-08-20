package com.pharmatrust.dto.qr;

import lombok.*;

import java.time.Instant;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class LineageNode {
    private String token;
    private String tokenType;
    private int quantity;
    private String ownerMsp;
    private Instant createdAt;
    private String blockchainKey;
    private String batchNumber;
}
