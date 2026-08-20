-- PharmaTrust Enterprise — Initial Schema
-- V1: Core tables

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ─── ORGANISATIONS ───────────────────────────────────────────────
CREATE TABLE organisations (
    id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(200) NOT NULL,
    type        VARCHAR(50)  NOT NULL CHECK (type IN ('MANUFACTURER','CF_AGENT','DISTRIBUTOR','MEDICAL_STORE','GOVERNMENT','INSPECTOR_BODY')),
    msp_id      VARCHAR(100) NOT NULL UNIQUE,
    status      VARCHAR(20)  NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACTIVE','SUSPENDED')),
    region      VARCHAR(100),
    address     TEXT,
    license_no  VARCHAR(100),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ─── USERS ────────────────────────────────────────────────────────
CREATE TABLE users (
    id              UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(200) NOT NULL,
    email           VARCHAR(255) NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    role            VARCHAR(30)  NOT NULL CHECK (role IN ('MANUFACTURER','CF_AGENT','DISTRIBUTOR','MEDICAL_STORE','DRUG_INSPECTOR','GOVERNMENT_ADMIN','CONSUMER')),
    organisation_id UUID         REFERENCES organisations(id) ON DELETE SET NULL,
    msp_id          VARCHAR(100),
    fabric_identity VARCHAR(200),
    totp_secret_enc BYTEA,
    mfa_enabled     BOOLEAN      NOT NULL DEFAULT false,
    is_active       BOOLEAN      NOT NULL DEFAULT true,
    last_login_at   TIMESTAMPTZ,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX idx_users_email        ON users(email);
CREATE INDEX idx_users_organisation ON users(organisation_id);
CREATE INDEX idx_users_role         ON users(role);

-- ─── REFRESH TOKENS ──────────────────────────────────────────────
CREATE TABLE refresh_tokens (
    id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash  VARCHAR(256) NOT NULL UNIQUE,
    expires_at  TIMESTAMPTZ  NOT NULL,
    revoked     BOOLEAN      NOT NULL DEFAULT false,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX idx_rt_user_id    ON refresh_tokens(user_id);
CREATE INDEX idx_rt_token_hash ON refresh_tokens(token_hash);

-- ─── BATCHES ─────────────────────────────────────────────────────
CREATE TABLE batches (
    id                  UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_number        VARCHAR(100) NOT NULL UNIQUE,
    medicine_name       VARCHAR(200) NOT NULL,
    composition         TEXT         NOT NULL,
    manufacturer_id     UUID         REFERENCES organisations(id),
    manufacturing_date  DATE         NOT NULL,
    expiry_date         DATE         NOT NULL,
    quantity            INTEGER      NOT NULL CHECK (quantity > 0),
    status              VARCHAR(30)  NOT NULL DEFAULT 'MANUFACTURED'
                        CHECK (status IN ('MANUFACTURED','IN_TRANSIT','RECEIVED','EXPIRY_WARNING','EXPIRED','FROZEN','RECALLED')),
    blockchain_tx_hash  VARCHAR(128),
    current_owner_msp   VARCHAR(100),
    inspection_status   VARCHAR(20)  NOT NULL DEFAULT 'PENDING'
                        CHECK (inspection_status IN ('PENDING','APPROVED','REJECTED')),
    master_qr_generated BOOLEAN      NOT NULL DEFAULT false,
    expiry_notified_at  TIMESTAMPTZ,
    created_by          UUID         REFERENCES users(id),
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT chk_expiry_after_mfg CHECK (expiry_date > manufacturing_date + INTERVAL '30 days')
);

CREATE INDEX idx_batches_batch_number    ON batches(batch_number);
CREATE INDEX idx_batches_status          ON batches(status);
CREATE INDEX idx_batches_current_owner   ON batches(current_owner_msp);
CREATE INDEX idx_batches_expiry          ON batches(expiry_date);
CREATE INDEX idx_batches_manufacturer    ON batches(manufacturer_id);

-- ─── BATCH DOCUMENTS ─────────────────────────────────────────────
CREATE TABLE batch_documents (
    id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id    UUID         NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
    doc_type    VARCHAR(50)  NOT NULL CHECK (doc_type IN ('LAB_REPORT','CERTIFICATE','OTHER')),
    file_name   VARCHAR(300) NOT NULL,
    s3_key      VARCHAR(500) NOT NULL,
    s3_url      VARCHAR(500) NOT NULL,
    file_size   BIGINT,
    mime_type   VARCHAR(100),
    uploaded_by UUID         REFERENCES users(id),
    uploaded_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX idx_bdoc_batch_id ON batch_documents(batch_id);

-- ─── QR TOKENS ───────────────────────────────────────────────────
CREATE TABLE qr_tokens (
    id               UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    token            VARCHAR(256) NOT NULL UNIQUE,
    token_type       VARCHAR(10)  NOT NULL CHECK (token_type IN ('MASTER','CHILD')),
    batch_id         UUID         NOT NULL REFERENCES batches(id),
    parent_token_id  UUID         REFERENCES qr_tokens(id),
    quantity         INTEGER      NOT NULL CHECK (quantity > 0),
    remaining_qty    INTEGER      NOT NULL CHECK (remaining_qty >= 0),
    is_used          BOOLEAN      NOT NULL DEFAULT false,
    hmac_signature   VARCHAR(256) NOT NULL,
    blockchain_key   VARCHAR(200),
    owner_msp        VARCHAR(100),
    created_by       UUID         REFERENCES users(id),
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    scanned_at       TIMESTAMPTZ,
    scan_location    VARCHAR(200),
    CONSTRAINT chk_remaining_lte_qty CHECK (remaining_qty <= quantity),
    CONSTRAINT chk_child_has_parent  CHECK (token_type = 'MASTER' OR parent_token_id IS NOT NULL)
);

CREATE INDEX idx_qr_token       ON qr_tokens(token);
CREATE INDEX idx_qr_batch_id    ON qr_tokens(batch_id);
CREATE INDEX idx_qr_parent      ON qr_tokens(parent_token_id);
CREATE INDEX idx_qr_owner       ON qr_tokens(owner_msp);

-- ─── OWNERSHIP RECORDS ───────────────────────────────────────────
CREATE TABLE ownership_records (
    id                  UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id            UUID         REFERENCES batches(id),
    qr_token_id         UUID         REFERENCES qr_tokens(id),
    from_msp            VARCHAR(100) NOT NULL,
    to_msp              VARCHAR(100) NOT NULL,
    quantity            INTEGER,
    transfer_note       TEXT,
    blockchain_tx_hash  VARCHAR(128),
    initiated_by        UUID         REFERENCES users(id),
    confirmed_by        UUID         REFERENCES users(id),
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
    confirmed_at        TIMESTAMPTZ
);

CREATE INDEX idx_own_batch_id    ON ownership_records(batch_id);
CREATE INDEX idx_own_qr_token_id ON ownership_records(qr_token_id);
CREATE INDEX idx_own_from_msp    ON ownership_records(from_msp);
CREATE INDEX idx_own_to_msp      ON ownership_records(to_msp);
CREATE INDEX idx_own_created_at  ON ownership_records(created_at);

-- ─── COMPLAINTS ──────────────────────────────────────────────────
CREATE TABLE complaints (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id            UUID        REFERENCES batches(id),
    raised_by           UUID        REFERENCES users(id),
    complaint_type      VARCHAR(20) NOT NULL CHECK (complaint_type IN ('QUALITY','TAMPERING','EXPIRY','RECALL','DAMAGE','TEMPERATURE','PACKAGING','COUNTERFEIT','OTHER')),
    severity            VARCHAR(10) NOT NULL CHECK (severity IN ('LOW','MEDIUM','HIGH','CRITICAL')),
    description         TEXT        NOT NULL,
    status              VARCHAR(20) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','ACKNOWLEDGED','RESOLVED','ESCALATED')),
    blockchain_alert_id VARCHAR(128),
    acknowledged_by     UUID        REFERENCES users(id),
    acknowledged_at     TIMESTAMPTZ,
    resolved_by         UUID        REFERENCES users(id),
    resolved_at         TIMESTAMPTZ,
    resolution_note     TEXT,
    escalated_at        TIMESTAMPTZ,
    auto_escalate_at    TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_comp_batch_id  ON complaints(batch_id);
CREATE INDEX idx_comp_status    ON complaints(status);
CREATE INDEX idx_comp_severity  ON complaints(severity);
CREATE INDEX idx_comp_raised_by ON complaints(raised_by);

-- ─── NOTIFICATIONS ────────────────────────────────────────────────
CREATE TABLE notifications (
    id            UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_type    VARCHAR(50)  NOT NULL,
    title         VARCHAR(200) NOT NULL,
    body          TEXT         NOT NULL,
    channel       VARCHAR(10)  NOT NULL CHECK (channel IN ('IN_APP','EMAIL','SMS')),
    status        VARCHAR(15)  NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','SENT','FAILED','READ')),
    retry_count   INTEGER      NOT NULL DEFAULT 0,
    dedup_key     VARCHAR(300),
    related_batch UUID         REFERENCES batches(id),
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    sent_at       TIMESTAMPTZ,
    read_at       TIMESTAMPTZ
);

CREATE INDEX idx_notif_user_id    ON notifications(user_id);
CREATE INDEX idx_notif_status     ON notifications(status);
CREATE INDEX idx_notif_event_type ON notifications(event_type);
CREATE INDEX idx_notif_created_at ON notifications(created_at);

-- ─── NOTIFICATION PREFERENCES ─────────────────────────────────────
CREATE TABLE notification_preferences (
    user_id        UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_type     VARCHAR(50) NOT NULL,
    email_enabled  BOOLEAN     NOT NULL DEFAULT true,
    sms_enabled    BOOLEAN     NOT NULL DEFAULT true,
    in_app_enabled BOOLEAN     NOT NULL DEFAULT true,
    PRIMARY KEY (user_id, event_type)
);

-- ─── AI ANALYSES ─────────────────────────────────────────────────
CREATE TABLE ai_analyses (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id            UUID        REFERENCES batches(id),
    requested_by        UUID        REFERENCES users(id),
    composition         TEXT        NOT NULL,
    risk_level          VARCHAR(10) NOT NULL CHECK (risk_level IN ('LOW','MEDIUM','HIGH','CRITICAL')),
    ingredient_list     JSONB,
    concerns            JSONB,
    interactions        JSONB,
    health_explanation  TEXT,
    recommendation      TEXT,
    recall_recommended  BOOLEAN     NOT NULL DEFAULT false,
    recall_reason       TEXT,
    raw_response        TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_ai_batch_id   ON ai_analyses(batch_id);
CREATE INDEX idx_ai_risk_level ON ai_analyses(risk_level);

-- ─── AUDIT LOG (partitioned monthly) ─────────────────────────────
CREATE TABLE audit_log (
    id            BIGSERIAL,
    actor_id      UUID,
    actor_role    VARCHAR(50),
    operation     VARCHAR(100) NOT NULL,
    resource_type VARCHAR(50),
    resource_id   VARCHAR(200),
    outcome       VARCHAR(10)  NOT NULL CHECK (outcome IN ('SUCCESS','DENIED','FAILED')),
    ip_address    INET,
    details       JSONB,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
) PARTITION BY RANGE (created_at);

-- Create initial partitions
CREATE TABLE audit_log_default PARTITION OF audit_log DEFAULT;

CREATE INDEX idx_audit_actor      ON audit_log(actor_id);
CREATE INDEX idx_audit_operation  ON audit_log(operation);
CREATE INDEX idx_audit_created_at ON audit_log(created_at);
CREATE INDEX idx_audit_resource   ON audit_log(resource_type, resource_id);
