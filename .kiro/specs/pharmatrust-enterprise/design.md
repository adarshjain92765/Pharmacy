# Design Document — PharmaTrust Enterprise

## Overview

PharmaTrust Enterprise is a production-grade pharmaceutical supply-chain integrity platform that prevents counterfeit medicines through cryptographic QR token lineage, immutable Hyperledger Fabric blockchain records, AI-powered risk analysis, and real-time multi-channel notifications. The platform replaces the existing Node.js/Next.js proof-of-concept with a Spring Boot + React/TypeScript architecture and elevates it to enterprise compliance standards for government and regulated pharma environments.

### Design Goals

- Every medicine batch has a tamper-evident, cryptographically verifiable identity from manufacturer to patient.
- The QR Splitting System maintains cryptographic parent-child lineage at every supply-chain stage, queryable to any depth.
- Hyperledger Fabric chaincode enforces supply-chain sequence and ownership rules; no off-chain code can bypass these invariants.
- AI engine analyzes composition risk and generates recall recommendations without blocking core business operations.
- Real-time notifications reach stakeholders within 60 seconds of a critical event via WebSocket, Email, and SMS.
- All sensitive data is AES-256-GCM encrypted at rest; all transport is TLS 1.3.


---

## Architecture

### System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          CLIENT LAYER                                   │
│  React 18 + TypeScript + Tailwind CSS + Framer Motion + Redux Toolkit  │
│  RTK Query (REST)  |  Socket.io-client (WSS)  |  React Router v6       │
└─────────────────────────────┬───────────────────────────────────────────┘
                              │ HTTPS / WSS
┌─────────────────────────────▼───────────────────────────────────────────┐
│               API GATEWAY / INGRESS (AWS ALB + NGINX)                  │
│   TLS Termination  |  Rate Limiting (Redis)  |  Security Headers       │
└──────────────┬─────────────────────────────┬───────────────────────────┘
               │ REST/HTTP                   │ WebSocket upgrade
┌──────────────▼─────────────────────────────▼───────────────────────────┐
│                  SPRING BOOT BACKEND (port 8080)                       │
│                                                                        │
│  AuthService  |  BatchService  |  QRService    |  TransferService      │
│  AIService    |  ComplaintSvc  |  InspectorSvc |  GovAdminService      │
│  NotifService |  AnalyticsSvc  |  ExplorerSvc  |  WebSocketGateway     │
│                                                                        │
│  Cross-cutting: JWT Filter | RBAC | Audit Logger | Cron Scheduler      │
│  Fabric Gateway Client | Redis Client | S3 Client                     │
└──────┬──────────┬─────────────┬──────────────┬─────────────┬──────────┘
       │          │             │              │             │
  ┌────▼───┐ ┌────▼───┐ ┌──────▼───────┐ ┌───▼──┐ ┌───────▼───────────┐
  │Postgres│ │ Redis  │ │  Hyperledger │ │AWS S3│ │  External APIs    │
  │  :5432 │ │  :6379 │ │  Fabric Net  │ │files │ │SendGrid|Twilio    │
  └────────┘ └────────┘ │              │ └──────┘ │OpenAI             │
                        │  Orderer     │          └───────────────────┘
                        │  :7050       │
                        │              │
                        │  Peers:      │
                        │  Manufacturer:7051  |  CouchDB:5984          │
                        │  CFAgent    :8051  |  CouchDB:6984          │
                        │  Distributor:9051  |  CouchDB:7984          │
                        │  MedStore   :10051 |  CouchDB:8984          │
                        │  Government :11051 |  CouchDB:9984  (new)   │
                        └──────────────────────────────────────────────┘
