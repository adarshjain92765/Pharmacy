package com.pharmatrust.service;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.client.j2se.MatrixToImageWriter;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;
import com.pharmatrust.dto.qr.*;
import com.pharmatrust.model.*;
import com.pharmatrust.repository.*;
import com.pharmatrust.service.fabric.FabricGatewayService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.TimeUnit;

@Slf4j
@Service
@RequiredArgsConstructor
public class QrService {

    private final QrTokenRepository qrTokenRepository;
    private final BatchRepository batchRepository;
    private final FabricGatewayService fabricService;
    private final NotificationService notificationService;
    private final ComplaintService complaintService;
    private final AuditService auditService;
    private final StringRedisTemplate redis;

    @Value("${app.qr.hmac-secret:default-dev-secret-change-in-prod}")
    private String hmacSecret;

    // ─── MASTER QR ───────────────────────────────────────────────────

    @Transactional
    public MasterQrResponse generateMaster(UUID batchId, User requestingUser) throws Exception {
        Batch batch = batchRepository.findById(batchId)
                .orElseThrow(() -> new IllegalArgumentException("Batch not found: " + batchId));

        if (batch.isMasterQrGenerated()) {
            throw new IllegalStateException("Master QR already generated for batch: " + batch.getBatchNumber());
        }

        if (!batch.getCurrentOwnerMsp().equals(requestingUser.getMspId())) {
            throw new IllegalStateException("Only current batch owner can generate QR");
        }

        // Generate HMAC-SHA256 token
        String nonce = UUID.randomUUID().toString().replace("-", "");
        String ts    = String.valueOf(Instant.now().getEpochSecond());
        String payload = batch.getBatchNumber() + ":MASTER:null:" + batch.getQuantity() + ":" + ts + ":" + nonce;
        String token    = "qrt_" + hmacHex(payload);
        String hmacSig  = hmacHex(token + ":" + batch.getBatchNumber());

        // Register on blockchain
        String txHash = fabricService.submitTransaction("registerQR",
                batch.getBatchNumber(), token, "MASTER",
                String.valueOf(batch.getQuantity()), hmacSig);

        // Persist to PostgreSQL
        QrToken qrToken = QrToken.builder()
                .token(token)
                .tokenType(QrToken.TokenType.MASTER)
                .batch(batch)
                .parentToken(null)
                .quantity(batch.getQuantity())
                .remainingQty(batch.getQuantity())
                .used(false)
                .hmacSignature(hmacSig)
                .blockchainKey("QR-" + token)
                .ownerMsp(requestingUser.getMspId())
                .createdBy(requestingUser)
                .build();
        qrTokenRepository.save(qrToken);

        batch.setMasterQrGenerated(true);
        batchRepository.save(batch);

        // Generate QR image
        String qrContent = objectToJson(Map.of(
                "token", token,
                "batch", batch.getBatchNumber(),
                "system", "PharmaTrust",
                "generated", ts
        ));
        String qrImageBase64 = generateQrImageBase64(qrContent);

        auditService.log(requestingUser.getId(), requestingUser.getRole().name(),
                "MASTER_QR_GENERATED", "QR_TOKEN", token, "SUCCESS", null,
                Map.of("batchNumber", batch.getBatchNumber()));

        return new MasterQrResponse(token, batch.getBatchNumber(), qrImageBase64, txHash);
    }

    // ─── QR SPLIT ────────────────────────────────────────────────────

