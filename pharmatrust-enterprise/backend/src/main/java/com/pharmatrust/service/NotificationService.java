package com.pharmatrust.service;

import com.pharmatrust.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

@Slf4j
@Service
@RequiredArgsConstructor
public class NotificationService {

    private final SimpMessagingTemplate ws;
    private final JavaMailSender mailSender;
    private final StringRedisTemplate redis;
    private final UserRepository userRepository;
    private final AuditService auditService;

    @Async
    public void sendToAll(String eventType, String title, String body, UUID relatedBatchId) {
        userRepository.findAll().forEach(user -> {
            if (!user.isActive()) return;
            sendToUser(user.getId(), user.getEmail(), user.getMspId(), eventType, title, body);
        });
    }

    @Async
    public void sendToOrg(String mspId, String eventType, String title, String body) {
        userRepository.findAll().stream()
                .filter(u -> u.isActive() && mspId.equals(u.getMspId()))
                .forEach(u -> sendToUser(u.getId(), u.getEmail(), u.getMspId(), eventType, title, body));
    }

    @Async
    public void sendToUser(UUID userId, String eventType, String title, String body) {
        userRepository.findById(userId).ifPresent(u ->
                sendToUser(userId, u.getEmail(), u.getMspId(), eventType, title, body));
    }

    private void sendToUser(UUID userId, String email, String mspId,
                             String eventType, String title, String body) {
        // Dedup check
        String dedupKey = "notif:dedup:" + userId + ":" + eventType;
        Boolean isNew = redis.opsForValue().setIfAbsent(dedupKey, "1", 5, TimeUnit.MINUTES);
        if (Boolean.FALSE.equals(isNew)) {
            log.debug("Notification deduplicated for user {}: {}", userId, eventType);
            return;
        }

        // 1. In-App via WebSocket
        try {
            if (mspId != null) {
                ws.convertAndSend("/topic/org/" + mspId, Map.of(
                        "type", eventType, "title", title, "body", body,
                        "timestamp", java.time.Instant.now().toString()));
            }
            ws.convertAndSendToUser(userId.toString(), "/queue/notifications",
                    Map.of("type", eventType, "title", title, "body", body));
        } catch (Exception e) {
            log.warn("WebSocket send failed for user {}: {}", userId, e.getMessage());
        }

        // 2. Email with retry
        sendEmailWithRetry(email, title, body, 0);
    }

    private void sendEmailWithRetry(String email, String subject, String body, int attempt) {
        try {
            SimpleMailMessage msg = new SimpleMailMessage();
            msg.setFrom("alerts@pharmatrust.com");
            msg.setTo(email);
            msg.setSubject(subject);
            msg.setText(body + "\n\n-- PharmaTrust Blockchain Network");
            mailSender.send(msg);
        } catch (Exception e) {
            if (attempt < 3) {
                long delay = attempt == 0 ? 30_000L : 120_000L;
                log.warn("Email attempt {} failed for {}, retrying in {}ms", attempt + 1, email, delay);
                try { Thread.sleep(delay); } catch (InterruptedException ie) { Thread.currentThread().interrupt(); }
                sendEmailWithRetry(email, subject, body, attempt + 1);
            } else {
                log.error("Email delivery failed after 3 attempts for {}: {}", email, e.getMessage());
                auditService.log(null, "SYSTEM", "EMAIL_FAILED", "EMAIL", email, "FAILED", null,
                        Map.of("subject", subject, "error", e.getMessage()));
            }
        }
    }
}
