-- Second-round security, merchant isolation, and webhook reliability migration.
-- Backward-compatible and non-destructive: safe to run repeatedly against razor_recover.
-- Preserves all existing rows; leaves legacy user_id IS NULL cases quarantined.

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS role VARCHAR(32) DEFAULT 'merchant' NOT NULL,
    ADD COLUMN IF NOT EXISTS razorpay_account_id VARCHAR(64);

CREATE UNIQUE INDEX IF NOT EXISTS ix_users_razorpay_account_id
    ON users (razorpay_account_id)
    WHERE razorpay_account_id IS NOT NULL;

ALTER TABLE webhook_events
    ADD COLUMN IF NOT EXISTS processing_started_at TIMESTAMP;

UPDATE webhook_events
SET processing_started_at = received_at
WHERE status = 'PROCESSING' AND processing_started_at IS NULL;

CREATE INDEX IF NOT EXISTS ix_webhook_events_processing_started_at
    ON webhook_events (processing_started_at);
