-- Backward-compatible, non-destructive PostgreSQL hardening migration
-- Safe to run repeatedly on an existing razor_recover database.

ALTER TABLE revenue_cases
    ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id);

ALTER TABLE webhook_events
    ADD COLUMN IF NOT EXISTS status VARCHAR(32) DEFAULT 'RECEIVED' NOT NULL,
    ADD COLUMN IF NOT EXISTS retry_count INTEGER DEFAULT 0 NOT NULL,
    ADD COLUMN IF NOT EXISTS last_error TEXT,
    ADD COLUMN IF NOT EXISTS processed_at TIMESTAMP;

UPDATE webhook_events
SET status = CASE WHEN processed THEN 'PROCESSED' ELSE 'FAILED' END,
    processed_at = CASE WHEN processed AND processed_at IS NULL THEN received_at ELSE processed_at END
WHERE status = 'RECEIVED';

CREATE INDEX IF NOT EXISTS ix_revenue_cases_user_id ON revenue_cases (user_id);
CREATE INDEX IF NOT EXISTS ix_revenue_cases_status ON revenue_cases (status);
CREATE INDEX IF NOT EXISTS ix_revenue_cases_payment_id ON revenue_cases (payment_id);
CREATE INDEX IF NOT EXISTS ix_revenue_cases_recovery_link_id ON revenue_cases (recovery_link_id);
CREATE INDEX IF NOT EXISTS ix_revenue_cases_customer_id ON revenue_cases (customer_id);
CREATE INDEX IF NOT EXISTS ix_audit_logs_case_id ON audit_logs (case_id);
CREATE INDEX IF NOT EXISTS ix_audit_logs_created_at ON audit_logs (created_at);
CREATE INDEX IF NOT EXISTS ix_webhook_events_status ON webhook_events (status);
