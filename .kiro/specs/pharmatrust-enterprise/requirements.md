# Requirements Document

## Introduction

PharmaTrust Enterprise is a full-stack, production-grade platform that prevents counterfeit medicines and delivers end-to-end supply chain transparency from manufacturer to patient. It replaces and extends the existing Node.js/Next.js demo with a Spring Boot + React/TypeScript architecture backed by Hyperledger Fabric, PostgreSQL, Redis, AWS S3, and AI-powered analysis via OpenAI. The system serves seven distinct roles — Manufacturer, C&F Agent, Distributor, Medical Store, Drug Inspector, Government Admin, and Consumer — each with strictly scoped access and dedicated dashboards.

---

## Glossary

- **System**: The PharmaTrust Enterprise platform as a whole.
- **Platform**: Synonym for System.
- **Blockchain**: The Hyperledger Fabric network running the pharma chaincode.
- **Batch**: A registered quantity of a single medicine, identified by a unique batch number.
- **Master_QR**: A single cryptographically signed QR code generated for a Batch by the Manufacturer.
- **Child_QR**: A QR code split from a Master_QR or from another Child_QR by a supply-chain actor, representing a subset of the parent's quantity.
- **QR_Token**: The unique, signed identifier embedded in a Master_QR or Child_QR.
- **Supply_Chain**: The ordered sequence Manufacturer → C&F Agent → Distributor → Medical Store.
- **Transfer**: Movement of a Batch or Child_QR from one Supply_Chain actor to the next.
- **Ownership_Record**: An immutable blockchain ledger entry documenting a Transfer.
- **Chaincode**: The Hyperledger Fabric smart-contract deployed on the Blockchain.
- **Drug_Inspector**: A government-authorised officer who can inspect, freeze, and approve/reject Batches.
- **Government_Admin**: The highest-privilege role; can monitor everything, approve/suspend companies, and trigger recalls.
- **Consumer**: An end-user who scans a QR code to verify authenticity; has no write access to the Platform.
- **AI_Engine**: The integration layer communicating with the OpenAI API for composition analysis, risk detection, health explanation, and recall recommendations.
- **Expiry_Alert**: A notification dispatched 30 days before a Batch's expiry date.
- **Recall**: A platform-wide action that blocks a Batch from further transfer and notifies all stakeholders.
- **Complaint**: A structured report raised by any stakeholder describing a quality, tampering, expiry, or other supply-chain problem.
- **Audit_Log**: An append-only record of every privileged action taken by any user.
- **JWT**: JSON Web Token used for stateless authentication.
- **RBAC**: Role-Based Access Control governing which roles may invoke which operations.
- **MFA**: Multi-Factor Authentication (TOTP-based second factor).
- **AES**: AES-256-GCM symmetric encryption used for sensitive data at rest.
- **Redis**: In-memory cache used for session rate-limiting, QR token look-ups, and real-time pub/sub.
- **S3**: AWS S3 object storage used for lab report and certificate uploads.
- **Notification_Service**: The subsystem responsible for dispatching Email, SMS, and In-App notifications.
- **Blockchain_Explorer**: The read-only government view of all Fabric blocks, transactions, and digital signatures.
- **Analytics_Dashboard**: Role-specific visualisations of supply-chain statistics and counterfeit rates.
- **Heat_Map**: A geographic visualisation of medicine flow and alert concentrations.

---

## Requirements

---

### Requirement 1: User Authentication and Session Management

**User Story:** As any platform user, I want to securely register, log in, and manage my session, so that only authorised individuals can access role-appropriate features.

#### Acceptance Criteria

