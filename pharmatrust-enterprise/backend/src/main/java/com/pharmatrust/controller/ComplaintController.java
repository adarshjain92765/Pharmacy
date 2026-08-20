package com.pharmatrust.controller;

import com.pharmatrust.dto.complaint.*;
import com.pharmatrust.model.User;
import com.pharmatrust.repository.UserRepository;
import com.pharmatrust.service.ComplaintService;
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
@RequestMapping("/complaints")
@RequiredArgsConstructor
public class ComplaintController {

    private final ComplaintService complaintService;
    private final UserRepository userRepository;

    @PostMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ComplaintResponse> submit(@Valid @RequestBody ComplaintRequest req,
                                                     Authentication auth) throws Exception {
        return ResponseEntity.status(201).body(complaintService.submitComplaint(req, getUser(auth)));
    }

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<ComplaintResponse>> list() {
        return ResponseEntity.ok(complaintService.listAll());
    }

    @PutMapping("/{id}/acknowledge")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ComplaintResponse> acknowledge(@PathVariable UUID id, Authentication auth) {
        return ResponseEntity.ok(complaintService.acknowledge(id, getUser(auth)));
    }

    @PutMapping("/{id}/resolve")
    @PreAuthorize("hasAnyRole('DRUG_INSPECTOR','GOVERNMENT_ADMIN')")
    public ResponseEntity<ComplaintResponse> resolve(@PathVariable UUID id,
                                                      @RequestBody Map<String, String> body,
                                                      Authentication auth) throws Exception {
        return ResponseEntity.ok(complaintService.resolve(id, body.get("note"), getUser(auth)));
    }

    private User getUser(Authentication auth) {
        UUID userId = (UUID) auth.getPrincipal();
        return userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
    }
}
