package com.pharmatrust.scheduled;

import com.pharmatrust.model.Batch;
import com.pharmatrust.repository.BatchRepository;
import com.pharmatrust.service.NotificationService;
import com.pharmatrust.service.fabric.FabricGatewayService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.concurrent.TimeUnit;

@Slf4j
@Component
@RequiredArgsConstructor
public class ExpiryCheckerScheduler {

    private final BatchRepository batchRepository;
    private final FabricGatewayService fabricService;
    private final NotificationService notificationService;
    private final StringRedisTemplate redis;

    /** Daily at 08:00 UTC — warn batches expiring within 30 days */
    @Scheduled(cron = "0 0 8 * * *")
    @Transactional
    public void runExpiryCheck() {
        log.info("[ExpiryChecker] Running daily expiry check...");
        LocalDate target   = LocalDate.now().plusDays(30);
        Instant  yesterday = Instant.now().minusSeconds(86400);

        batchRepository.findExpiringBatches(target, yesterday).forEach(batch -> {
            String redisKey = "expiry:notified:" + batch.getId();
            Boolean isNew = redis.opsForValue().setIfAbsent(redisKey, "1", 86400, TimeUnit.SECONDS);
            if (Boolean.FALSE.equals(isNew)) return; // Already notified today

            try {
                fabricService.submitTransaction("markExpiryWarning", batch.getBatchNumber());
            } catch (Exception e) {
                log.warn("Blockchain markExpiryWarning failed for {}: {}", batch.getBatchNumber(), e.getMessage());
            }

            batch.setStatus(Batch.BatchStatus.EXPIRY_WARNING);
            batch.setExpiryNotifiedAt(Instant.now());
            batchRepository.save(batch);

            long daysLeft = LocalDate.now().until(batch.getExpiryDate()).getDays();
            String title = "⚠️ Expiry Warning: " + batch.getMedicineName();
            String body  = "Batch " + batch.getBatchNumber() + " expires in " + daysLeft + " days ("
                         + batch.getExpiryDate() + "). STOP SALE IMMEDIATELY.";

            notificationService.sendToOrg(batch.getCurrentOwnerMsp(), "EXPIRY_WARNING", title, body);
            log.info("[ExpiryChecker] Alert sent for batch: {} ({} days left)", batch.getBatchNumber(), daysLeft);
        });
    }

    /** Daily at 08:30 UTC — mark fully expired batches */
    @Scheduled(cron = "0 30 8 * * *")
    @Transactional
    public void markExpiredBatches() {
        batchRepository.findExpiredBatches().forEach(batch -> {
            try {
                fabricService.submitTransaction("markExpired", batch.getBatchNumber());
            } catch (Exception e) {
                log.warn("Blockchain markExpired failed for {}: {}", batch.getBatchNumber(), e.getMessage());
            }

            batch.setStatus(Batch.BatchStatus.EXPIRED);
            batchRepository.save(batch);

            notificationService.sendToOrg(batch.getCurrentOwnerMsp(), "BATCH_EXPIRED",
                    "❌ Medicine Expired: " + batch.getMedicineName(),
                    "Batch " + batch.getBatchNumber() + " has expired. Sale is now blocked.");
            log.info("[ExpiryChecker] Marked expired: {}", batch.getBatchNumber());
        });
    }
}
