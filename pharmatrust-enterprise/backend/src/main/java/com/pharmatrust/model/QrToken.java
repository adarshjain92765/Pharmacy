package com.pharmatrust.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "qr_tokens")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class QrToken {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, unique = true, length = 256)
    private String token;

    @Enumerated(EnumType.STRING)
    @Column(name = "token_type", nullable = false, length = 10)
    private TokenType tokenType;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "batch_id", nullable = false)
    private Batch batch;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "parent_token_id")
    private QrToken parentToken;

    @Column(nullable = false)
    private Integer quantity;

    @Column(name = "remaining_qty", nullable = false)
    private Integer remainingQty;

    @Column(name = "is_used", nullable = false)
    private boolean used = false;

    @Column(name = "hmac_signature", nullable = false, length = 256)
    private String hmacSignature;

    @Column(name = "blockchain_key", length = 200)
    private String blockchainKey;

    @Column(name = "owner_msp", length = 100)
    private String ownerMsp;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by")
    private User createdBy;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "scanned_at")
    private Instant scannedAt;

    @Column(name = "scan_location", length = 200)
    private String scanLocation;

    public enum TokenType {
        MASTER, CHILD
    }
}
