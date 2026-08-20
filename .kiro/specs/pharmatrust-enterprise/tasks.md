# PharmaTrust Enterprise — Implementation Tasks

## Group 1: Project Scaffolding

- [ ] Task 1: Initialize Spring Boot backend project
  Scaffold a Spring Boot 3.x + Java 21 project using Maven with modules for web, security, data-jpa, validation, websocket, and scheduling. Configure application.yml profiles for dev and prod. Set up the package structure: controllers, services, repositories, models, dto, config, security, events, and scheduled.
  _Requirements: 19.1_

- [ ] Task 2: Initialize React/TypeScript frontend project
  Create a React 18 + TypeScript app with Vite (or CRA fallback). Install and configure Tailwind CSS, Framer Motion, Redux Toolkit + RTK Query, React Router v6, Socket.io-client, and Recharts. Set up folder structure: components, pages, store, hooks, utils, types, and assets.
  _Requirements: 18.1, 18.7_

- [ ] Task 3: Initialize Hyperledger Fabric Java chaincode project
  Create a Maven project for the `PharmaContract` Java chaincode using the `fabric-chaincode-java` SDK. Define the project structure with contract class, data models (MedicineBatch, QRToken, OwnershipRecord), and unit test scaffolding with JUnit 5.
  _Requirements: 19.1_


## Group 2: Database Schema

- [ ] Task 4: Create PostgreSQL migration scripts (Flyway/Liquibase)
  Write ordered migration files creating all tables defined in the design: `organisations`, `users`, `batches`, `batch_documents`, `qr_tokens`, `ownership_records`, `complaints`, `notifications`, `notification_preferences`, `ai_analyses`, `audit_log` (partitioned by month), and `refresh_tokens`. Add indexes on foreign keys and high-cardinality query columns (email, batch_number, token, owner_msp, created_at).
  _Requirements: 3.4, 4.4, 5.3, 11.1, 15.5_

- [ ] Task 5: Configure JPA entities and Spring Data repositories
  Create JPA entity classes mapped to every PostgreSQL table. Implement Spring Data JPA repositories with custom JPQL queries for: batch lookups by owner/status, QR token lineage traversal, paginated audit log reads, and notification deduplication checks. Ensure all queries are parameterised (no string concatenation).
  _Requirements: 17.4, 17.8_


## Group 3: Authentication & RBAC

- [ ] Task 6: Implement user registration and bcrypt password hashing
  Build the `POST /api/v1/auth/register` endpoint. Validate all required fields, reject duplicate emails with a 400 response, hash passwords with bcrypt (cost factor ≥ 12), persist the user to PostgreSQL, and emit an audit log entry. Return a 201 success response within 3 seconds.
  _Requirements: 1.2, 1.3, 1.9_

- [ ] Task 7: Implement JWT RS256 login, refresh, and logout
  Generate an RS256 key pair (stored as a Kubernetes Secret). Implement `POST /login` to validate credentials and issue a 15-minute JWT plus a 7-day refresh token stored as an HttpOnly + Secure + SameSite=Strict cookie. Implement `POST /refresh` to rotate the refresh token. Implement `POST /logout` to revoke the refresh token in PostgreSQL and add the JTI to the Redis blocklist with a 15-minute TTL.
  _Requirements: 1.4, 1.7, 1.8_

- [ ] Task 8: Implement TOTP MFA setup and verification
  Build `POST /api/v1/auth/mfa/setup` to generate a TOTP secret, encrypt it with AES-256-GCM, store the ciphertext in the `users.totp_secret_enc` column, and return a provisioning URI for authenticator apps. Build `POST /api/v1/auth/mfa/verify` to decrypt the secret, validate the TOTP code, and complete the login flow by issuing the JWT only on success.
  _Requirements: 1.6, 17.6_

- [ ] Task 9: Implement Spring Security RBAC filter chain and rate limiting
  Configure Spring Security with a JWT authentication filter that validates RS256 tokens, extracts role and mspId claims, and populates the SecurityContext. Apply `@PreAuthorize` annotations on every service method. Implement Redis-based rate limiting middleware: 20 req/min/IP on auth endpoints, 60 req/min/IP on public QR scan, and 100 req/min/user on all other endpoints. Implement IP-based login lockout (5 failures in 10 minutes → 15-minute block).
  _Requirements: 1.5, 1.10, 2.1, 2.2, 17.3_


