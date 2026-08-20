package com.pharmatrust.service.fabric;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Fabric Gateway Service — runs in DEMO mode when fabric.enabled=false,
 * full Fabric mode when fabric.enabled=true.
 */
@Slf4j
@Service
public class FabricGatewayService {

    @Value("${app.fabric.enabled:false}")
    private boolean fabricEnabled;

    private final ObjectMapper mapper = new ObjectMapper();

    // ─── DEMO IN-MEMORY STORE ─────────────────────────────────────
    private final Map<String, Map<String, Object>> worldState = new ConcurrentHashMap<>();

    public String submitTransaction(String fnName, String... args) throws Exception {
        if (fabricEnabled) {
            return submitFabricTx(fnName, args);
        }
        return demoSubmit(fnName, args);
    }

    public String evaluateTransaction(String fnName, String... args) throws Exception {
        if (fabricEnabled) {
            return evaluateFabricTx(fnName, args);
        }
        return demoEvaluate(fnName, args);
    }

    // ─── DEMO MODE ────────────────────────────────────────────────
    @SuppressWarnings("unchecked")
    private String demoSubmit(String fnName, String[] args) throws Exception {
        String txId = "DEMO-TX-" + UUID.randomUUID().toString().replace("-", "").substring(0, 16).toUpperCase();

        switch (fnName) {
            case "registerBatch" -> {
                String batchNum = args[0];
                Map<String, Object> batch = new LinkedHashMap<>();
                batch.put("docType", "medicineBatch");
                batch.put("batchNumber", batchNum);
                batch.put("medicineName", args[1]);
                batch.put("composition", args[2]);
                batch.put("manufacturer", args[3]);
                batch.put("manufacturingDate", args[4]);
                batch.put("expiryDate", args[5]);
                batch.put("quantity", Integer.parseInt(args[6]));
                batch.put("currentOwner", "ManufacturerMSP");
                batch.put("currentLocation", "MANUFACTURER");
                batch.put("status", "MANUFACTURED");
                batch.put("alerts", new ArrayList<>());
                batch.put("transferHistory", new ArrayList<>(List.of(Map.of(
                        "from", "ORIGIN", "to", "ManufacturerMSP",
                        "timestamp", Instant.now().toString(), "txId", txId))));
                batch.put("createdAt", Instant.now().toString());
                worldState.put("BATCH-" + batchNum, batch);
            }
            case "registerQR" -> {
                String token = args[1];
                Map<String, Object> qr = new LinkedHashMap<>();
                qr.put("docType", "qrToken");
                qr.put("token", token);
                qr.put("tokenType", args[2]);
                qr.put("batchNumber", args[0]);
                qr.put("parentToken", null);
                qr.put("quantity", Integer.parseInt(args[3]));
                qr.put("remainingQuantity", Integer.parseInt(args[3]));
                qr.put("isUsed", false);
                qr.put("ownerMSP", "ManufacturerMSP");
                qr.put("childTokens", new ArrayList<>());
                qr.put("createdAt", Instant.now().toString());
                worldState.put("QR-" + token, qr);
            }
            case "splitQR" -> {
                String parentToken = args[0];
                String[] children = args[1].split(",");
                String[] quantities = args[2].split(",");
                Map<String, Object> parent = worldState.get("QR-" + parentToken);
                if (parent != null) parent.put("remainingQuantity", 0);
                for (int i = 0; i < children.length; i++) {
                    Map<String, Object> child = new LinkedHashMap<>();
                    child.put("docType", "qrToken");
                    child.put("token", children[i]);
                    child.put("tokenType", "CHILD");
                    child.put("parentToken", parentToken);
                    child.put("quantity", Integer.parseInt(quantities[i].trim()));
                    child.put("remainingQuantity", Integer.parseInt(quantities[i].trim()));
                    child.put("isUsed", false);
                    child.put("createdAt", Instant.now().toString());
                    worldState.put("QR-" + children[i], child);
                }
            }
            case "transferBatch" -> {
                Map<String, Object> batch = worldState.get("BATCH-" + args[0]);
                if (batch != null) {
                    batch.put("currentOwner", args[1]);
                    batch.put("status", "IN_TRANSIT");
                    ((List<Map<String,Object>>)batch.get("transferHistory")).add(Map.of(
                            "from", batch.getOrDefault("previousOwner", "ManufacturerMSP"),
                            "to", args[1], "timestamp", Instant.now().toString(), "txId", txId,
                            "note", args.length > 2 ? args[2] : ""));
                    batch.put("previousOwner", args[1]);
                }
            }
            case "confirmReceipt" -> {
                Map<String, Object> batch = worldState.get("BATCH-" + args[0]);
                if (batch != null) batch.put("status", "RECEIVED");
            }
            case "scanQR" -> {
                Map<String, Object> qr = worldState.get("QR-" + args[0]);
                if (qr != null) {
                    qr.put("isUsed", true);
                    qr.put("scannedAt", Instant.now().toString());
                    qr.put("scannedBy", args.length > 1 ? args[1] : "UNKNOWN");
                }
            }
            case "raiseAlert" -> {
                Map<String, Object> batch = worldState.get("BATCH-" + args[0]);
                if (batch != null) {
                    List<Map<String,Object>> alerts = (List<Map<String,Object>>) batch.get("alerts");
                    if (alerts == null) { alerts = new ArrayList<>(); batch.put("alerts", alerts); }
                    alerts.add(Map.of("alertId", "ALERT-" + args[0] + "-" + System.currentTimeMillis(),
                            "alertType", args[1], "description", args[2], "severity", args[3],
                            "status", "OPEN", "raisedAt", Instant.now().toString()));
                    if ("CRITICAL".equals(args[3]) || "RECALL".equals(args[1])) {
                        batch.put("status", "RECALLED");
                    }
                }
            }
            case "freezeBatch" -> {
                Map<String, Object> batch = worldState.get("BATCH-" + args[0]);
                if (batch != null) batch.put("status", "FROZEN");
            }
            case "recallBatch" -> {
                Map<String, Object> batch = worldState.get("BATCH-" + args[0]);
                if (batch != null) batch.put("status", "RECALLED");
            }
            case "markExpiryWarning" -> {
                Map<String, Object> batch = worldState.get("BATCH-" + args[0]);
                if (batch != null) batch.put("status", "EXPIRY_WARNING");
            }
            case "markExpired" -> {
                Map<String, Object> batch = worldState.get("BATCH-" + args[0]);
                if (batch != null) batch.put("status", "EXPIRED");
            }
            case "approveBatch" -> {
                Map<String, Object> batch = worldState.get("BATCH-" + args[0]);
                if (batch != null) batch.put("inspectionStatus", "APPROVED");
            }
            case "rejectBatch" -> {
                Map<String, Object> batch = worldState.get("BATCH-" + args[0]);
                if (batch != null) { batch.put("inspectionStatus", "REJECTED"); batch.put("status", "FROZEN"); }
            }
            case "resolveAlert" -> {
                // Find and update alert on batch
                worldState.values().stream()
                        .filter(b -> "medicineBatch".equals(b.get("docType")))
                        .forEach(b -> {
                            List<Map<String,Object>> alerts2 = (List<Map<String,Object>>) b.get("alerts");
                            if (alerts2 != null) alerts2.stream()
                                    .filter(a -> args[1].equals(a.get("alertId")))
                                    .forEach(a -> ((Map<String,Object>) a).put("status", "RESOLVED"));
                        });
            }
            default -> log.warn("[Demo] Unhandled submit: {}", fnName);
        }

        log.debug("[Demo Fabric] {} {} -> {}", fnName, Arrays.toString(args), txId);
        return txId;
    }