1. THE System SHALL enforce RBAC with exactly seven roles: Manufacturer, C&F Agent, Distributor, Medical Store, Drug Inspector, Government Admin, and Consumer.
2. WHEN a new user submits a valid registration form with name, email, password, role, and organisation details, THE System SHALL create a user account, hash the password with bcrypt (cost factor ≥ 12), and return a success response within 3 seconds.
3. IF a registration request omits any required field or supplies an email already in use, THEN THE System SHALL return a descriptive 400-level error without creating a partial record.
4. WHEN a user submits valid credentials, THE System SHALL issue a signed JWT (RS256, 15-minute expiry) and a refresh token (HttpOnly cookie, 7-day expiry) within 2 seconds.
5. IF a login attempt fails five consecutive times from the same IP within 10 minutes, THEN THE System SHALL block further attempts from that IP for 15 minutes and log the event to the Audit_Log.
6. WHERE MFA is enabled for an account, THE System SHALL require a valid TOTP code before issuing the JWT.
7. WHEN a refresh token is presented before expiry, THE System SHALL issue a new JWT and rotate the refresh token.
8. WHEN a user logs out, THE System SHALL invalidate the refresh token server-side and instruct the client to clear the HttpOnly cookie.
9. THE System SHALL store all passwords as bcrypt hashes; THE System SHALL never store or log plaintext passwords.
10. THE System SHALL rate-limit the authentication endpoint to 20 requests per minute per IP using Redis.

---

### Requirement 2: Role-Based Access Control (RBAC)

**User Story:** As a platform operator, I want every API endpoint and UI route protected by role checks, so that no user can perform actions outside their authorised scope.

#### Acceptance Criteria

1. THE System SHALL enforce role verification on every protected API endpoint via a JWT middleware layer before any business logic executes.
2. WHEN a request carries a JWT whose role claim does not permit the requested operation, THE System SHALL return HTTP 403 and record the denied access attempt in the Audit_Log.
3. THE System SHALL restrict Batch registration, Master_QR generation, and lab report uploads to the Manufacturer role.
4. THE System SHALL restrict Child_QR splitting to the C&F Agent, Distributor, and Medical Store roles, each only for Batches currently in their ownership.
5. THE System SHALL restrict batch freezing, lab test uploads, and emergency alerts to the Drug Inspector role.
6. THE System SHALL restrict company approval/suspension, system-wide recalls, and Blockchain_Explorer access to the Government Admin role.
7. THE Consumer role SHALL be permitted to scan a QR_Token and receive authenticity and supply-chain data; THE Consumer role SHALL NOT be permitted to write any data to the Platform.
8. THE System SHALL propagate role changes to Redis within 5 seconds so that revoked access is enforced on the next token validation.

---

### Requirement 3: Medicine Batch Registration

**User Story:** As a Manufacturer, I want to register medicine batches on the Blockchain, so that every batch has an immutable origin record before it enters the supply chain.

#### Acceptance Criteria

1. WHEN a Manufacturer submits a valid batch registration form (batch number, medicine name, composition, manufacturing date, expiry date, quantity, manufacturer name), THE System SHALL write a Batch record to the Blockchain and return the transaction hash within 10 seconds.
2. IF a batch number already exists on the Blockchain, THEN THE Chaincode SHALL reject the transaction and THE System SHALL surface a descriptive error to the Manufacturer.
3. THE System SHALL allow a Manufacturer to upload up to 10 lab reports and certificates per Batch as PDF/image files to S3; THE System SHALL store the S3 URLs in the Batch's PostgreSQL record.
4. WHEN a Batch is successfully registered, THE System SHALL write a corresponding PostgreSQL record with status MANUFACTURED and link it to the Blockchain transaction hash.
5. THE System SHALL validate that the expiry date is at least 30 days after the manufacturing date; IF this condition is not met, THEN THE System SHALL reject the registration with a descriptive error.
6. WHEN a Batch is registered, THE Chaincode SHALL emit a BatchRegistered event that the backend subscribes to and records in the Audit_Log.

---

### Requirement 4: Master QR Code Generation

**User Story:** As a Manufacturer, I want to generate a single Master QR for each Batch, so that the batch has one tamper-evident, one-time-use digital identity.

#### Acceptance Criteria

