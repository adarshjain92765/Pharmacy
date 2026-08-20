package com.pharmatrust.dto.ai;

import lombok.*;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class AiAnalysisResponse {
    private UUID batchId;
    private String riskLevel;
    private List<String> ingredientList;
    private List<String> concerns;
    private List<String> interactions;
    private String healthExplanation;
    private String recommendation;
    private boolean recallRecommended;
    private String recallReason;
    private Instant createdAt;
}