```

### Key Architectural Decisions

**Spring Boot over Node.js**: The backend migrates to Spring Boot for mature RBAC via Spring Security, structured JPA transaction management, and stronger type safety for regulatory workloads. The existing chaincode JavaScript and React frontend stay in their respective ecosystems.

**GovernmentMSP peer added**: The existing 4-org network gains `peer0.government.pharmatrust.com:11051` (GovernmentMSP) so Drug Inspector and Government Admin queries are endorsed by a dedicated regulatory peer that supply-chain orgs cannot influence.

**PostgreSQL + CouchDB dual state**: PostgreSQL is the relational system of record for users, notifications, analytics, and audit logs. CouchDB (embedded per Fabric peer) stores world state with rich JSON selector queries. Spring Boot writes to both atomically on state-changing operations.

**Redis pub/sub for WebSocket fan-out**: Chaincode events are captured by a Spring Boot Fabric event listener, published to Redis channels keyed by org, and fanned out to all connected WebSocket clients — decoupling event production from real-time delivery.

---

## Components and Interfaces

### Backend Services (Spring Boot)

#### AuthService — `/api/v1/auth`
```
POST /register          — create account (all roles)
POST /login             — issue JWT + refresh token
POST /refresh           — rotate refresh token
POST /logout            — invalidate refresh token
POST /mfa/setup         — generate TOTP secret + QR
POST /mfa/verify        — validate TOTP, complete login
```

#### BatchService — `/api/v1/batches`
```
POST   /                        — register batch (Manufacturer)
GET    /                        — list batches (role-filtered)
GET    /{batchNumber}           — get batch detail (authenticated)
POST   /{id}/upload-docs        — upload lab reports to S3 (Manufacturer)
POST   /{id}/confirm-receipt    — confirm receipt (current owner)
GET    /{id}/history            — full blockchain history (Inspector, GovAdmin)
```

#### QRService — `/api/v1/qr`
```
POST /generate-master           — generate Master QR (Manufacturer)
POST /split                     — split into Child QRs (C&F, Dist, MedStore)
POST /scan                      — verify QR (public, no auth)
GET  /{token}/lineage           — full ancestor chain (authenticated)
```

#### TransferService — `/api/v1/transfers`
```
POST /                          — initiate transfer (current owner)
POST /{id}/confirm              — confirm receipt (recipient)
GET  /batch/{batchNumber}       — transfer history
```

#### NotificationService — `/api/v1/notifications`
```
GET  /                          — list user notifications
PUT  /{id}/read                 — mark as read
GET  /preferences               — get preferences
PUT  /preferences               — update preferences
```

#### ComplaintService — `/api/v1/complaints`
```
POST /                          — submit complaint (authenticated)
GET  /                          — list complaints (role-filtered)
PUT  /{id}/acknowledge          — acknowledge (batch owner)
PUT  /{id}/resolve              — resolve (Inspector, GovAdmin)
```

#### AIService — `/api/v1/ai`
```
POST /analyze-composition       — composition analysis (Manufacturer, Inspector)
POST /recall-recommendation     — recall evaluation (Inspector, GovAdmin)
GET  /analysis/{batchNumber}    — get stored analysis
```

#### InspectorService — `/api/v1/inspector`
```
POST /lab-test/{batchNumber}    — upload lab result (Drug Inspector)
POST /approve/{batchNumber}     — approve batch
POST /reject/{batchNumber}      — reject + freeze batch
POST /emergency/{batchNumber}   — emergency alert + freeze
GET  /dashboard                 — inspector dashboard data
```

#### GovernmentAdminService — `/api/v1/admin`
```
GET  /dashboard                 — aggregate stats (Gov Admin)
POST /companies/{id}/approve    — approve company
POST /companies/{id}/suspend    — suspend company
POST /recall/{batchNumber}      — system-wide recall
POST /freeze/{batchNumber}      — freeze batch
GET  /analytics/export          — CSV export
```

#### BlockExplorerService — `/api/v1/explorer`
```
GET  /blocks                    — all blocks (reverse chronological)
GET  /blocks/{blockNum}         — block detail with transactions
GET  /transactions/search       — search by batch/token/MSP/date
GET  /integrity-check           — SHA-256 hash-chain verification
```

#### AnalyticsService — `/api/v1/analytics`
```
GET  /summary                   — role-appropriate KPIs
GET  /counterfeit-trend         — time-series counterfeit rate
GET  /batch-status              — status breakdown
GET  /heatmap                   — geographic alert data
```

### Frontend Routes and Components (React/TypeScript)

```
/                           Public landing + QR scan entry
/login                      Login + TOTP MFA
/register                   Registration
/scan/:token                Public QR verification result
/dashboard                  Role-dispatched shell
  /batches                  Batch list (role-filtered)
  /batches/new              Batch registration (Manufacturer)
  /batches/:id              Batch detail + timeline
  /qr/generate              Master QR generation (Manufacturer)
  /qr/split                 QR split wizard (C&F/Dist/MedStore)
  /transfer                 Initiate transfer
  /complaints               Complaints list + form
  /notifications            Notification history + preferences
  /analytics                Analytics charts
  /inspector                Drug Inspector panel
  /admin                    Government Admin panel
  /explorer                 Blockchain Explorer