1. WHEN a Manufacturer requests a Master_QR for a registered Batch, THE System SHALL generate a cryptographically signed QR_Token (HMAC-SHA256 with a server-side secret), embed it in a QR image, register it on the Blockchain, and return the QR image to the Manufacturer within 5 seconds.
2. THE System SHALL permit exactly one Master_QR per Batch; IF a Master_QR already exists for a Batch, THEN THE System SHALL reject any further Master_QR generation request for that Batch.
3. THE Chaincode SHALL mark a QR_Token as used upon its first scan, making subsequent scans of the same token return a counterfeit warning.
4. THE System SHALL store the QR_Token, its parent Batch number, its isUsed status, and its creation timestamp in both PostgreSQL and the Blockchain.
5. WHEN a Master_QR is generated, THE System SHALL record an Ownership_Record on the Blockchain associating the QR_Token with the Manufacturer's MSP identity.

---

### Requirement 5: QR Splitting System

**User Story:** As a C&F Agent (or Distributor or Medical Store), I want to split a received shipment into Child QRs, so that sub-quantities can be distributed independently while full parent-child traceability is maintained on the Blockchain.

#### Acceptance Criteria

1. WHEN an authorised supply-chain actor submits a split request specifying a parent QR_Token and a list of child quantities that sum to the parent's remaining quantity, THE System SHALL generate one Child_QR per requested quantity, cryptographically link each Child_QR to its parent QR_Token on the Blockchain, and return the Child_QR images within 15 seconds.
2. THE Chaincode SHALL enforce that the sum of child quantities equals the parent's remaining quantity; IF the sums do not match, THEN THE Chaincode SHALL reject the transaction.
3. THE System SHALL store parent-child relationships in a dedicated PostgreSQL table and on the Blockchain so that full ancestor lineage is queryable at any depth.
4. THE System SHALL restrict Child_QR creation to the actor who currently owns the parent QR_Token on the Blockchain.
5. WHEN a Child_QR is scanned by a Consumer, THE System SHALL return the full ancestor chain from the Child_QR up to and including the Master_QR and the originating Batch.
6. WHEN a Child_QR is transferred to the next supply-chain stage, THE System SHALL record an Ownership_Record on the Blockchain identical in structure to a Batch Transfer.

---

### Requirement 6: Supply Chain Transfer and Tracking

**User Story:** As a supply-chain actor, I want to transfer a Batch or Child_QR to the next actor in the chain, so that ownership is recorded immutably and the shipment can be tracked in real time.

#### Acceptance Criteria

1. THE Chaincode SHALL permit Transfers only along the authorised sequence: Manufacturer → C&F Agent → Distributor → Medical Store; any out-of-sequence transfer attempt SHALL be rejected.
2. WHEN a transfer is initiated, THE System SHALL create an Ownership_Record on the Blockchain containing sender MSP, recipient MSP, QR_Token or batch number, timestamp, and optional transfer note.
3. WHEN the receiving actor confirms receipt, THE System SHALL update the Batch status to RECEIVED on both the Blockchain and PostgreSQL.
4. WHILE a Batch status is EXPIRY_WARNING or EXPIRED, THE Chaincode SHALL block all Transfer transactions for that Batch.
5. WHILE a Batch status is RECALLED or FROZEN, THE Chaincode SHALL block all Transfer transactions for that Batch.
6. THE System SHALL expose a real-time tracking endpoint returning the current owner, current location, full transfer history, blockchain transaction hashes, and shipment timeline for any Batch or Child_QR within 3 seconds.

---

### Requirement 7: Consumer QR Verification

**User Story:** As a Consumer, I want to scan a medicine's QR code with my phone, so that I can instantly verify authenticity and see the full supply chain journey.

#### Acceptance Criteria