## Group 4: Hyperledger Fabric Chaincode (Java)

- [ ] Task 10: Implement core batch and QR chaincode functions
  In `PharmaContract.java`, implement `registerBatch` (validates uniqueness, writes BATCH-{id} to world state, emits `BatchRegistered`), `registerQR` (creates QR-{token}, links to batch, sets ownerMSP), `getBatch`, `getQRToken`, `getBatchHistory`, and `getOwnershipRecords`. Enforce `ctx.clientIdentity.getMSPID()` checks so only ManufacturerMSP may call write functions.
  _Requirements: 3.1, 3.2, 3.6, 4.1, 4.4, 4.5_

- [ ] Task 11: Implement QR splitting chaincode function
  Implement `splitQR(parentToken, childTokens[], quantities[])` in Java chaincode. Validate that the caller's MSP owns the parent token, that the sum of child quantities exactly equals the parent's `remainingQuantity`, and that the parent is not already used. Set `parent.remainingQuantity = 0`, create each child QR-{childToken_i} with the correct parent linkage and quantity, and emit the `QRSplit` event.
  _Requirements: 5.1, 5.2, 5.4_

- [ ] Task 12: Implement transfer, receipt confirmation, and sequence enforcement
  Implement `transferBatch` and `confirmReceipt` in chaincode. Enforce the hardcoded transfer sequence map (Manufacturer → CFAgent → Distributor → MedicalStore). Reject out-of-sequence transfers, transfers of EXPIRED/RECALLED/FROZEN batches. Write an OwnershipRecord (key: OWN-{txId}) for every transfer. Emit `BatchTransferred` and confirm via `confirmReceipt` updating status to RECEIVED.
  _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

- [ ] Task 13: Implement governance and alert chaincode functions
  Implement `freezeBatch`, `recallBatch`, `approveBatch`, `rejectBatch`, `raiseAlert`, `resolveAlert`, `markExpiryWarning`, `markExpired`, `scanQR`, `getAllAlerts`, and `getBatchesByOwner`. Enforce GovernmentMSP identity for freeze/recall/approve/reject. `scanQR` marks token as used and emits `QRScanned`; if already used, flag as counterfeit. Emit the correct chaincode event for each function as defined in the design.
  _Requirements: 4.3, 6.4, 6.5, 7.2, 10.3, 10.4, 11.4, 12.3, 13.3, 13.4_


## Group 5: Batch Registration & Document Upload

- [ ] Task 14: Implement BatchService and batch registration API
  Build `POST /api/v1/batches` (Manufacturer only). Validate all required fields; reject if expiry date is fewer than 30 days from manufacturing date. Submit the `registerBatch` chaincode transaction, write the PostgreSQL batch record with status MANUFACTURED and the returned tx hash, and return within 10 seconds.
  _Requirements: 3.1, 3.2, 3.4, 3.5_

- [ ] Task 15: Implement S3 document upload for lab reports and certificates
  Build `POST /api/v1/batches/{id}/upload-docs`. Validate file content-type (PDF/image), enforce a 10 MB per-file limit and a maximum of 10 files per batch, and generate a pre-signed S3 URL for each upload. Store the S3 key and URL in the `batch_documents` PostgreSQL table and link the document hash to the batch's blockchain record.
  _Requirements: 3.3, 12.1, 17.4, 19.4_


## Group 6: Master QR Generation

- [ ] Task 16: Implement Master QR generation service and API
  Build `POST /api/v1/qr/generate-master` (Manufacturer only). Check PostgreSQL and blockchain that no Master QR already exists for the batch. Compute `token = HMAC-SHA256(SERVER_QR_SECRET, batchNumber:MASTER:null:qty:ts:nonce)` where the secret is loaded AES-256-GCM-decrypted at startup. Submit `registerQR` chaincode tx, persist the token to `qr_tokens`, generate a QR image (base64), and return `{ token, qrImageBase64, blockchainTxHash }` within 5 seconds.
  _Requirements: 4.1, 4.2, 4.4, 4.5_