    @Transactional
    public List<ChildQrResponse> splitQr(SplitQrRequest req, User requestingUser) throws Exception {
        QrToken parent = qrTokenRepository.findByToken(req.getParentToken())
                .orElseThrow(() -> new IllegalArgumentException("Parent QR not found"));

        // Validations
        if (!parent.getOwnerMsp().equals(requestingUser.getMspId())) {
            throw new IllegalStateException("You do not own this QR token");
        }
        if (parent.getRemainingQty() == 0) {
            throw new IllegalStateException("Parent QR has no remaining quantity to split");
        }
        int totalSplit = req.getSplits().stream().mapToInt(SplitQrRequest.Split::getQuantity).sum();
        if (totalSplit != parent.getRemainingQty()) {
            throw new IllegalArgumentException(
                    "Split quantities (" + totalSplit + ") must equal parent remaining qty (" + parent.getRemainingQty() + ")");
        }

        List<ChildQrResponse> results = new ArrayList<>();
        List<String> childTokens = new ArrayList<>();
        List<Integer> quantities = new ArrayList<>();

        String ts = String.valueOf(Instant.now().getEpochSecond());

        for (SplitQrRequest.Split split : req.getSplits()) {
            String nonce   = UUID.randomUUID().toString().replace("-", "");
            String payload = parent.getBatch().getBatchNumber() + ":CHILD:" + req.getParentToken()
                           + ":" + split.getQuantity() + ":" + ts + ":" + nonce;
            String childToken = "qrt_" + hmacHex(payload);
            String hmacSig    = hmacHex(childToken + ":" + parent.getBatch().getBatchNumber());

            childTokens.add(childToken);
            quantities.add(split.getQuantity());

            // Persist child token
            QrToken child = QrToken.builder()
                    .token(childToken)
                    .tokenType(QrToken.TokenType.CHILD)
                    .batch(parent.getBatch())
                    .parentToken(parent)
                    .quantity(split.getQuantity())
                    .remainingQty(split.getQuantity())
                    .used(false)
                    .hmacSignature(hmacSig)
                    .blockchainKey("QR-" + childToken)
                    .ownerMsp(split.getRecipientMsp() != null ? split.getRecipientMsp() : requestingUser.getMspId())
                    .createdBy(requestingUser)
                    .build();
            qrTokenRepository.save(child);

            String qrImageBase64 = generateQrImageBase64(objectToJson(Map.of(
                    "token", childToken,
                    "batch", parent.getBatch().getBatchNumber(),
                    "parent", req.getParentToken(),
                    "quantity", split.getQuantity(),
                    "system", "PharmaTrust"
            )));

            results.add(new ChildQrResponse(childToken, split.getQuantity(),
                    qrImageBase64, child.getOwnerMsp()));
        }

        // Update parent remaining qty to 0
        parent.setRemainingQty(0);
        qrTokenRepository.save(parent);

        // Submit to blockchain
        fabricService.submitTransaction("splitQR",
                req.getParentToken(),
                String.join(",", childTokens),
                quantities.stream().map(String::valueOf).reduce((a, b) -> a + "," + b).orElse(""));

        auditService.log(requestingUser.getId(), requestingUser.getRole().name(),
                "QR_SPLIT", "QR_TOKEN", req.getParentToken(), "SUCCESS", null,
                Map.of("childCount", results.size(), "batchNumber", parent.getBatch().getBatchNumber()));

        return results;
    }

    // ─── SCAN (Public) ───────────────────────────────────────────────

    public ScanQrResponse scan(String token, String location) {
        // 1. Redis hot-cache check
        String cached = redis.opsForValue().get("qr:cache:" + token);

        QrToken qrToken = qrTokenRepository.findByToken(token).orElse(null);

        if (qrToken == null) {
            return ScanQrResponse.builder()
                    .authentic(false)
                    .result("INVALID")
                    .message("QR code not found in system — possible counterfeit")
                    .build();
        }

        // 2. Already scanned = counterfeit
        if (qrToken.isUsed()) {
            // Trigger auto-complaint async
            triggerCounterfeitComplaint(qrToken);
            return ScanQrResponse.builder()
                    .authentic(false)
                    .result("COUNTERFEIT_DETECTED")
                    .message("⚠️ This QR has already been scanned. Possible COUNTERFEIT medicine — do NOT consume!")
                    .firstScannedAt(qrToken.getScannedAt())
                    .batch(toBatchSummary(qrToken.getBatch()))
                    .build();
        }

        Batch batch = qrToken.getBatch();

        // 3. Check batch status
        if (batch.getStatus() == Batch.BatchStatus.RECALLED) {
            return ScanQrResponse.builder()
                    .authentic(false)
                    .result("RECALLED")
                    .message("🔴 This medicine has been RECALLED. Do NOT use!")
                    .batch(toBatchSummary(batch))
                    .build();
        }
        if (batch.getStatus() == Batch.BatchStatus.EXPIRED) {
            return ScanQrResponse.builder()
                    .authentic(false)
                    .result("EXPIRED")
                    .message("⏰ This medicine is EXPIRED. Do NOT use!")
                    .batch(toBatchSummary(batch))
                    .build();
        }

        // 4. Mark as used
        qrToken.setUsed(true);
        qrToken.setScannedAt(Instant.now());
        qrToken.setScanLocation(location);
        qrTokenRepository.save(qrToken);

        // Submit to blockchain
        try {
            fabricService.submitTransaction("scanQR", token, location != null ? location : "UNKNOWN");
        } catch (Exception e) {
            log.warn("Blockchain scan record failed (continuing): {}", e.getMessage());
        }

        // Cache result for hot reads
        redis.opsForValue().set("qr:cache:" + token, "used", 5, TimeUnit.MINUTES);

        // Build lineage
        List<LineageNode> lineage = buildLineage(qrToken.getId());

        auditService.log(null, "CONSUMER", "QR_SCAN", "QR_TOKEN", token, "SUCCESS",
                location, Map.of("batchNumber", batch.getBatchNumber()));

        return ScanQrResponse.builder()
                .authentic(true)
                .result("GENUINE")
                .message("✅ Authentic medicine verified on PharmaTrust blockchain")
                .batch(toBatchSummary(batch))
                .lineage(lineage)
                .build();
    }