```

Key shared components:

| Component | Roles | Purpose |
|---|---|---|
| `<SupplyChainTimeline>` | All | Framer Motion animated transfer journey |
| `<QRScanner>` | All | Camera + manual token entry |
| `<QRSplitWizard>` | C&F, Dist, Store | Quantity-split interface, generates child QRs |
| `<BlockExplorerView>` | Gov Admin | Block cards linked by hash, searchable |
| `<HeatMap>` | Gov Admin, Inspector | Geographic alert/flow map (Leaflet.js) |
| `<AnalyticsChart>` | Role-specific | Recharts bar/line/Sankey |
| `<NotificationBell>` | Authenticated | Real-time toast + unread badge |
| `<AIAnalysisPanel>` | Mfr, Inspector | Composition input + risk report card |
| `<CompanyManager>` | Gov Admin | Approve/suspend company accounts |
| `<AuditLogViewer>` | Gov Admin, Inspector | Paginated audit entries |
| `<ThemeToggle>` | All | Dark/light mode (persisted in localStorage) |



---

## Data Models

### PostgreSQL Schema

#### users
```sql
CREATE TABLE users (
    id              UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(200) NOT NULL,
    email           VARCHAR(255) NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,         -- bcrypt cost ≥ 12
    role            VARCHAR(50)  NOT NULL,          -- 7 roles
    organisation_id UUID         REFERENCES organisations(id),
    msp_id          VARCHAR(100),                   -- e.g. ManufacturerMSP
    fabric_identity VARCHAR(200),
    totp_secret_enc BYTEA,                         -- AES-256-GCM encrypted
    mfa_enabled     BOOLEAN      DEFAULT false,
    is_active       BOOLEAN      DEFAULT true,
    last_login_at   TIMESTAMPTZ,
    created_at      TIMESTAMPTZ  DEFAULT now(),
    updated_at      TIMESTAMPTZ  DEFAULT now()
);
```

#### organisations
```sql
CREATE TABLE organisations (
    id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(200) NOT NULL,
    type        VARCHAR(50)  NOT NULL,             -- Manufacturer|CFAgent|etc.
    msp_id      VARCHAR(100) NOT NULL UNIQUE,
    status      VARCHAR(20)  DEFAULT 'ACTIVE',     -- ACTIVE|SUSPENDED
    region      VARCHAR(100),
    created_at  TIMESTAMPTZ  DEFAULT now()
);
```

#### batches
```sql
CREATE TABLE batches (
    id                  UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_number        VARCHAR(100) NOT NULL UNIQUE,
    medicine_name       VARCHAR(200) NOT NULL,
    composition         TEXT         NOT NULL,
    manufacturer_id     UUID         REFERENCES organisations(id),
    manufacturing_date  DATE         NOT NULL,
    expiry_date         DATE         NOT NULL,
    quantity            INTEGER      NOT NULL,
    status              VARCHAR(30)  DEFAULT 'MANUFACTURED',
    blockchain_tx_hash  VARCHAR(128),
    current_owner_msp   VARCHAR(100),
    inspection_status   VARCHAR(20)  DEFAULT 'PENDING',
    expiry_notified_at  TIMESTAMPTZ,               -- dedup sentinel
    created_at          TIMESTAMPTZ  DEFAULT now(),
    updated_at          TIMESTAMPTZ  DEFAULT now()
);
```

#### batch_documents
```sql
CREATE TABLE batch_documents (
    id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id    UUID         REFERENCES batches(id) ON DELETE CASCADE,
    doc_type    VARCHAR(50)  NOT NULL,             -- LAB_REPORT|CERTIFICATE
    s3_key      VARCHAR(500) NOT NULL,
    s3_url      VARCHAR(500) NOT NULL,
    uploaded_by UUID         REFERENCES users(id),
    uploaded_at TIMESTAMPTZ  DEFAULT now()
);
```

#### qr_tokens
```sql
CREATE TABLE qr_tokens (
    id               UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    token            VARCHAR(256) NOT NULL UNIQUE, -- HMAC-SHA256 hex
    token_type       VARCHAR(10)  NOT NULL,         -- MASTER|CHILD
    batch_id         UUID         REFERENCES batches(id),
    parent_token_id  UUID         REFERENCES qr_tokens(id), -- NULL = Master
    quantity         INTEGER      NOT NULL,
    remaining_qty    INTEGER      NOT NULL,
    is_used          BOOLEAN      DEFAULT false,
    hmac_signature   VARCHAR(256) NOT NULL,
    blockchain_key   VARCHAR(200),
    owner_msp        VARCHAR(100),
    created_at       TIMESTAMPTZ  DEFAULT now(),
    scanned_at       TIMESTAMPTZ,
    scan_location    VARCHAR(200)
);
```

#### ownership_records
```sql
CREATE TABLE ownership_records (
    id                 UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id           UUID         REFERENCES batches(id),
    qr_token_id        UUID         REFERENCES qr_tokens(id),
    from_msp           VARCHAR(100) NOT NULL,
    to_msp             VARCHAR(100) NOT NULL,
    transfer_note      TEXT,
    blockchain_tx_hash VARCHAR(128),
    created_at         TIMESTAMPTZ  DEFAULT now(),
    confirmed_at       TIMESTAMPTZ
);
```

#### complaints
```sql
CREATE TABLE complaints (
    id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id         UUID        REFERENCES batches(id),
    raised_by        UUID        REFERENCES users(id),
    complaint_type   VARCHAR(20) NOT NULL,         -- QUALITY|TAMPERING|EXPIRY|RECALL|OTHER
    severity         VARCHAR(10) NOT NULL,         -- LOW|MEDIUM|HIGH|CRITICAL
    description      TEXT        NOT NULL,
    status           VARCHAR(20) DEFAULT 'OPEN',  -- OPEN|ACKNOWLEDGED|RESOLVED
    blockchain_alert_id VARCHAR(128),
    acknowledged_by  UUID        REFERENCES users(id),
    acknowledged_at  TIMESTAMPTZ,
    resolved_by      UUID        REFERENCES users(id),
    resolved_at      TIMESTAMPTZ,
    resolution_note  TEXT,
    escalated_at     TIMESTAMPTZ,
    created_at       TIMESTAMPTZ DEFAULT now()
);
```

#### notifications
```sql
CREATE TABLE notifications (
    id            UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       UUID         REFERENCES users(id),
    event_type    VARCHAR(50)  NOT NULL,
    title         VARCHAR(200) NOT NULL,
    body          TEXT         NOT NULL,
    channel       VARCHAR(10)  NOT NULL,           -- IN_APP|EMAIL|SMS
    status        VARCHAR(15)  DEFAULT 'PENDING',  -- PENDING|SENT|FAILED|READ
    retry_count   INTEGER      DEFAULT 0,
    dedup_key     VARCHAR(200),
    related_batch UUID         REFERENCES batches(id),
    created_at    TIMESTAMPTZ  DEFAULT now(),
    sent_at       TIMESTAMPTZ,
    read_at       TIMESTAMPTZ
);
```

#### notification_preferences
```sql
CREATE TABLE notification_preferences (
    user_id        UUID        REFERENCES users(id),
    event_type     VARCHAR(50) NOT NULL,
    email_enabled  BOOLEAN     DEFAULT true,
    sms_enabled    BOOLEAN     DEFAULT true,
    in_app_enabled BOOLEAN     DEFAULT true,
    PRIMARY KEY (user_id, event_type)
);
```

#### ai_analyses
```sql
CREATE TABLE ai_analyses (
    id                 UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id           UUID        REFERENCES batches(id),
    requested_by       UUID        REFERENCES users(id),
    composition        TEXT        NOT NULL,
    risk_level         VARCHAR(10) NOT NULL,        -- LOW|MEDIUM|HIGH|CRITICAL
    ingredient_list    JSONB,
    concerns           JSONB,
    health_explanation TEXT,
    recall_recommended BOOLEAN     DEFAULT false,
    recall_reason      TEXT,
    raw_response       TEXT,
    created_at         TIMESTAMPTZ DEFAULT now()
);
```

#### audit_log
```sql
CREATE TABLE audit_log (
    id            BIGSERIAL    PRIMARY KEY,
    actor_id      UUID,                            -- NULL for system events
    actor_role    VARCHAR(50),
    operation     VARCHAR(100) NOT NULL,
    resource_type VARCHAR(50),
    resource_id   VARCHAR(200),
    outcome       VARCHAR(10)  NOT NULL,           -- SUCCESS|DENIED|FAILED
    ip_address    INET,
    details       JSONB,
    created_at    TIMESTAMPTZ  DEFAULT now()
) PARTITION BY RANGE (created_at);
-- Monthly partitions: audit_log_2024_01, audit_log_2024_02, etc.
```

#### refresh_tokens
```sql
CREATE TABLE refresh_tokens (
    id         UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID         REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(256) NOT NULL UNIQUE,       -- SHA-256 of raw token
    expires_at TIMESTAMPTZ  NOT NULL,
    revoked    BOOLEAN      DEFAULT false,
    created_at TIMESTAMPTZ  DEFAULT now()
);
```

### Blockchain Data Structures (Chaincode World State)

#### MedicineBatch  (key: `BATCH-{batchNumber}`)
```json
{
  "docType": "medicineBatch",
  "batchNumber": "BATCH-2024-001",
  "medicineName": "Amoxicillin 500mg",
  "composition": "Amoxicillin Trihydrate 574mg...",
  "manufacturerMSP": "ManufacturerMSP",
  "manufacturingDate": "2024-01-15",
  "expiryDate": "2026-01-15",
  "quantity": 10000,
  "currentOwner": "ManufacturerMSP",
  "currentLocation": "MANUFACTURER",
  "status": "MANUFACTURED",
  "inspectionStatus": "PENDING",
  "masterQRToken": "qrt_abc123...",
  "transferHistory": [
    { "from": "ORIGIN", "to": "ManufacturerMSP", "txId": "...", "timestamp": "..." }
  ],
  "alerts": [],
  "labReportHashes": [],
  "createdAt": "2024-01-15T10:00:00Z"
}
```

#### QRToken  (key: `QR-{token}`)
```json
{
  "docType": "qrToken",
  "token": "qrt_abc123...",
  "tokenType": "MASTER",
  "batchNumber": "BATCH-2024-001",
  "parentToken": null,
  "quantity": 10000,
  "remainingQuantity": 10000,
  "hmacSignature": "sha256_hex...",
  "isUsed": false,
  "ownerMSP": "ManufacturerMSP",
  "childTokens": [],
  "createdAt": "2024-01-15T10:00:00Z",
  "scannedAt": null
}
```

#### OwnershipRecord  (key: `OWN-{txId}`)
```json
{
  "docType": "ownershipRecord",
  "txId": "abc123...",
  "batchNumber": "BATCH-2024-001",
  "qrToken": "qrt_abc123...",
  "fromMSP": "ManufacturerMSP",
  "toMSP": "CFAgentMSP",
  "quantity": 10000,
  "timestamp": "2024-01-16T08:00:00Z",
  "transferNote": "First shipment",
  "confirmedAt": null
}
```

### Redis Key Patterns

| Key Pattern | Type | TTL | Purpose |
|---|---|---|---|
| `rate:auth:{ip}` | Counter | 60s | Auth endpoint rate limiting (20 req/min) |
| `rate:scan:{ip}` | Counter | 60s | Public scan rate limiting (60 req/min) |
| `rate:api:{userId}` | Counter | 60s | Authenticated API limiting (100 req/min) |
| `session:revoked:{jti}` | String | 15m | Revoked JWT tracking |
| `role:{userId}` | String (JSON) | 5s | Role cache (5s TTL per Req 2.8) |
| `qr:cache:{token}` | Hash | 5m | QR token hot-path cache |
| `analytics:{type}:{role}` | String (JSON) | 5m | Analytics result cache |
| `notif:dedup:{userId}:{key}` | String | 5m | Notification dedup window |
| `expiry:notified:{batchId}` | String | 24h | Expiry notification dedup |
| `ws:room:{orgId}` | Pub/Sub | — | WebSocket fan-out channel |
| `login:fail:{ip}` | Counter | 10m | Failed login tracking |
| `login:block:{ip}` | String | 15m | IP block sentinel |



---

## QR Token Cryptographic Design

### Token Generation

Each QR token (Master or Child) is a compound HMAC-SHA256 value. The raw input is:

```
payload = batchNumber || ":" || tokenType || ":" || parentToken || ":" || quantity || ":" || timestamp || ":" || nonce(16 bytes)
token   = HMAC-SHA256(SERVER_QR_SECRET, payload)
         encoded as hex string prefixed "qrt_"