## Group 7: QR Splitting System

- [ ] Task 17: Implement QR split service — validation and token generation
  Build the split validation layer in `QRService`. Verify that the caller's MSP owns the parent token (blockchain check). Verify that `sum(splits.quantity) == parent.remainingQuantity`. Verify the caller's MSP is one of CFAgentMSP, DistributorMSP, or MedicalStoreMSP. For each child quantity `q_i`, compute `childToken_i = HMAC-SHA256(secret, batchNumber:CHILD:parentToken:q_i:ts:nonce_i)`.
  _Requirements: 5.1, 5.2, 5.4_

- [ ] Task 18: Implement QR split chaincode submission and persistence
  After token generation, submit the `splitQR` chaincode transaction with parent token, all child tokens, and their quantities. On success, insert each child into `qr_tokens` with `parent_token_id` set, and generate a QR image (base64) for each child. Return the array `[{ childToken, quantity, qrImageBase64 }]` within 15 seconds. Handle partial failures atomically — roll back PostgreSQL inserts if chaincode tx fails.
  _Requirements: 5.1, 5.3_

- [ ] Task 19: Implement QR lineage ancestry traversal API
  Build `GET /api/v1/qr/{token}/lineage`. Walk the `parent_token_id` chain in PostgreSQL to any depth (O(depth) queries), retrieving token, quantity, ownerMSP, creation timestamp, and blockchain tx hash at each level. Assemble and return the full ancestor array from the requested token up to the Master QR and originating batch. Used internally by the consumer scan flow.
  _Requirements: 5.3, 5.5, 7.1_


## Group 8: Supply Chain Transfer & Tracking

- [ ] Task 20: Implement TransferService and transfer initiation API
  Build `POST /api/v1/transfers` (owner MSP only). Submit `transferBatch` chaincode tx, write an `ownership_records` PostgreSQL row (status: pending), and dispatch a transfer notification via NotificationService. Build `POST /api/v1/transfers/{id}/confirm` for the recipient to call `confirmReceipt` on the blockchain and update PostgreSQL status to confirmed.
  _Requirements: 6.2, 6.3_

- [ ] Task 21: Implement supply chain tracking endpoint
  Build `GET /api/v1/transfers/batch/{batchNumber}` returning current owner, current location, full transfer history with blockchain tx hashes, and a rendered shipment timeline. Response must be assembled within 3 seconds by joining PostgreSQL `ownership_records` with blockchain history.
  _Requirements: 6.6_


## Group 9: Consumer QR Verification

- [ ] Task 22: Implement public QR scan endpoint with counterfeit detection
  Build `POST /api/v1/qr/scan` (no auth). Check Redis hot-cache first (`qr:cache:{token}`); on miss call chaincode `getQRToken`. If `isUsed == true`, return `COUNTERFEIT_DETECTED` with first-scan timestamp and asynchronously trigger a CRITICAL complaint + stakeholder notifications within 60 seconds. If batch status is RECALLED or EXPIRED, return the appropriate warning. Otherwise call `scanQR` chaincode tx (marks token used), fetch lineage, attach stored AI summary, log to audit_log (no PII), and return `{ authentic: true, batch, transferHistory, aiSummary, lineage }` within 5 seconds.
  _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_


## Group 10: AI Composition Analysis & Recall Recommendation

- [ ] Task 23: Implement AI composition analysis service and API
  Build `POST /api/v1/ai/analyze-composition` (Manufacturer, Drug Inspector). Call the OpenAI API with the composition string, parse the structured response into ingredient list, percentage assessment, risk level (LOW/MEDIUM/HIGH/CRITICAL), and plain-language health explanation. Return within 15 seconds. If the API errors or times out, return a descriptive error without blocking batch registration. Flag any active ingredient exceeding standard therapeutic percentage by more than 20% as HIGH risk. Persist every analysis to the `ai_analyses` table linked to the batch.
  _Requirements: 8.1, 8.2, 8.3, 8.5, 8.6_