1. WHEN a Consumer scans a valid, unused QR_Token, THE System SHALL return the full supply-chain history, current Batch status, authenticity result (GENUINE), and an AI safety summary within 5 seconds.
2. WHEN a Consumer scans a QR_Token that has already been used, THE System SHALL return a COUNTERFEIT_DETECTED result, the first-scan timestamp, and an instruction to report the medicine.
3. WHEN a Consumer scans a QR_Token for a Batch whose status is RECALLED or EXPIRED, THE System SHALL prominently display a RECALL or EXPIRED warning and instruct the Consumer not to use the medicine.
4. THE Consumer verification endpoint SHALL require no authentication and SHALL be publicly accessible.
5. THE System SHALL log every Consumer scan (QR_Token, timestamp, approximate location if provided) to the Audit_Log without storing personally identifiable information.
6. WHEN a Consumer scan detects a counterfeit, THE System SHALL automatically trigger a Complaint with severity CRITICAL and notify all stakeholders via the Notification_Service within 60 seconds.

---

### Requirement 8: AI Medicine Composition Analysis

**User Story:** As a Manufacturer or Drug Inspector, I want AI-powered analysis of a medicine's composition, so that abnormal ingredient percentages and safety risks are flagged before the batch enters the supply chain.

#### Acceptance Criteria

1. WHEN a user submits a composition string to the AI analysis endpoint, THE AI_Engine SHALL call the OpenAI API, parse the response, and return a structured analysis report containing: ingredient list, percentage assessment, risk level (LOW / MEDIUM / HIGH / CRITICAL), and a plain-language health explanation within 15 seconds.
2. IF the OpenAI API returns an error or times out, THEN THE System SHALL return a descriptive error to the caller and log the failure; THE System SHALL NOT block Batch registration due to AI unavailability.
3. THE AI_Engine SHALL flag any composition where a known active ingredient exceeds its standard therapeutic percentage by more than 20% as HIGH risk.
4. THE AI_Engine SHALL return a recall recommendation when the analysed composition matches patterns associated with documented adverse drug events in the prompt context.
5. THE System SHALL store every AI analysis result in PostgreSQL linked to the Batch record for auditing.
6. WHERE a composition analysis is requested during batch registration, THE System SHALL display the AI result to the user before the registration form is submitted but SHALL NOT require a positive AI result to complete registration.

---

### Requirement 9: AI Recall Recommendation

**User Story:** As a Government Admin or Drug Inspector, I want the AI engine to automatically detect dangerous patterns and recommend recalls, so that harmful medicines are removed from the supply chain before widespread harm occurs.

#### Acceptance Criteria

1. THE AI_Engine SHALL evaluate each registered Batch against recall trigger conditions: CRITICAL composition risk, expired medicine still in active supply, abnormal lab report results, and three or more open Complaints for the same Batch.
2. WHEN a recall trigger condition is detected, THE AI_Engine SHALL generate a structured recall recommendation containing: batch number, trigger reason, affected quantity, current owner(s), and recommended action.
3. WHEN THE AI_Engine produces a recall recommendation, THE System SHALL notify the Government Admin and all relevant Drug Inspectors via the Notification_Service within 2 minutes.
4. THE Government Admin SHALL be able to accept or dismiss a recall recommendation; WHEN accepted, THE System SHALL immediately invoke the Chaincode recall function, set Batch status to RECALLED, and broadcast a system-wide Complaint.
5. THE System SHALL run the AI recall evaluation on every newly registered Batch and on every Complaint submission.

---

### Requirement 10: Expiry Alert System

**User Story:** As any supply-chain stakeholder, I want to receive advance notifications when a Batch is approaching expiry, so that expired medicines are removed before they reach consumers.

#### Acceptance Criteria

1. THE System SHALL run a scheduled job daily at 08:00 UTC that queries all active Batches and identifies those expiring within 30 days.
2. WHEN a Batch is found to expire within 30 days, THE Notification_Service SHALL send Email, SMS, and In-App notifications to the current owner of the Batch containing the batch number, medicine name, expiry date, and days remaining.
3. WHEN a Batch's expiry date is reached, THE System SHALL invoke the Chaincode markExpired function, update the Batch status to EXPIRED, and block all further Transfers.
4. THE Chaincode SHALL reject any Transfer of a Batch whose status is EXPIRED.
5. WHEN a Batch transitions to EXPIRY_WARNING status, THE System SHALL emit an in-app toast notification to all currently connected users in the owning organisation's room via the WebSocket layer.
6. THE System SHALL NOT send duplicate expiry notifications for the same Batch within a 24-hour window; duplicate suppression SHALL be implemented using Redis.