    // ─── LINEAGE ─────────────────────────────────────────────────────

    public List<LineageNode> getLineage(String token) {
        QrToken qrToken = qrTokenRepository.findByToken(token)
                .orElseThrow(() -> new IllegalArgumentException("Token not found"));
        return buildLineage(qrToken.getId());
    }

    private List<LineageNode> buildLineage(UUID tokenId) {
        List<LineageNode> chain = new ArrayList<>();
        QrToken current = qrTokenRepository.findById(tokenId).orElse(null);
        while (current != null) {
            chain.add(0, LineageNode.builder()
                    .token(current.getToken())
                    .tokenType(current.getTokenType().name())
                    .quantity(current.getQuantity())
                    .ownerMsp(current.getOwnerMsp())
                    .createdAt(current.getCreatedAt())
                    .blockchainKey(current.getBlockchainKey())
                    .batchNumber(current.getBatch().getBatchNumber())
                    .build());
            current = current.getParentToken();
        }
        return chain;
    }

    // ─── HELPERS ─────────────────────────────────────────────────────

    private String hmacHex(String data) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(hmacSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] hash = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder();
        for (byte b : hash) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    private String generateQrImageBase64(String content) throws Exception {
        QRCodeWriter writer = new QRCodeWriter();
        BitMatrix matrix = writer.encode(content, BarcodeFormat.QR_CODE, 300, 300);
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        MatrixToImageWriter.writeToStream(matrix, "PNG", baos);
        return "data:image/png;base64," + Base64.getEncoder().encodeToString(baos.toByteArray());
    }

    private String objectToJson(Map<String, Object> map) {
        StringBuilder sb = new StringBuilder("{");
        map.forEach((k, v) -> sb.append("\"").append(k).append("\":\"").append(v).append("\","));
        if (sb.charAt(sb.length() - 1) == ',') sb.deleteCharAt(sb.length() - 1);
        sb.append("}");
        return sb.toString();
    }

    private ScanQrResponse.BatchSummary toBatchSummary(Batch batch) {
        return ScanQrResponse.BatchSummary.builder()
                .batchNumber(batch.getBatchNumber())
                .medicineName(batch.getMedicineName())
                .composition(batch.getComposition())
                .manufacturingDate(batch.getManufacturingDate())
                .expiryDate(batch.getExpiryDate())
                .status(batch.getStatus().name())
                .manufacturer(batch.getManufacturer() != null ? batch.getManufacturer().getName() : "Unknown")
                .build();
    }

    private void triggerCounterfeitComplaint(QrToken qrToken) {
        try {
            complaintService.createSystemComplaint(
                    qrToken.getBatch().getId(),
                    Complaint.ComplaintType.COUNTERFEIT,
                    Complaint.Severity.CRITICAL,
                    "Consumer QR scan detected already-used token: " + qrToken.getToken()
            );
        } catch (Exception e) {
            log.error("Failed to create counterfeit complaint: {}", e.getMessage());
        }
    }
}
