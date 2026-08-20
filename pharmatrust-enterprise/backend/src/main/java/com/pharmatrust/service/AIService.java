package com.pharmatrust.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pharmatrust.dto.ai.AiAnalysisResponse;
import com.pharmatrust.model.*;
import com.pharmatrust.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.time.Instant;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class AIService {

    @Value("${app.openai.api-key:}")
    private String openAiKey;

    @Value("${app.openai.model:gpt-4o-mini}")
    private String openAiModel;

    private final BatchRepository batchRepository;
    private final ComplaintRepository complaintRepository;
    private final NotificationService notificationService;
    private final UserRepository userRepository;
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final RestTemplate restTemplate = new RestTemplate();

    public AiAnalysisResponse analyzeComposition(UUID batchId, String composition,
                                                   String medicineName, User requestingUser) {
        if (openAiKey == null || openAiKey.isBlank()) {
            log.warn("OpenAI API key not configured — returning fallback analysis");
            return fallbackAnalysis(batchId, composition);
        }

        try {
            String prompt = buildCompositionPrompt(medicineName, composition);
            String rawResponse = callOpenAI(prompt);
            AiAnalysisResponse result = parseAiResponse(batchId, rawResponse);
            persistAnalysis(batchId, composition, result, requestingUser, rawResponse);
            return result;
        } catch (Exception e) {
            log.error("AI analysis failed: {}", e.getMessage());
            return fallbackAnalysis(batchId, composition);
        }
    }

    @Async
    public void evaluateRecallTriggers(UUID batchId) {
        try {
            Batch batch = batchRepository.findById(batchId).orElse(null);
            if (batch == null) return;

            List<String> triggers = new ArrayList<>();

            // Trigger 1: CRITICAL AI risk
            boolean hasCriticalRisk = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM ai_analyses WHERE batch_id = ?::uuid AND risk_level = 'CRITICAL'",
                    Long.class, batchId.toString()) > 0;
            if (hasCriticalRisk) triggers.add("CRITICAL composition risk detected by AI");

            // Trigger 2: Expired and still in active supply
            if (batch.getExpiryDate().isBefore(java.time.LocalDate.now()) &&
                    batch.getStatus() != Batch.BatchStatus.EXPIRED &&
                    batch.getStatus() != Batch.BatchStatus.RECALLED) {
                triggers.add("Batch is expired but still in active supply chain");
            }

            // Trigger 3: 3+ open complaints
            long openComplaints = complaintRepository.countByBatchIdAndStatus(
                    batchId, Complaint.ComplaintStatus.OPEN);
            if (openComplaints >= 3) {
                triggers.add(openComplaints + " open complaints on this batch");
            }

            if (triggers.isEmpty()) return;

            String recallReason = String.join("; ", triggers);
            log.warn("[AI Recall] Triggered for batch {}: {}", batch.getBatchNumber(), recallReason);

            // Notify Government Admins
            String title = "🔴 AI Recall Recommendation: " + batch.getMedicineName();
            String body  = "Batch: " + batch.getBatchNumber() + "\nTriggers: " + recallReason
                         + "\nRecommended Action: Immediate recall and distribution stop";

            userRepository.findAll().stream()
                    .filter(u -> u.isActive() &&
                            (u.getRole() == User.Role.GOVERNMENT_ADMIN || u.getRole() == User.Role.DRUG_INSPECTOR))
                    .forEach(u -> notificationService.sendToUser(u.getId(), "RECALL_RECOMMENDATION", title, body));

        } catch (Exception e) {
            log.error("Recall trigger evaluation failed: {}", e.getMessage());
        }
    }

    private String callOpenAI(String prompt) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setBearerAuth(openAiKey);

        Map<String, Object> body = Map.of(
                "model", openAiModel,
                "messages", List.of(Map.of("role", "user", "content", prompt)),
                "temperature", 0.2,
                "response_format", Map.of("type", "json_object"));

        HttpEntity<Map<String, Object>> entity = new HttpEntity<>(body, headers);
        ResponseEntity<String> response = restTemplate.postForEntity(
                "https://api.openai.com/v1/chat/completions", entity, String.class);

        try {
            JsonNode root = mapper.readTree(response.getBody());
            return root.path("choices").get(0).path("message").path("content").asText();
        } catch (Exception e) {
            throw new RuntimeException("Failed to parse OpenAI response: " + e.getMessage());
        }
    }

    private String buildCompositionPrompt(String medicineName, String composition) {
        return """
                You are a pharmaceutical safety expert. Analyze this medicine composition and respond ONLY in valid JSON.
                
                Medicine: %s
                Composition: %s
                
                Respond with this exact JSON structure:
                {
                  "riskLevel": "LOW|MEDIUM|HIGH|CRITICAL",
                  "ingredientList": ["ingredient 1 (percentage)", "ingredient 2 (percentage)"],
                  "concerns": ["concern 1", "concern 2"],
                  "interactions": ["interaction 1"],
                  "healthExplanation": "Plain language explanation of safety",
                  "recommendation": "What action should be taken",
                  "recallRecommended": false,
                  "recallReason": null
                }
                
                Flag CRITICAL if any ingredient exceeds therapeutic dose by >20%% or is a known toxic substance.
                """.formatted(medicineName, composition);
    }

    private AiAnalysisResponse parseAiResponse(UUID batchId, String raw) throws Exception {
        JsonNode node = mapper.readTree(raw);
        List<String> ingredients = new ArrayList<>();
        List<String> concerns    = new ArrayList<>();
        List<String> interactions = new ArrayList<>();
        node.path("ingredientList").forEach(n -> ingredients.add(n.asText()));
        node.path("concerns").forEach(n -> concerns.add(n.asText()));
        node.path("interactions").forEach(n -> interactions.add(n.asText()));

        return AiAnalysisResponse.builder()
                .batchId(batchId)
                .riskLevel(node.path("riskLevel").asText("LOW"))
                .ingredientList(ingredients)
                .concerns(concerns)
                .interactions(interactions)
                .healthExplanation(node.path("healthExplanation").asText())
                .recommendation(node.path("recommendation").asText())
                .recallRecommended(node.path("recallRecommended").asBoolean(false))
                .recallReason(node.path("recallReason").isNull() ? null : node.path("recallReason").asText())
                .createdAt(Instant.now())
                .build();
    }

    private AiAnalysisResponse fallbackAnalysis(UUID batchId, String composition) {
        return AiAnalysisResponse.builder()
                .batchId(batchId)
                .riskLevel("LOW")
                .ingredientList(List.of(composition))
                .concerns(List.of())
                .interactions(List.of())
                .healthExplanation("AI analysis unavailable — manual review required")
                .recommendation("Please review composition manually before proceeding")
                .recallRecommended(false)
                .createdAt(Instant.now())
                .build();
    }

    private void persistAnalysis(UUID batchId, String composition, AiAnalysisResponse result,
                                  User requestedBy, String rawResponse) {
        try {
            jdbc.update("""
                INSERT INTO ai_analyses (batch_id, requested_by, composition, risk_level,
                    ingredient_list, concerns, interactions, health_explanation,
                    recommendation, recall_recommended, recall_reason, raw_response, created_at)
                VALUES (?::uuid, ?::uuid, ?, ?, ?::jsonb, ?::jsonb, ?::jsonb, ?, ?, ?, ?, ?, now())
                """,
                    batchId.toString(),
                    requestedBy != null ? requestedBy.getId().toString() : null,
                    composition,
                    result.getRiskLevel(),
                    mapper.writeValueAsString(result.getIngredientList()),
                    mapper.writeValueAsString(result.getConcerns()),
                    mapper.writeValueAsString(result.getInteractions()),
                    result.getHealthExplanation(),
                    result.getRecommendation(),
                    result.isRecallRecommended(),
                    result.getRecallReason(),
                    rawResponse);
        } catch (Exception e) {
            log.error("Failed to persist AI analysis: {}", e.getMessage());
        }
    }
}