---

### Requirement 11: Complaint and Alert System

**User Story:** As any stakeholder, I want to raise a structured complaint or alert against a Batch, so that problems are broadcast across the network and require acknowledgment from responsible parties.

#### Acceptance Criteria

1. WHEN a stakeholder submits a Complaint with batch number, type (QUALITY / TAMPERING / EXPIRY / RECALL / OTHER), severity (LOW / MEDIUM / HIGH / CRITICAL), and description, THE System SHALL persist the Complaint in PostgreSQL and record it on the Blockchain within 5 seconds.
2. WHEN a Complaint is submitted, THE Notification_Service SHALL dispatch Email, SMS, and In-App notifications to the current Batch owner, the Government Admin, and any Drug Inspector assigned to the Batch's region.
3. THE System SHALL require acknowledgment of every CRITICAL or HIGH-severity Complaint from the Batch's current owner within 24 hours; IF no acknowledgment is received, THEN THE System SHALL escalate automatically by notifying the Government Admin.
4. WHEN a Complaint's type is RECALL and its severity is CRITICAL, THE Chaincode SHALL immediately set the Batch status to RECALLED and block all Transfers.
5. THE System SHALL display all open Complaints in the relevant role dashboards with colour-coded severity indicators.
6. THE System SHALL allow a Drug Inspector or Government Admin to resolve a Complaint by submitting a resolution note; WHEN resolved, THE Chaincode SHALL update the alert status to RESOLVED.

---

### Requirement 12: Expiry and Freeze Controls for Drug Inspector

**User Story:** As a Drug Inspector, I want to inspect Batches, upload lab test results, and freeze distribution when violations are found, so that non-compliant medicines are immediately blocked from the supply chain.

#### Acceptance Criteria

1. WHEN a Drug Inspector uploads a lab test result file for a Batch, THE System SHALL store the file on S3, record the S3 URL in PostgreSQL, and link the result to the Batch on the Blockchain within 10 seconds.
2. WHEN a Drug Inspector approves a Batch after inspection, THE System SHALL update the Batch's inspection status to APPROVED on the Blockchain and notify the Batch's current owner via the Notification_Service.
3. WHEN a Drug Inspector rejects a Batch, THE System SHALL update the Batch status to FROZEN on the Blockchain, blocking all Transfers, and notify all stakeholders in the Batch's current supply-chain stage.
4. WHEN a Drug Inspector raises an emergency alert for a Batch, THE System SHALL immediately set the Batch status to FROZEN, broadcast a system-wide Notification_Service alert, and create a high-priority Complaint record.
5. THE System SHALL display a dedicated Drug Inspector dashboard showing all Batches pending inspection, all frozen Batches, and all open Complaints in the inspector's jurisdiction.

---

### Requirement 13: Government Admin Dashboard and Controls

**User Story:** As a Government Admin, I want a comprehensive monitoring and control dashboard, so that I can oversee the entire supply chain, act on AI recommendations, and enforce regulatory compliance.

#### Acceptance Criteria

1. THE Government Admin dashboard SHALL display aggregate statistics including total registered Batches, total Transfers, open Complaints, active recalls, and counterfeit detection events, refreshed at most every 30 seconds.
2. THE Government Admin SHALL be able to approve or suspend any registered company (Manufacturer, C&F Agent, Distributor, Medical Store); WHEN a company is suspended, THE System SHALL revoke all JWT tokens for that company's users and block new logins within 30 seconds.
3. THE Government Admin SHALL be able to initiate a system-wide recall for any Batch; WHEN a recall is initiated, THE Chaincode SHALL set the Batch status to RECALLED and THE Notification_Service SHALL alert all stakeholders within 2 minutes.
4. THE Government Admin SHALL be able to freeze any Batch via the UI; WHEN frozen, THE Chaincode SHALL reject all subsequent Transfer transactions for that Batch.
5. THE System SHALL provide the Government Admin with AI-generated risk reports for all active Batches, updated on each new Batch registration or Complaint submission.
6. THE Government Admin dashboard SHALL display a Heat_Map visualisation of medicine flows and alert concentrations by geographic region.