```

`SERVER_QR_SECRET` is a 256-bit secret stored AES-256-GCM encrypted in PostgreSQL and loaded into the Spring Boot `QRService` at startup. It never leaves the backend.

### Master QR Generation Flow

```
1. Manufacturer calls POST /api/v1/qr/generate-master { batchNumber }
2. QRService checks: no Master QR already exists for this batch (PostgreSQL + Blockchain)
3. Generate token = HMAC-SHA256(secret, batchNumber:MASTER:null:qty:ts:nonce)
4. Store QRToken in PostgreSQL (is_used=false, type=MASTER)
5. submitTx("registerQR", batchNumber, token, "MASTER", qty, hmacSig)
   → Blockchain records QR-{token} with ownerMSP=ManufacturerMSP
6. Generate QR image: QRCode.toDataURL({ token, batch, system:"PharmaTrust", ts })
7. Return { token, qrImageBase64, blockchainTxHash }
```

### Child QR Splitting Flow

```
Parent QR (quantity=1000) split into three children (300, 300, 400):

1. Actor calls POST /api/v1/qr/split {
     parentToken: "qrt_abc...",
     splits: [
       { quantity: 300, recipient: "DistributorMSP" },
       { quantity: 300, recipient: "DistributorMSP" },
       { quantity: 400, recipient: "DistributorMSP" }
     ]
   }