- [ ] Task 24: Implement AI recall recommendation engine
  Build `POST /api/v1/ai/recall-recommendation` (Inspector, GovAdmin). Evaluate the batch against all four recall trigger conditions: CRITICAL composition risk, expired medicine in active supply, abnormal lab results, and three or more open complaints. Generate a structured recall recommendation (batch number, trigger reason, affected quantity, current owners, recommended action). Dispatch notifications to GovAdmin and all relevant Inspectors within 2 minutes. Run this evaluation automatically on every new batch registration and every complaint submission.
  _Requirements: 9.1, 9.2, 9.3, 9.5_


## Group 11: Expiry Alert System

- [ ] Task 25: Implement expiry checker cron job and status transitions
  Implement a Spring `@Scheduled` job (daily 08:00 UTC) that queries all active PostgreSQL batches. For each batch expiring within 30 days, send Email + SMS + In-App notifications to the current owner (batch number, medicine name, expiry date, days remaining). Use Redis key `expiry:notified:{batchId}` with TTL 86400s to prevent duplicate notifications within 24 hours. When a batch's expiry date is reached, invoke `markExpired` chaincode tx, update PostgreSQL status to EXPIRED, and emit a WebSocket toast to all users in the owning org's room.
  _Requirements: 10.1, 10.2, 10.3, 10.5, 10.6_


## Group 12: Complaint & Alert System

- [ ] Task 26: Implement ComplaintService and complaint lifecycle APIs
  Build `POST /api/v1/complaints` to persist a complaint in PostgreSQL and invoke `raiseAlert` on the blockchain within 5 seconds. Build `PUT /{id}/acknowledge` and `PUT /{id}/resolve` (Inspector, GovAdmin) to call `resolveAlert` on-chain and update PostgreSQL. If a complaint type is RECALL and severity is CRITICAL, the chaincode must immediately set batch status to RECALLED. Dispatch notifications to batch owner, GovAdmin, and relevant Inspectors on every new complaint. Auto-escalate any unacknowledged CRITICAL/HIGH complaint after 24 hours by notifying GovAdmin.
  _Requirements: 11.1, 11.2, 11.3, 11.4, 11.6_


## Group 13: Drug Inspector Dashboard & Controls

- [ ] Task 27: Implement InspectorService and inspector API endpoints
  Build all `/api/v1/inspector` endpoints. `POST /lab-test/{batchNumber}` — upload file to S3, record URL in PostgreSQL, link hash on blockchain. `POST /approve/{batchNumber}` — call `approveBatch` chaincode, update inspectionStatus, notify batch owner. `POST /reject/{batchNumber}` — call `rejectBatch` chaincode (FROZEN + REJECTED), notify all stakeholders. `POST /emergency/{batchNumber}` — call `freezeBatch`, broadcast system-wide notification, create HIGH-priority complaint. `GET /dashboard` — return batches pending inspection, frozen batches, and open complaints in the inspector's jurisdiction.
  _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5_


## Group 14: Government Admin Dashboard & Controls

- [ ] Task 28: Implement GovernmentAdminService and admin API endpoints
  Build all `/api/v1/admin` endpoints. `GET /dashboard` — aggregate stats (total batches, transfers, open complaints, active recalls, counterfeit events), refreshed every 30 seconds via Redis cache. `POST /companies/{id}/approve` and `/suspend` — update organisation status, revoke all JWT tokens for the company's users within 30 seconds (Redis blocklist + role cache eviction). `POST /recall/{batchNumber}` — invoke `recallBatch` chaincode + notify all stakeholders within 2 minutes. `POST /freeze/{batchNumber}` — invoke `freezeBatch`. `GET /analytics/export` — generate and return a CSV file within 10 seconds.
  _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5_


## Group 15: Blockchain Explorer

- [ ] Task 29: Implement BlockExplorerService and explorer API endpoints
  Build all `/api/v1/explorer` endpoints. `GET /blocks` — return all blocks in reverse-chronological order (number, hash, previous hash, tx count, timestamp). `GET /blocks/{blockNum}` — full block detail with all transactions (tx ID, chaincode function, redacted arguments, endorsing MSPs, digital signatures). `GET /transactions/search` — search by batch number, QR token, org MSP, or date range within 5 seconds. `GET /integrity-check` — verify the SHA-256 hash chain of all blocks and flag any break. All endpoints are read-only; no write operations permitted.
  _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5_