---

### Requirement 14: Blockchain Explorer

**User Story:** As a Government Admin, I want a read-only blockchain explorer, so that I can independently verify the immutability and integrity of all recorded transactions.

#### Acceptance Criteria

1. THE Blockchain_Explorer SHALL display all Fabric blocks in reverse-chronological order with block number, block hash, previous block hash, transaction count, and timestamp.
2. WHEN a Government Admin selects a block, THE Blockchain_Explorer SHALL display all transactions within that block including transaction ID, chaincode function name, input arguments (redacted where PII is present), endorsing organisation MSPs, and digital signatures.
3. THE Blockchain_Explorer SHALL allow the Government Admin to search transactions by batch number, QR_Token, organisation MSP, or date range and return results within 5 seconds.
4. THE Blockchain_Explorer SHALL verify the SHA-256 hash chain integrity of displayed blocks and visually indicate any chain break.
5. THE Blockchain_Explorer data SHALL be read-only; THE System SHALL not permit any write operation from the Blockchain_Explorer interface.

---

### Requirement 15: Real-Time Notifications

**User Story:** As any stakeholder, I want to receive real-time in-app, email, and SMS notifications for critical supply-chain events, so that I can respond immediately without polling.

#### Acceptance Criteria

1. THE Notification_Service SHALL support three channels: In-App (WebSocket), Email (SMTP/SendGrid), and SMS (Twilio or equivalent).
2. WHEN a Transfer is initiated, an alert is raised, a Batch expires, or a recall is triggered, THE Notification_Service SHALL dispatch notifications on all three channels to the relevant stakeholders within 60 seconds.
3. THE System SHALL allow each user to configure notification preferences (enable/disable each channel per event type); WHILE a channel is disabled for an event type, THE Notification_Service SHALL skip that channel for that user.
4. IF an Email or SMS delivery fails, THEN THE Notification_Service SHALL retry up to 3 times with exponential back-off before recording a failed delivery in the Audit_Log.
5. THE System SHALL persist all In-App notifications in PostgreSQL so that users can view notification history after reconnecting.
6. THE Notification_Service SHALL deduplicate identical notifications for the same user and event within a 5-minute window using Redis.

---

### Requirement 16: Analytics Dashboard

**User Story:** As a Government Admin, Drug Inspector, or supply-chain actor, I want an analytics dashboard with charts and statistics, so that I can monitor medicine flow, counterfeit rates, and supply-chain health.

#### Acceptance Criteria

1. THE Analytics_Dashboard SHALL display role-appropriate metrics: Manufacturer sees their Batch statuses and transfer volumes; C&F Agent, Distributor, and Medical Store see throughput for their stage; Drug Inspector sees inspection pass/fail rates; Government Admin sees system-wide statistics.
2. THE Analytics_Dashboard SHALL include: a counterfeit detection rate trend chart (daily/weekly/monthly), a medicine flow Sankey or timeline chart, a Batch status breakdown chart, and an alert frequency chart.
3. THE Analytics_Dashboard SHALL render charts using client-side charting with data fetched from the backend and cached in Redis for up to 5 minutes to reduce database load.
4. THE Analytics_Dashboard SHALL allow the Government Admin to export analytics data as CSV; WHEN an export is requested, THE System SHALL generate and return the CSV file within 10 seconds.
5. WHEN any chart data is older than 5 minutes in the Redis cache, THE System SHALL automatically refresh it from PostgreSQL on the next request.

---

### Requirement 17: Security Controls

**User Story:** As a platform operator, I want comprehensive security controls enforced at every layer, so that the system meets enterprise and government compliance standards.

#### Acceptance Criteria