2. QRService validates:
   a. parentToken owned by caller's MSP (Blockchain check)
   b. sum(splits.quantity) == parent.remainingQuantity  (Chaincode enforces)
   c. caller's MSP is in valid split set (C&F, Dist, MedStore)

3. For each split quantity q_i:
   childToken_i = HMAC-SHA256(secret, batchNumber:CHILD:parentToken:q_i:ts:nonce_i)

4. submitTx("splitQR", parentToken, [childToken_1, childToken_2, childToken_3], [300,300,400])
   Chaincode:
     - Sets parent.remainingQuantity = 0
     - Creates QR-{childToken_i} with parentToken linkage, quantity=q_i
     - Emits QRSplit event

5. PostgreSQL: insert qr_tokens with parent_token_id = parent.id

6. Return [{ childToken, quantity, qrImageBase64 }]
```

### Ancestry Traversal

GET `/api/v1/qr/{token}/lineage` walks the `parent_token_id` chain in PostgreSQL (O(depth) queries) and assembles the full ancestor array:

```
Child_3 → Child_1 → Master → Batch(BATCH-2024-001)
```

Each node includes token, quantity, ownerMSP, creation timestamp, and blockchain tx hash. This is the response returned to a Consumer scan.

### Consumer Scan Flow

```
POST /api/v1/qr/scan  { token, location? }  (no auth required)

