package com.pharmatrust.controller;

import com.pharmatrust.dto.qr.*;
import com.pharmatrust.model.User;
import com.pharmatrust.repository.UserRepository;
import com.pharmatrust.service.QrService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/qr")
@RequiredArgsConstructor
public class QrController {

    private final QrService qrService;
    private final UserRepository userRepository;

    @PostMapping("/generate-master")
    @PreAuthorize("hasRole('MANUFACTURER')")
    public ResponseEntity<MasterQrResponse> generateMaster(@RequestBody Map<String, String> body,
                                                             Authentication auth) throws Exception {
        UUID batchId = UUID.fromString(body.get("batchId"));
        User user = getUser(auth);
        return ResponseEntity.status(201).body(qrService.generateMaster(batchId, user));
    }

    @PostMapping("/split")
    @PreAuthorize("hasAnyRole('CF_AGENT','DISTRIBUTOR','MEDICAL_STORE')")
    public ResponseEntity<List<ChildQrResponse>> split(@Valid @RequestBody SplitQrRequest req,
                                                        Authentication auth) throws Exception {
        User user = getUser(auth);
        return ResponseEntity.ok(qrService.splitQr(req, user));
    }

    /** Public — no authentication required */
    @PostMapping("/scan")
    public ResponseEntity<ScanQrResponse> scan(@RequestBody Map<String, String> body) {
        String token   = body.get("token");
        String location = body.get("location");
        return ResponseEntity.ok(qrService.scan(token, location));
    }

    @GetMapping("/{token}/lineage")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<LineageNode>> lineage(@PathVariable String token) {
        return ResponseEntity.ok(qrService.getLineage(token));
    }

    private User getUser(Authentication auth) {
        UUID userId = (UUID) auth.getPrincipal();
        return userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
    }
}
