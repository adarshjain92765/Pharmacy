package com.pharmatrust.controller;

import com.pharmatrust.dto.ai.AiAnalysisResponse;
import com.pharmatrust.model.User;
import com.pharmatrust.repository.UserRepository;
import com.pharmatrust.service.AIService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/ai")
@RequiredArgsConstructor
public class AIController {

    private final AIService aiService;
    private final UserRepository userRepository;

    @PostMapping("/analyze-composition")
    @PreAuthorize("hasAnyRole('MANUFACTURER','DRUG_INSPECTOR')")
    public ResponseEntity<AiAnalysisResponse> analyze(@RequestBody Map<String, String> body,
                                                       Authentication auth) {
        User user = getUser(auth);
        UUID batchId  = body.containsKey("batchId") ? UUID.fromString(body.get("batchId")) : null;
        String comp   = body.get("composition");
        String name   = body.get("medicineName");
        return ResponseEntity.ok(aiService.analyzeComposition(batchId, comp, name, user));
    }

    @PostMapping("/recall-recommendation")
    @PreAuthorize("hasAnyRole('DRUG_INSPECTOR','GOVERNMENT_ADMIN')")
    public ResponseEntity<Map<String, String>> recallEval(@RequestBody Map<String, String> body) {
        UUID batchId = UUID.fromString(body.get("batchId"));
        aiService.evaluateRecallTriggers(batchId);
        return ResponseEntity.ok(Map.of("status", "Recall evaluation triggered"));
    }

    private User getUser(Authentication auth) {
        UUID userId = (UUID) auth.getPrincipal();
        return userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
    }
}