1. Redis hot-cache lookup: GET qr:cache:{token}
2. If miss: Chaincode evaluateTx("getQRToken", token)
3. If token.isUsed == true:
   → Return COUNTERFEIT_DETECTED, first_scan_timestamp, report instructions
   → Trigger auto-complaint at CRITICAL severity (async)
4. If batch.status == RECALLED:
   → Return RECALLED warning
5. If batch.status == EXPIRED:
   → Return EXPIRED warning
6. submitTx("scanQR", token, location) — marks isUsed=true on blockchain
7. Fetch lineage ancestry (PostgreSQL)
8. Call AIService.getStoredAnalysis(batchNumber) for safety summary
9. Log scan to audit_log (no PII beyond location)
10. Return { authentic: true, batch, transferHistory, aiSummary, lineage }
```

---

## Hyperledger Fabric Chaincode Design

### Network Configuration

5 organisations on channel `pharma-channel`:
- `ManufacturerMSP` — peer0.manufacturer.pharmatrust.com:7051
- `CFAgentMSP`      — peer0.cfagent.pharmatrust.com:8051
- `DistributorMSP`  — peer0.distributor.pharmatrust.com:9051
- `MedicalStoreMSP` — peer0.medicalstore.pharmatrust.com:10051
- `GovernmentMSP`   — peer0.government.pharmatrust.com:11051 *(new)*

Endorsement policy: `AND('ManufacturerMSP.peer','CFAgentMSP.peer')` for batch registration; `OR(...)` majority for read queries.

### Chaincode Functions (Java — `PharmaContract`)

> The enterprise chaincode is rewritten in Java (Fabric Java SDK) to align with the Spring Boot backend, replacing the existing JavaScript chaincode.

| Function | Caller MSPs | Description |
|---|---|---|
| `registerBatch` | ManufacturerMSP | Create BATCH-{id}, emit BatchRegistered |
| `registerQR` | ManufacturerMSP | Create QR-{token} linked to batch |
| `splitQR` | CFAgentMSP, DistributorMSP, MedicalStoreMSP | Split parent into N children, validate sum |
| `transferBatch` | Owner MSP | Record transfer, enforce sequence |
| `confirmReceipt` | Recipient MSP | Confirm, update status to RECEIVED |
| `scanQR` | Any (public via backend) | Mark token used, emit QRScanned |
| `raiseAlert` | Any authenticated | Add alert to batch, emit AlertRaised |
| `resolveAlert` | GovernmentMSP, GovernmentMSP | Resolve alert, emit AlertResolved |
| `freezeBatch` | GovernmentMSP (Inspector backend) | Set status FROZEN |
| `recallBatch` | GovernmentMSP | Set status RECALLED, emit RecallTriggered |
| `approveBatch` | GovernmentMSP | Set inspectionStatus APPROVED |
| `rejectBatch` | GovernmentMSP | Set status FROZEN, inspectionStatus REJECTED |
| `markExpiryWarning` | System (cron via Gov MSP) | Set status EXPIRY_WARNING |
| `markExpired` | System (cron via Gov MSP) | Set status EXPIRED |
| `getBatch` | Any | Read batch world state |
| `getQRToken` | Any | Read QR token world state |
| `getBatchHistory` | Any | Fabric key history |
| `getOwnershipRecords` | Any | Rich query by batch/token |
| `getAllAlerts` | Any | Open alerts across all batches |
| `getBatchesByOwner` | Any | Batches by currentOwner MSP |

### Transfer Sequence Enforcement (chaincode)

```java
static final Map<String,String> VALID_TRANSFER = Map.of(
    "ManufacturerMSP", "CFAgentMSP",
    "CFAgentMSP",      "DistributorMSP",
    "DistributorMSP",  "MedicalStoreMSP"
);
// MedicalStoreMSP has no outbound transfer — endpoint of chain
```

### Events Emitted by Chaincode

| Event Name | Payload fields | Subscribers |
|---|---|---|
| `BatchRegistered` | batchNumber, medicineName, manufacturerMSP | Backend AI trigger |
| `BatchTransferred` | batchNumber, from, to, txId, timestamp | Notification Service |
| `QRScanned` | token, batchNumber, scannedAt, isCounterfeit | Notification + Audit |
| `QRSplit` | parentToken, childTokens[], quantities[] | Audit |
| `AlertRaised` | alertId, batchNumber, severity, raisedBy | Notification Service |
| `AlertResolved` | alertId, batchNumber, resolvedBy | Audit |
| `RecallTriggered` | batchNumber, initiatedBy, timestamp | Notification (all MSPs) |
| `BatchFrozen` | batchNumber, frozenBy | Notification |
| `ExpiryWarning` | batchNumber, expiryDate, currentOwner | Notification |
| `BatchExpired` | batchNumber, expiredAt | Notification + block transfer |

---

## Notification Pipeline Design

### Architecture

```
Chaincode Event
      │
      ▼