## Group 16: Real-Time Notifications (WebSocket + Email + SMS)

- [ ] Task 30: Implement Fabric event listener and Redis pub/sub fan-out
  Implement `FabricEventListenerService` that subscribes to the `pharma-channel` event hub on `peer0.government.pharmatrust.com:11051`. On each chaincode event (BatchRegistered, BatchTransferred, QRScanned, AlertRaised, RecallTriggered, etc.), publish a message to the Redis channel `pharma:events:{orgId}` with event type and payload. Decouple event production from delivery so listener failures do not block the main request path.
  _Requirements: 15.2_

- [ ] Task 31: Implement WebSocket gateway and multi-channel notification dispatcher
  Configure Spring WebSocket with STOMP. On user connection, join the user to their org room (`ws:room:{orgId}`) and personal room (`user:{userId}`). Subscribe to Redis pub/sub and fan out to the correct rooms. Implement `EmailDispatcher` (SendGrid) and `SMSDispatcher` (Twilio) with `RetryTemplate` (3 attempts: immediate, +30s, +120s; on final failure write to audit_log). Before dispatching any notification, check Redis dedup key `notif:dedup:{userId}:{eventType}:{resourceId}` with 5-minute NX/EX window. Persist all in-app notifications to PostgreSQL.
  _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 15.6_

- [ ] Task 32: Implement notification preferences API
  Build `GET /api/v1/notifications/preferences` and `PUT /api/v1/notifications/preferences` to read and update rows in `notification_preferences`. The dispatcher must honour per-user, per-event-type channel toggles (email_enabled, sms_enabled, in_app_enabled) before sending. Build `GET /api/v1/notifications` (paginated notification history) and `PUT /api/v1/notifications/{id}/read`.
  _Requirements: 15.3_


## Group 17: Analytics Dashboard

- [ ] Task 33: Implement AnalyticsService and analytics API endpoints
  Build all `/api/v1/analytics` endpoints. `GET /summary` — role-appropriate KPIs (Manufacturer: batch statuses and transfer volumes; CFAgent/Distributor/MedStore: throughput; Inspector: inspection pass/fail rates; GovAdmin: system-wide stats). `GET /counterfeit-trend` — daily/weekly/monthly time series. `GET /batch-status` — status breakdown pie/bar data. `GET /heatmap` — geographic alert data by region. Cache all responses in Redis for 5 minutes (`analytics:{type}:{role}`); auto-refresh on cache expiry.
  _Requirements: 16.1, 16.2, 16.3, 16.5_


## Group 18: Security Controls

- [ ] Task 34: Implement AES-256-GCM encryption, security headers, and audit logging
  Build an `EncryptionService` that wraps AES-256-GCM for encrypting `totp_secret_enc`, private keys, and the `SERVER_QR_SECRET`; the encryption key is injected from the Kubernetes Secret `aes-encryption-key`. Configure Spring Security to add all required HTTP security headers to every response (CSP `default-src 'self'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Strict-Transport-Security: max-age=31536000; includeSubDomains`). Implement an `AuditLogService` that appends an immutable entry to `audit_log` for every state-changing API call, including actor identity, role, operation, resource type/ID, outcome, IP address, and timestamp. Ensure the database role has INSERT-only permission on `audit_log`.
  _Requirements: 17.1, 17.4, 17.7, 17.8_


## Group 19: UI/UX — React Components

- [ ] Task 35: Build authentication pages (Login, Register, MFA)
  Implement `/login` page with email/password form, TOTP code step (conditional on `mfa_enabled`), loading/error states via RTK Query, and redirect to role-dispatched dashboard on success. Implement `/register` page with role selector and organisation details. Wire refresh token rotation and logout to the Redux auth slice.
  _Requirements: 18.1, 18.6_