    @SuppressWarnings("unchecked")
    private String demoEvaluate(String fnName, String[] args) throws Exception {
        return switch (fnName) {
            case "getBatch" -> {
                Map<String, Object> batch = worldState.get("BATCH-" + args[0]);
                if (batch == null) throw new IllegalArgumentException("Batch not found: " + args[0]);
                yield mapper.writeValueAsString(batch);
            }
            case "getQRToken" -> {
                Map<String, Object> qr = worldState.get("QR-" + args[0]);
                if (qr == null) throw new IllegalArgumentException("QR not found: " + args[0]);
                yield mapper.writeValueAsString(qr);
            }
            case "getBatchesByOwner" -> {
                List<Map<String, Object>> list = worldState.values().stream()
                        .filter(v -> "medicineBatch".equals(v.get("docType"))
                                && args[0].equals(v.get("currentOwner")))
                        .toList();
                yield mapper.writeValueAsString(list);
            }
            case "getBatchesExpiringWithin" -> {
                yield mapper.writeValueAsString(new ArrayList<>());
            }
            default -> {
                log.warn("[Demo] Unhandled evaluate: {}", fnName);
                yield "{}";
            }
        };
    }

    // ─── REAL FABRIC MODE ─────────────────────────────────────────
    private String submitFabricTx(String fnName, String[] args) throws Exception {
        // Real Fabric SDK integration — requires connection profile + wallet
        log.info("[Fabric] submitTransaction: {} args={}", fnName, Arrays.toString(args));
        // TODO: Wire org.hyperledger.fabric.client.Gateway when Fabric network is running
        throw new UnsupportedOperationException("Fabric real mode not yet wired in this environment. Set FABRIC_ENABLED=false for demo.");
    }

    private String evaluateFabricTx(String fnName, String[] args) throws Exception {
        log.info("[Fabric] evaluateTransaction: {} args={}", fnName, Arrays.toString(args));
        throw new UnsupportedOperationException("Fabric real mode not yet wired.");
    }
}