Spring Boot FabricEventListenerService
  (subscribes to peer0.government:11051 event hub)
      │
      ▼
Redis Pub/Sub  PUBLISH pharma:events:{orgId}  { eventType, payload }
      │
      ├──► WebSocket Gateway (Spring WebSocket)
      │         └── STOMP broker  →  browser clients in org room
      │
      ├──► EmailDispatcher (SendGrid)
      │         └── RetryTemplate (3x exponential backoff)
      │
      └──► SMSDispatcher (Twilio)
                └── RetryTemplate (3x exponential backoff)
```

### Deduplication (Redis)

Before dispatching any notification:
```
key = "notif:dedup:{userId}:{eventType}:{resourceId}"
SET key "1" NX EX 300   ← 5-minute window
if already exists → skip dispatch
```

For expiry notifications specifically, the sentinel key `expiry:notified:{batchId}` has TTL 86400s (24 hours) preventing duplicate daily sends.

### Retry Strategy

Email and SMS failures enter a retry queue:
```
Attempt 1: immediate
Attempt 2: +30s
Attempt 3: +120s
After 3 failures: status = FAILED, write to audit_log
```

### WebSocket Rooms

Each authenticated user joins an org room on connection:
```javascript
// Client
socket.emit("join-org", user.mspId);

// Server on event
io.to(orgId).emit("pharma-event", { type, payload });
```

Specific events also join user-level rooms for personal notifications:
```javascript
socket.join(`user:${userId}`);
```

---

## Security Layers

### Layer 1 — Transport
- TLS 1.3 on all ingress. HTTP → HTTPS redirect enforced. HSTS max-age=31536000.
- Kubernetes Ingress with cert-manager (Let's Encrypt / AWS ACM).

### Layer 2 — API Gateway
- Security headers on all responses:
  - `Content-Security-Policy: default-src 'self'`
  - `X-Frame-Options: DENY`
  - `X-Content-Type-Options: nosniff`
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- Rate limiting via Redis token bucket (see Redis key patterns above).

### Layer 3 — Authentication
- JWT RS256, 15-minute expiry. RS256 private key stored in Kubernetes Secret.
- Refresh tokens: SHA-256 hashed before storage, HttpOnly + Secure + SameSite=Strict cookie.
- TOTP MFA: secret AES-256-GCM encrypted before PostgreSQL storage.
- IP-based login lockout: 5 failures in 10 minutes → 15-minute block (Redis `login:block:{ip}`).

### Layer 4 — Authorization (RBAC)
- Spring Security method-level `@PreAuthorize` on every service method.
- JWT claims include `role` and `mspId`; validated on every request.
- Role changes propagate to Redis within 5 seconds (cache TTL = 5s on `role:{userId}`).

### Layer 5 — Data at Rest
- PostgreSQL: `totp_secret_enc`, private keys, and any PII fields encrypted with AES-256-GCM. The encryption key is a Kubernetes Secret injected at runtime.
- S3: Server-side encryption (SSE-S3 or SSE-KMS). Bucket policy blocks public access.
- Redis: TLS in-transit (Redis 6+ TLS). AUTH password required. No sensitive plaintext beyond cached QR data.

### Layer 6 — Input Validation
- All REST inputs validated with Spring Validation (`@Valid`, `@NotBlank`, `@Pattern`).
- Parameterised JPQL/JPA queries — no string concatenation SQL.
- All strings destined for chaincode sanitised (strip control chars, length-bounded).
- S3 file uploads: content-type validation, max 10MB per file, virus scan hook (ClamAV sidecar).

### Layer 7 — Blockchain Identity
- Every chaincode invocation is signed by the submitting org's Fabric identity certificate.
- GovernmentMSP peer acts as independent endorser for regulatory read operations.
- Chaincode enforces MSP identity checks (`ctx.clientIdentity.getMSPID()`) before any write.

### Layer 8 — Audit
- `audit_log` receives an immutable entry for every state-changing API call.
- Audit log partitioned monthly; partitions are write-only (no UPDATE/DELETE permissions granted to app user).
- Consumer scans logged without PII (only approximate location, token, timestamp).

---

## Deployment Architecture

### Kubernetes Workloads

```
Namespace: pharmatrust

