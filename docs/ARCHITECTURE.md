# RazorRecover Architecture

## Overview

RazorRecover uses a dual-service architecture separating payment ingestion, recovery decisioning, and PostgreSQL persistence (FastAPI) from the web application shell and tRPC proxy layer (Node/Express + Vite/React).

```
┌─────────────────────────┐
│   React + Vite Client   │  (Port 3000)
│   TypeScript + Tailwind │
└───────────┬─────────────┘
            │
            ├──── Bearer JWT (REST) ──────────────────────┐
            │                                             ▼
            │                                  ┌──────────────────────┐
            └─── tRPC / Express ──────────────►│   FastAPI Backend    │ (Port 8000)
                 (Forwards Bearer JWT)         │  SQLAlchemy + Pyd.   │
                 Optional MySQL/Drizzle        └───┬──────────────┬───┘
                                                   │              │
                                                   ▼              ▼
                                          ┌─────────────┐  ┌──────────────┐
                                          │ PostgreSQL  │  │   Razorpay   │
                                          │razor_recover│  │ PaymentLinks │
                                          └─────────────┘  └──────▲───────┘
                                                                  │
                                           POST /webhooks/razorpay│ (HMAC-SHA256)
                                           ───────────────────────┘

Optional Background Worker:
  Celery Beat / Worker ──► Redis ──► app.tasks.run_due_recovery_tasks ──► PostgreSQL + Razorpay
```

## Authentication & Authorization Flow

1. Users register (`POST /api/auth/signup`) or log in (`POST /api/auth/login`) against PostgreSQL `users` (bcrypt password hashing + sliding-window login rate limiting).
2. FastAPI issues an HS256 JWT signed with `JWT_SECRET` from environment configuration (`sub` = `users.id`).
3. The React client stores the JWT and sends it in `Authorization: Bearer <token>` both to FastAPI directly (`client/src/lib/api.ts`) and to Express/tRPC (`client/src/main.tsx`).
4. Express verifies the JWT (`server/_core/sdk.ts`) and forwards the token (`server/fastapiClient.ts`) to FastAPI.
5. FastAPI enforces authentication (`get_current_user_from_token`) and strict merchant ownership (`get_authorized_case` / `accessible_cases_filter`), returning `401` for unauthenticated requests and `403` for cross-merchant or quarantined (`user_id = NULL`) access by non-admin users.

### Quarantine & Webhook Merchant Mapping

- Legacy rows in `revenue_cases` with `user_id IS NULL` are **quarantined** so only `role = "admin"` users may inspect them.
- Incoming `payment.failed` webhooks resolve ownership in order:
  1. `payload.account_id` matched against `users.razorpay_account_id`
  2. Validated `payment.notes.merchant_user_id` / `user_id`
  3. Configured `DEFAULT_WEBHOOK_USER_ID`
- Unmapped `payment.failed` webhooks fail safely with HTTP `422` (`status = FAILED`) instead of creating `NULL`-owned cases.

## Currency & Unit Conventions

- **PostgreSQL (`revenue_cases`):** Stores `amount`, `expected_recovery`, and `recovered_amount` in **INR Rupees** (`float`).
- **Razorpay APIs:** Always receive **integer paise** (`100` paise = `₹1.00`) via `inr_to_paise()` in `app/services/currency.py`.
- **Webhook ingestion:** Converts Razorpay paise payloads into INR Rupees via `paise_to_inr()`.
- **Frontend:** `PaymentsPage` receives `amountPaise` (`formatMoney` divides by `100`); all other recovery views operate consistently in INR Rupees.

## Webhook Lifecycle & Idempotency

1. `POST /webhooks/razorpay` reads the raw request body and verifies `X-Razorpay-Signature` against `WEBHOOK_SECRET` using constant-time `hmac.compare_digest`.
2. Events are tracked in `webhook_events` with `status` (`RECEIVED` → `PROCESSING` → `PROCESSED` | `FAILED`), `processing_started_at`, `retry_count`, `last_error`, and `processed_at`.
3. Row-level locking (`SELECT ... FOR UPDATE`) prevents concurrent workers from double-processing fresh `PROCESSING` events; events stuck in `PROCESSING` longer than `WEBHOOK_PROCESSING_TIMEOUT_SECONDS` (default `300`s) are recovered automatically up to `MAX_WEBHOOK_RETRIES` (5).
4. Failed events (`status = FAILED`, `processed = False`) can be safely retried up to `MAX_WEBHOOK_RETRIES` (5), while already-`PROCESSED` events return `{"status": "already_processed"}`.
5. `payment_link.paid` and `payment.captured` idempotently transition cases to `RECOVERED`; subsequent `payment.failed` events cannot downgrade a `RECOVERED` case.

## Recovery Engine & Scheduling

- **Scoring (`app/services/decision_engine.py`):** Deterministic rule-based scoring (`calculate_recovery_score`) combining failure reason classification (retryable vs non-retryable), payment value tier, and prior failure count. *(No trained ML model is used in production inference; `ml/*.py` are placeholder scripts.)*
- **Policy Guardrails (`app/services/policy_engine.py`, `app/services/recovery_policy.py`):** Enforces `max_attempts`, high-value manual approval (`APPROVAL_REQUIRED` above ₹10,000), minimum probability threshold (`0.60`), cooldown checks, and terminal state guards (`STOPPED`, `RECOVERED`, `EXPIRED`).
- **State Machine (`app/services/recovery_state.py`):** Validates allowed transitions between the 11 lifecycle states.
- **Adaptive Backoff & Scheduler (`app/services/adaptive_recovery.py`, `app/services/scheduler.py`, `app/tasks.py`):** Schedules follow-up retries with exponential backoff (`6h → 12h → 24h`, capped at `72h`) and processes due `ACTION_QUEUED` cases via Celery/Redis or `POST /recovery/scheduler/run`.