- [ ] Task 36: Build role-dispatched dashboard shell and navigation
  Implement the `/dashboard` layout shell with a sidebar/topbar that renders only the routes accessible to the authenticated user's role. Add `<ThemeToggle>` (dark/light mode, persisted to localStorage) and `<NotificationBell>` (real-time WebSocket toast + unread badge backed by RTK Query). Wrap all page transitions with Framer Motion (≤ 400ms, respects `prefers-reduced-motion`).
  _Requirements: 18.1, 18.2, 18.6_

- [ ] Task 37: Build batch registration and document upload UI
  Implement `/dashboard/batches/new` with a multi-step form: batch details, AI composition analysis panel (`<AIAnalysisPanel>` showing risk level and health explanation before submission), and document upload (drag-and-drop, S3 pre-signed URL, up to 10 files). Display blockchain tx hash on success.
  _Requirements: 8.6, 18.3_

- [ ] Task 38: Build QR generation and split wizard UI
  Implement `/dashboard/qr/generate` showing the Master QR image with download and print actions. Implement `/dashboard/qr/split` as a `<QRSplitWizard>` multi-step wizard: enter parent token (or scan via `<QRScanner>`), define split quantities with a running total validation, confirm, and display generated child QR images for download.
  _Requirements: 18.4, 5.1_

- [ ] Task 39: Build supply chain timeline, batch detail, and public scan pages
  Implement `/dashboard/batches/:id` with a `<SupplyChainTimeline>` (Framer Motion animated, showing each transfer stage, actor, timestamp, blockchain hash). Implement `/scan/:token` (public) showing authenticity result, batch info, lineage, and AI safety summary. Implement `<QRScanner>` supporting device camera on mobile and manual token entry on desktop.
  _Requirements: 18.3, 18.4, 7.1, 7.2, 7.3_

- [ ] Task 40: Build inspector panel, admin dashboard, and blockchain explorer UI
  Implement `/dashboard/inspector` with batch inspection controls (approve/reject/freeze/emergency), lab result upload, and complaint list with colour-coded severity badges. Implement `/dashboard/admin` with `<CompanyManager>`, recall/freeze controls, AI risk report feed, and `<HeatMap>` (Leaflet.js geographic visualisation). Implement `/dashboard/explorer` as `<BlockExplorerView>` — block cards linked by hash, search bar, integrity check indicator, and transaction detail modal. Implement `/dashboard/analytics` with Recharts bar, line, and Sankey charts plus CSV export button.
  _Requirements: 12.5, 13.1, 13.6, 14.1, 16.1, 16.2, 18.8_


## Group 20: Docker & Kubernetes Deployment

- [ ] Task 41: Write Dockerfiles for all service images
  Write a multi-stage `Dockerfile` for the Spring Boot backend (Maven build → `eclipse-temurin:21-jre-alpine` runtime, non-root user). Write a multi-stage `Dockerfile` for the React frontend (Node 20 build → `nginx:alpine` with a hardened nginx.conf). Write a `Dockerfile` for the Java chaincode image (`hyperledger/fabric-nodeenv:2.5` base). Ensure each image builds independently and pins exact dependency versions.
  _Requirements: 19.1_

- [ ] Task 42: Write Kubernetes manifests and Hyperledger Fabric network config
  Write Kubernetes manifests in `k8s/` for: `Deployment` (pharmatrust-backend ×3, pharmatrust-frontend ×2), `StatefulSet` (fabric-orderer, fabric-peer-manufacturer, fabric-peer-cfagent, fabric-peer-distributor, fabric-peer-medstore, fabric-peer-government), `CronJob` (expiry-checker daily 08:00 UTC), `Service`, `Ingress` (NGINX, TLS, `/api/*` → backend, `/*` → frontend), `ConfigMap` (fabric connection profile, app-config), and `Secret` (jwt-rsa-keypair, aes-encryption-key, db-credentials, redis-auth, s3-credentials, sendgrid-api-key, twilio-credentials, openai-api-key, fabric-admin-certs). Add liveness and readiness probes to every Deployment/StatefulSet. Update `configtx.yaml` and `crypto-config.yaml` to include GovernmentMSP as the fifth organisation on `pharma-channel`.
  _Requirements: 19.2, 19.3, 19.5, 19.6_