Deployments:
  pharmatrust-backend     (Spring Boot, replicas: 3)
  pharmatrust-frontend    (React/Nginx, replicas: 2)
  pharmatrust-redis       (Redis 7, replicas: 1 + Sentinel)
  pharmatrust-postgres    (PostgreSQL 15, replicas: 1 primary + 1 replica)

StatefulSets:
  fabric-orderer          (Hyperledger Fabric orderer)
  fabric-peer-manufacturer
  fabric-peer-cfagent
  fabric-peer-distributor
  fabric-peer-medstore
  fabric-peer-government  (new)

CronJobs:
  expiry-checker          (daily 08:00 UTC, Spring Boot @Scheduled)

Services:
  backend-svc             ClusterIP :8080
  frontend-svc            ClusterIP :3000
  redis-svc               ClusterIP :6379
  postgres-svc            ClusterIP :5432
  orderer-svc             ClusterIP :7050
  peer-*-svc              ClusterIP per peer

Ingress:
  pharmatrust-ingress     (NGINX, TLS, routes /api/* → backend, /* → frontend)

ConfigMaps:
  fabric-connection-profile
  app-config

Secrets:
  jwt-rsa-keypair
  aes-encryption-key
  db-credentials
  redis-auth
  s3-credentials
  sendgrid-api-key
  twilio-credentials
  openai-api-key
  fabric-admin-certs
```

### Dockerfiles

| Image | Base | Build |
|---|---|---|
| `pharmatrust/backend` | `eclipse-temurin:21-jre-alpine` | Maven multi-stage |
| `pharmatrust/frontend` | `node:20-alpine` + `nginx:alpine` | React build → Nginx |
| `pharmatrust/chaincode` | `hyperledger/fabric-nodeenv:2.5` | npm install |

### AWS Services

| Service | Purpose |
|---|---|
| EKS | Kubernetes cluster |
| ALB | Load balancer / TLS termination |
| RDS PostgreSQL 15 | Managed database with Multi-AZ |
| ElastiCache Redis | Managed Redis cluster |
| S3 | Lab reports, certificates |
| ACM | TLS certificates |
| CloudWatch | Logs, metrics, alarms |
| ECR | Container image registry |

### Mermaid Deployment Diagram

```mermaid
graph TD
    Browser -->|HTTPS/WSS| ALB[AWS ALB]
    ALB --> Ingress[NGINX Ingress]
    Ingress -->|/api/*| Backend[Spring Boot x3]
    Ingress -->|/*| Frontend[React/Nginx x2]
    Backend --> PG[(RDS PostgreSQL)]
    Backend --> RC[(ElastiCache Redis)]
    Backend --> S3[(AWS S3)]
    Backend --> Fabric[Hyperledger Fabric Network]
    Backend --> SendGrid[SendGrid]
    Backend --> Twilio[Twilio]
    Backend --> OpenAI[OpenAI API]
    Fabric --> Orderer
    Fabric --> Peer_Mfr
    Fabric --> Peer_CF
    Fabric --> Peer_Dist
    Fabric --> Peer_Store
    Fabric --> Peer_Gov
```



---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

---

### Property 1: Password storage is always hashed

*For any* user registration with any valid input, the password stored in PostgreSQL must be a bcrypt hash (cost ≥ 12) and must never equal the plaintext password.

**Validates: Requirements 1.2, 1.9**

---

### Property 2: Registration rejects invalid input without partial record creation

*For any* registration request that omits a required field or uses an already-registered email, the system must return a 4xx error and no new user record must exist in PostgreSQL afterwards.

**Validates: Requirements 1.3**

---

### Property 3: JWT structure is correct for any valid login

*For any* valid user credential pair, th