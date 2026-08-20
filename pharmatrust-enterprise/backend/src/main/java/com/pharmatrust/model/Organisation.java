package com.pharmatrust.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "organisations")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Organisation {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, length = 200)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private OrgType type;

    @Column(name = "msp_id", nullable = false, unique = true, length = 100)
    private String mspId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private OrgStatus status = OrgStatus.PENDING;

    @Column(length = 100)
    private String region;

    private String address;

    @Column(name = "license_no", length = 100)
    private String licenseNo;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public enum OrgType {
        MANUFACTURER, CF_AGENT, DISTRIBUTOR, MEDICAL_STORE, GOVERNMENT, INSPECTOR_BODY
    }

    public enum OrgStatus {
        PENDING, ACTIVE, SUSPENDED
    }
}
