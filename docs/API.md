# RazorRecover API Documentation

Base URL (local FastAPI): `http://localhost:8000`  
Interactive OpenAPI / Swagger UI: `http://localhost:8000/docs`

---

## Public Endpoints

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | Service status message |
| `GET` | `/health` | Public | Health check (`{"status": "healthy"}`) |
| `POST` | `/api/auth/signup` (`/register`) | Public | Register merchant user (bcrypt password validation) |
| `POST` | `/api/auth/login` | Public (Rate-limited) | Authenticate user and return HS256 JWT (`429` on brute-force threshold) |
| `POST` | `/webhooks/razorpay` | Razorpay HMAC-SHA256 | Ingest `payment.failed`, `payment_link.paid`, `payment.captured`, and other events |

---

## Protected Endpoints (`Authorization: Bearer <token>`)

### Authentication
- `GET /api/auth/me` — Current authenticated user profile.

### Dashboard & Analytics
- `GET /api/dashboard/stats` — Scoped summary metrics (`revenue_at_risk`, `expected_recovery`, `revenue_recovered`, `recovery_rate`, `failed_payments`, `active_cases`, `recovery_attempts`, `successful_recoveries`, `manual_reviews`, `stopped_cases`).
- `GET /api/dashboard/recovery-performance` — Aggregated recovery metrics grouped by `failure_reason`.

### Revenue Cases
- `GET /api/revenue-cases?limit=200&offset=0` — List accessible revenue cases ordered by creation date.
- `GET /api/revenue-cases/{case_id}` — Detailed revenue case (`404` if missing, `403` if owned by another merchant).
- `GET /cases/{case_id}` — Legacy case detail alias (same auth/ownership enforcement).

### Recovery Operations & Scheduler
- `GET /api/recovery/queue` — Cases grouped into `HIGH_PRIORITY`, `STANDARD`, `MANUAL_REVIEW`, `WAITING`, `STOPPED`.
- `POST /recovery/cases/{case_id}/execute` — Execute bounded recovery action (creates Razorpay payment link); accepts optional `{ action_type, note, approve_manual_review }`.
- `POST /recovery/cases/{case_id}/approve` — Approve an `APPROVAL_REQUIRED` case (`RECOMMENDED`).
- `POST /recovery/cases/{case_id}/re-evaluate` — Re-score and schedule next retry with exponential backoff (`AWAITING_PAYMENT` / `EXECUTION_FAILED`).
- `POST /recovery/cases/{case_id}/stop` — Permanently stop recovery (`STOPPED`) with optional `{ note }`.
- `GET /recovery/scheduler/status` — Inspect queued and due recovery cases.
- `POST /recovery/scheduler/run` — Execute due `ACTION_QUEUED` cases.

### Customers, Audit Logs, Webhooks & AI Copilot
- `GET /api/customers?search=...` — Customer-level failure & recovery aggregates.
- `GET /api/customers/{customer_id}` — Customer profile, payment history, cases, and audit timeline (`404` if missing).
- `GET /api/audit-logs?case_id=&actor=&action=&limit=200&offset=0` — Filtered audit trail scoped to accessible cases.
- `GET /api/webhooks?limit=200&offset=0` — Sanitized webhook event ledger & health summary.
- `POST /api/copilot/ask` — Query AI Copilot (`{ message }`) with Gemini/OpenAI or deterministic PostgreSQL fallback.
- `POST /api/test/payment-link` — Development-only test payment link trigger (disabled in `production`).

---

## Express / tRPC Gateway (`http://localhost:3000`)

- `POST /api/trpc/*` — Typed tRPC procedures (`auth`, `payments`, `customers`, `queue`, `intelligence`, `audit`, `integrations`, `webhooks`, `recovery`). Requires valid JWT/session for `protectedProcedure`.
- `POST /api/copilot` — Authenticated Copilot endpoint that delegates to FastAPI `/api/copilot/ask` with local fallback.
