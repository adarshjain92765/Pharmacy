package com.pharmatrust.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuditService {

    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;

    @Async
    public void log(UUID actorId, String actorRole, String operation,
                    String resourceType, String resourceId,
                    String outcome, String ipAddress, Map<String, Object> details) {
        try {
            String detailsJson = details != null ? objectMapper.writeValueAsString(details) : null;
            jdbc.update("""
                INSERT INTO audit_log (actor_id, actor_role, operation, resource_type, resource_id,
                                       outcome, ip_address, details, created_at)
                VALUES (?::uuid, ?, ?, ?, ?, ?, ?::inet, ?::jsonb, now())
                """,
                actorId != null ? actorId.toString() : null,
                actorRole, operation, resourceType, resourceId,
                outcome, ipAddress, detailsJson);
        } catch (Exception e) {
            log.error("Audit log write failed: {}", e.getMessage());
        }
    }
}
