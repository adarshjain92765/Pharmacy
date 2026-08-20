package com.pharmatrust.service;

import com.pharmatrust.dto.batch.*;
import com.pharmatrust.model.*;
import com.pharmatrust.repository.*;
import com.pharmatrust.service.fabric.FabricGatewayService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class BatchService {

    private final BatchRepository batchRepository;
    private final OrganisationRepository orgRepository;
    private final AuditService auditService;
    private final FabricGatewayService fabricService;
    private final AIService aiService;

    @Transactional
    @PreAuthorize("hasRole('MANUFACTURER')")
    public BatchResponse registerBatch(RegisterBatchRequest req, User requestingUser) throws Exception {
        if (batchRepository.existsByBatchNumber(req.getBatchNumber())) {
            throw new IllegalArgumentException("Batch number already exists: " + req.getBatchNumber());
        }
        if (!req.getExpiryDate().isAfter(req.getManufacturingDate().plusDays(30))) {
            throw new IllegalArgumentException("Expiry date must be at least 30 days after manufacturing date");
        }

        // Submit to blockchain
        String txHash = fabricService.submitTransaction("registerBatch",
                req.getBatchNumber(),
                req.getMedicineName(),
                req.getComposition(),
                requestingUser.getName(),
                req.getManufacturingDate().toString(),
                req.getExpiryDate().toString(),
                String.valueOf(req.getQuantity()));

        Batch batch = Batch.builder()
                .batchNumber(req.getBatchNumber())
                .medicineName(req.getMedicineName())
                .composition(req.getComposition())
                .manufacturer(requestingUser.getOrganisation())
                .manufacturingDate(req.getManufacturingDate())
                .expiryDate(req.getExpiryDate())
                .quantity(req.getQuantity())
                .status(Batch.BatchStatus.MANUFACTURED)
                .blockchainTxHash(txHash)
                .currentOwnerMsp(requestingUser.getMspId())
                .createdBy(requestingUser)
                .build();

        batch = batchRepository.save(batch);

        auditService.log(requestingUser.getId(), requestingUser.getRole().name(),
                "BATCH_REGISTER", "BATCH", batch.getBatchNumber(), "SUCCESS", null, null);

        // Trigger AI recall evaluation async
        aiService.evaluateRecallTriggers(batch.getId());

        return toBatchResponse(batch, txHash);
    }

    public List<BatchResponse> getMyBatches(String mspId) {
        return batchRepository.findByCurrentOwnerMsp(mspId)
                .stream().map(b -> toBatchResponse(b, null)).toList();
    }

    public BatchResponse getBatch(String batchNumber) {
        Batch batch = batchRepository.findByBatchNumber(batchNumber)
                .orElseThrow(() -> new IllegalArgumentException("Batch not found: " + batchNumber));
        return toBatchResponse(batch, batch.getBlockchainTxHash());
    }

    @Transactional
    public BatchResponse transferBatch(TransferBatchRequest req, User requestingUser) throws Exception {
        Batch batch = batchRepository.findByBatchNumber(req.getBatchNumber())
                .orElseThrow(() -> new IllegalArgumentException("Batch not found"));

        if (batch.isTransferBlocked()) {
            throw new IllegalStateException("Transfer blocked — batch status: " + batch.getStatus());
        }
        if (!batch.getCurrentOwnerMsp().equals(requestingUser.getMspId())) {
            throw new IllegalStateException("You do not own this batch");
        }

        String txHash = fabricService.submitTransaction("transferBatch",
                req.getBatchNumber(), req.getToMsp(), req.getNote() != null ? req.getNote() : "");

        batch.setCurrentOwnerMsp(req.getToMsp());
        batch.setStatus(Batch.BatchStatus.IN_TRANSIT);
        batchRepository.save(batch);

        auditService.log(requestingUser.getId(), requestingUser.getRole().name(),
                "BATCH_TRANSFER", "BATCH", batch.getBatchNumber(), "SUCCESS", null,
                java.util.Map.of("toMsp", req.getToMsp()));

        return toBatchResponse(batch, txHash);
    }

    @Transactional
    public BatchResponse confirmReceipt(String batchNumber, User requestingUser) throws Exception {
        Batch batch = batchRepository.findByBatchNumber(batchNumber)
                .orElseThrow(() -> new IllegalArgumentException("Batch not found"));

        if (!batch.getCurrentOwnerMsp().equals(requestingUser.getMspId())) {
            throw new IllegalStateException("Batch not addressed to your organisation");
        }

        String txHash = fabricService.submitTransaction("confirmReceipt", batchNumber);
        batch.setStatus(Batch.BatchStatus.RECEIVED);
        batchRepository.save(batch);

        auditService.log(requestingUser.getId(), requestingUser.getRole().name(),
                "RECEIPT_CONFIRMED", "BATCH", batchNumber, "SUCCESS", null, null);

        return toBatchResponse(batch, txHash);
    }

    private BatchResponse toBatchResponse(Batch b, String txHash) {
        return BatchResponse.builder()
                .id(b.getId())
                .batchNumber(b.getBatchNumber())
                .medicineName(b.getMedicineName())
                .composition(b.getComposition())
                .manufacturingDate(b.getManufacturingDate())
                .expiryDate(b.getExpiryDate())
                .quantity(b.getQuantity())
                .status(b.getStatus().name())
                .currentOwnerMsp(b.getCurrentOwnerMsp())
                .blockchainTxHash(txHash != null ? txHash : b.getBlockchainTxHash())
                .masterQrGenerated(b.isMasterQrGenerated())
                .createdAt(b.getCreatedAt())
                .build();
    }
}
