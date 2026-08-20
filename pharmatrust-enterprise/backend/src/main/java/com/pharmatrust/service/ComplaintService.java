package com.pharmatrust.service;

import com.pharmatrust.dto.complaint.ComplaintRequest;
import com.pharmatrust.dto.complaint.ComplaintResponse;
import com.pharmatrust.model.*;
import com.pharmatrust.repository.*;
import com.pharmatrust.service.fabric.FabricGatewayService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class ComplaintService {

    private final ComplaintRepository complaintRepository;
    private final BatchRepository batchRepository;
    private final UserRepository userRepository;
    private final FabricGatewayService fabricService;
    private final NotificationService notificationService;
    private final AuditService auditService;

    @Transactional
    public ComplaintResponse submitComplaint(ComplaintRequest req, User raisedBy) throws Exception {
        Batch batch = batchRepository.findById(req.getBatchId())
                .orElseThrow(() -> new IllegalArgumentException("Batch not found: " + req.getBatchId()));

        Complaint complaint = Complaint.builder()
                .batch(batch)
                .raisedBy(raisedBy)
                .complaintType(req.getComplaintType())
                .severity(req.getSeverity())
                .description(req.getDescription())
                .status(Complaint.ComplaintStatus.OPEN)
                .build();

        // Auto-escalate timestamp for HIGH/CRITICAL
        if (req.getSeverity() == Complaint.Severity.HIGH || req.getSeverity() == Complaint.Severity.CRITICAL) {
            complaint.setAutoEscalateAt(Instant.now().plusSeconds(86400)); // 24h
        }

        complaint = complaintRepository.save(complaint);

        // Blockchain alert
        try {
            String txHash = fabricService.submitTransaction("raiseAlert",
                    batch.getBatchNumber(),
                    req.getComplaintType().name(),
                    req.getDescription(),
                    req.getSeverity().name());
            complaint.setBlockchainAlertId(txHash);
            complaintRepository.save(complaint);
        } catch (Exception e) {
            log.warn("Blockchain alert registration failed: {}", e.getMessage());
        }

        // Block batch on RECALL + CRITICAL
        if (req.getComplaintType() == Complaint.ComplaintType.RECALL
                && req.getSeverity() == Complaint.Severity.CRITICAL) {
            batch.setStatus(Batch.BatchStatus.RECALLED);
            batchRepository.save(batch);
            try { fabricService.submitTransaction("recallBatch", batch.getBatchNumber()); }
            catch (Exception e) { log.warn("Blockchain recall failed: {}", e.getMessage()); }
        }

        // Notify all participants
        String title = "🚨 " + req.getSeverity() + " Alert: " + req.getComplaintType();
        String body  = "Batch: " + batch.getBatchNumber() + " (" + batch.getMedicineName() + ")\n"
                     + "Raised by: " + raisedBy.getName() + " (" + raisedBy.getMspId() + ")\n"
                     + "Details: " + req.getDescription();
        notificationService.sendToAll("COMPLAINT_RAISED", title, body, batch.getId());

        auditService.log(raisedBy.getId(), raisedBy.getRole().name(), "COMPLAINT_SUBMITTED",
                "COMPLAINT", complaint.getId().toString(), "SUCCESS", null, null);

        return toResponse(complaint);
    }

    @Transactional
    public void createSystemComplaint(UUID batchId, Complaint.ComplaintType type,
                                      Complaint.Severity severity, String desc) {
        Batch batch = batchRepository.findById(batchId).orElse(null);
        if (batch == null) return;

        Complaint complaint = Complaint.builder()
                .batch(batch)
                .complaintType(type)
                .severity(severity)
                .description(desc)
                .status(Complaint.ComplaintStatus.OPEN)
                .build();
        complaintRepository.save(complaint);

        notificationService.sendToAll("SYSTEM_ALERT",
                "⚠️ System Alert: " + type.name(),
                "Batch " + batch.getBatchNumber() + ": " + desc,
                batchId);
    }

    @Transactional
    public ComplaintResponse acknowledge(UUID complaintId, User user) {
        Complaint complaint = getOrThrow(complaintId);
        complaint.setStatus(Complaint.ComplaintStatus.ACKNOWLEDGED);
        complaint.setAcknowledgedBy(user);
        complaint.setAcknowledgedAt(Instant.now());
        return toResponse(complaintRepository.save(complaint));
    }

    @Transactional
    public ComplaintResponse resolve(UUID complaintId, String note, User user) throws Exception {
        Complaint complaint = getOrThrow(complaintId);
        complaint.setStatus(Complaint.ComplaintStatus.RESOLVED);
        complaint.setResolvedBy(user);
        complaint.setResolvedAt(Instant.now());
        complaint.setResolutionNote(note);

        try {
            fabricService.submitTransaction("resolveAlert",
                    complaint.getBatch().getBatchNumber(),
                    complaint.getId().toString(), note);
        } catch (Exception e) {
            log.warn("Blockchain resolve failed: {}", e.getMessage());
        }

        return toResponse(complaintRepository.save(complaint));
    }

    public List<ComplaintResponse> listAll() {
        return complaintRepository.findAll().stream().map(this::toResponse).toList();
    }

    public List<ComplaintResponse> listByBatch(UUID batchId) {
        return complaintRepository.findByBatchId(batchId).stream().map(this::toResponse).toList();
    }

    @Scheduled(fixedDelay = 3_600_000) // every hour
    @Transactional
    public void escalateOverdue() {
        List<Complaint> overdue = complaintRepository.findOverdueEscalations(Instant.now());
        if (overdue.isEmpty()) return;

        overdue.forEach(c -> {
            c.setStatus(Complaint.ComplaintStatus.ESCALATED);
            c.setEscalatedAt(Instant.now());
            complaintRepository.save(c);
        });

        // Notify Government Admin users
        userRepository.findAll().stream()
                .filter(u -> u.isActive() && u.getRole() == User.Role.GOVERNMENT_ADMIN)
                .forEach(admin ->
                        notificationService.sendToUser(admin.getId(), "COMPLAINT_ESCALATED",
                                "⚠️ Complaints Auto-Escalated",
                                overdue.size() + " unacknowledged complaints escalated to Government Admin"));
    }

    private Complaint getOrThrow(UUID id) {
        return complaintRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Complaint not found: " + id));
    }

    private ComplaintResponse toResponse(Complaint c) {
        return ComplaintResponse.builder()
                .id(c.getId())
                .batchId(c.getBatch() != null ? c.getBatch().getId() : null)
                .batchNumber(c.getBatch() != null ? c.getBatch().getBatchNumber() : null)
                .complaintType(c.getComplaintType().name())
                .severity(c.getSeverity().name())
                .description(c.getDescription())
                .status(c.getStatus().name())
                .raisedByName(c.getRaisedBy() != null ? c.getRaisedBy().getName() : "System")
                .createdAt(c.getCreatedAt())
                .acknowledgedAt(c.getAcknowledgedAt())
                .resolvedAt(c.getResolvedAt())
                .blockchainAlertId(c.getBlockchainAlertId())
                .build();
    }
}