1. THE System SHALL encrypt all sensitive data fields (private keys, secrets, PII where stored) at rest using AES-256-GCM before writing to PostgreSQL.
2. THE System SHALL enforce HTTPS for all client-server communication; THE System SHALL reject plaintext HTTP requests in production.
3. THE System SHALL implement rate limiting on all public-facing API endpoints (authentication: 20 req/min/IP; public QR scan: 60 req/min/IP; all others: 100 req/min/authenticated user) using Redis.
4. THE System SHALL append an immutable entry to the Audit_Log for every state-changing operation, including actor identity, timestamp, operation type, resource identifier, and outcome.
5. THE System SHALL sign every Blockchain transaction with the submitting organisation's Fabric identity certificate so that digital signatures can be independently verified in the Blockchain_Explorer.
6. WHERE MFA is enabled for an account, THE System SHALL require a valid TOTP code on every fresh login; the TOTP secret SHALL be stored AES-256-GCM encrypted in PostgreSQL.
7. THE System SHALL implement Content Security Policy, X-Frame-Options, and X-Content-Type-Options HTTP security headers on all responses.
8. THE System SHALL perform input validation and parameterised queries for all database operations to prevent SQL injection; THE System SHALL sanitise all user-supplied strings before embedding them in Blockchain transactions.

---

### Requirement 18: UI/UX — Premium Enterprise Design

**User Story:** As any platform user, I want a modern, responsive, visually premium interface with dark/light mode, so that the platform conveys trust and is usable across devices.

#### Acceptance Criteria

1. THE System SHALL provide a React/TypeScript frontend styled with Tailwind CSS, supporting dark mode and light mode toggled by the user; the selected theme SHALL be persisted in localStorage.
2. THE System SHALL use Framer Motion for page transitions and dashboard widget animations; all animations SHALL complete within 400 ms and SHALL respect the user's `prefers-reduced-motion` setting.
3. THE System SHALL render supply-chain journey visualisations as an interactive, animated timeline component showing each Transfer stage with actor, timestamp, and blockchain hash.
4. THE System SHALL include a QR scanner component operable via device camera on mobile browsers and via manual token entry on desktop.
5. THE System SHALL be fully responsive and usable on screens from 320 px to 4 K without horizontal scrolling; all interactive elements SHALL meet WCAG 2.1 AA touch-target size requirements.
6. THE System SHALL display role-specific navigation menus showing only the routes accessible to the authenticated user's role.
7. THE System SHALL use Redux Toolkit for global state management; all asynchronous API calls SHALL be handled via RTK Query with loading, error, and success states reflected in the UI.
8. THE System SHALL render an interactive Blockchain_Explorer visualisation using a block-chain diagram where each block is a card linked to the previous block's hash.

---

### Requirement 19: Infrastructure and Deployment

**User Story:** As a DevOps engineer, I want the entire platform deployable via Docker and Kubernetes on AWS, so that the system is scalable, observable, and recoverable.

#### Acceptance Criteria

1. THE System SHALL provide Dockerfiles for the Spring Boot backend, the React frontend, and the Hyperledger Fabric peers and orderer; each image SHALL be independently buildable and runnable.
2. THE System SHALL provide Kubernetes manifests (Deployment, Service, Ingress, ConfigMap, Secret) for all platform components.
3. THE System SHALL provide a Hyperledger Fabric network configuration for at least five organisations: ManufacturerMSP, CFAgentMSP, DistributorMSP, MedicalStoreMSP, and GovernmentMSP.
4. THE System SHALL use AWS S3 for lab report and certificate file storage; S3 bucket policies SHALL restrict public access and require IAM-authenticated pre-signed URL access.
5. THE System SHALL use Redis for JWT token blocklist management, rate-limit counters, notification deduplication, and analytics cache; Redis data SHALL be persisted with AOF (append-only file) mode enabled.
6. WHEN a backend pod crashes, Kubernetes SHALL restart it within 30 seconds; liveness and readiness probes SHALL be configured for every deployment.
