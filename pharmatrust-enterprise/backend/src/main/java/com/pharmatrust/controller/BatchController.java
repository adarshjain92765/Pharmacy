package com.pharmatrust.controller;

import com.pharmatrust.dto.batch.*;
import com.pharmatrust.model.User;
import com.pharmatrust.repository.UserRepository;
import com.pharmatrust.service.BatchService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/batches")
@RequiredArgsConstructor
public class BatchController {

    private final BatchService batchService;
    private final UserRepository userRepository;

    @PostMapping
    @PreAuthorize("hasRole('MANUFACTURER')")
    public ResponseEntity<BatchResponse> registerBatch(@Valid @RequestBody RegisterBatchRequest req,
                                                        Authentication auth) throws Exception {
        User user = getUser(auth);
        return ResponseEntity.status(201).body(batchService.registerBatch(req, user));
    }

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<BatchResponse>> getMyBatches(Authentication auth) {
        User user = getUser(auth);
        return ResponseEntity.ok(batchService.getMyBatches(user.getMspId()));
    }

    @GetMapping("/{batchNumber}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<BatchResponse> getBatch(@PathVariable String batchNumber) {
        return ResponseEntity.ok(batchService.getBatch(batchNumber));
    }

    @PostMapping("/{batchNumber}/transfer")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<BatchResponse> transfer(@PathVariable String batchNumber,
                                                   @Valid @RequestBody TransferBatchRequest req,
                                                   Authentication auth) throws Exception {
        req.setBatchNumber(batchNumber);
        return ResponseEntity.ok(batchService.transferBatch(req, getUser(auth)));
    }

    @PostMapping("/{batchNumber}/confirm-receipt")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<BatchResponse> confirmReceipt(@PathVariable String batchNumber,
                                                         Authentication auth) throws Exception {
        return ResponseEntity.ok(batchService.confirmReceipt(batchNumber, getUser(auth)));
    }

    private User getUser(Authentication auth) {
        UUID userId = (UUID) auth.getPrincipal();
        return userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
    }
}
