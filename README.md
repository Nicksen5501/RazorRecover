# RazorRecover

**AI-Assisted Payment Failure Detection & Revenue Recovery Platform**

RazorRecover helps merchants detect failed payments from Razorpay webhooks, evaluate recovery probability using a rule-based decision engine, enforce safety and manual-approval guardrails, generate bounded Razorpay recovery payment links, track outcomes, and maintain a traceable audit trail.

---

## Problem Statement

Online businesses lose revenue to transient payment failures (gateway timeouts, issuer downtime, temporary card declines) without visibility into which failed payments are worth pursuing, when to retry, or which cases require manual review.

## Solution

RazorRecover captures real-time payment failure signals via verified Razorpay webhooks, scores each case with transparent policy rules, groups cases into actionable operational queues, generates tracked recovery payment links, and reconciles successful payments automatically back into PostgreSQL.

---

## Main Features

- **Revenue Recovery Dashboard:** Real-time metrics for revenue at risk, recovered revenue, recovery rate, and active cases.
- **Payment & Case Management:** Searchable payment ledger, 11-state recovery lifecycle tracking, and bulk status actions.
- **Customer Intelligence:** Customer-level exposure, recovered totals, and failure timelines.
- **Recovery Queue & Adaptive Scheduling:** Prioritized lanes (`High Priority`, `Standard`, `Manual Review`, `Waiting`, `Stopped`), cooldowns, attempt limits, exponential backoff retries, and Celery/Redis task support.
- **Recovery Intelligence & Analytics:** Failure breakdowns by reason, amount range, customer, time window, and repetition frequency.
- **AI Copilot:** Operational Q&A grounded in live PostgreSQL cases and audit logs (supports Gemini/OpenAI with a deterministic rule-based fallback when provider keys are absent or unavailable).
- **Razorpay Webhooks & Reconciliation:** HMAC-SHA256 signature verification, row-locked idempotent ingestion (`RECEIVED` / `PROCESSING` / `PROCESSED` / `FAILED`), safe retry handling, and automatic recovery completion on `payment_link.paid` and `payment.captured`.
- **Audit Logs & Authentication:** Bcrypt password hashing, rate-limited login, HS256 JWT auth, merchant-scoped case authorization, and preserved actor/reason audit trails.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Radix UI, Recharts, Wouter, TanStack Query
- **Frontend Server:** Node.js, Express, tRPC, Drizzle ORM (MySQL schema available)
- **Backend:** Python 3.13, FastAPI, SQLAlchemy, Pydantic, Celery, Redis
- **Databases:** PostgreSQL (`razor_recover` for FastAPI), MySQL (Drizzle schema for Express)
- **Payments:** Razorpay Python SDK & Webhooks
- **Testing:** Pytest (backend), Vitest (frontend)

---

## Folder Structure

```
RazorRecover/
├── .github/workflows/ci.yml        # GitHub Actions CI for backend & frontend
├── backend/razor-recover/
│   ├── backend/
│   │   ├── app/
│   │   │   ├── api/                # FastAPI routers (auth, cases, recovery, customers, copilot, webhooks)
│   │   │   ├── cli/                # Admin provisioning & verified Razorpay account linking CLI
│   │   │   ├── database/           # SQLAlchemy engine & session management
│   │   │   ├── evaluation/         # Decision engine evaluation metrics helper
│   │   │   ├── models/             # PostgreSQL ORM models
│   │   │   ├── razorpay/           # Razorpay SDK client & payment links wrapper
│   │   │   ├── services/           # Decision/policy engines, currency utils, scheduler, copilot
│   │   │   ├── webhooks/           # HMAC-verified Razorpay webhook receiver
│   │   │   ├── config.py           # Pydantic settings loaded from .env
│   │   │   ├── main.py             # FastAPI application entrypoint
│   │   │   └── tasks.py            # Celery worker & beat schedule
│   │   ├── tests/                  # Pytest unit & integration suite
│   │   ├── pytest.ini
│   │   ├── requirements.txt
│   │   └── .env.example
│   └── ml/                         # Placeholder ML scripts (not used in runtime inference)
├── database/
│   ├── razorrecover_db.sql         # Initial SQL dump
│   └── migrations/                 # Idempotent SQL migrations (001, 002)
├── docs/
│   ├── ARCHITECTURE.md
│   └── API.md
├── frontend/website-preview/
│   ├── client/                     # React + Vite SPA
│   ├── server/                     # Express + tRPC server & Vitest tests
│   ├── drizzle/                    # Drizzle ORM schema & migrations
│   ├── package.json
│   ├── pnpm-lock.yaml              # Single frontend lockfile (pnpm)
│   └── .env.example
├── LICENSE
└── README.md
```

---

## Environment Setup

1. **Backend environment:** Copy `backend/razor-recover/backend/.env.example` to `backend/razor-recover/backend/.env` and configure:
   - `DATABASE_URL` (PostgreSQL)
   - `JWT_SECRET` (strong random secret, minimum 16 chars / 32+ recommended)
   - `ALLOWED_ORIGINS` (e.g. `http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001`)
   - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `WEBHOOK_SECRET` (Razorpay Test Mode keys recommended for development)
   - Optional: `ENVIRONMENT`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `REDIS_URL`, `RATE_LIMIT_LOGIN_MAX_ATTEMPTS`, `RATE_LIMIT_LOGIN_WINDOW_SECONDS`, `WEBHOOK_PROCESSING_TIMEOUT_SECONDS`, `DEFAULT_WEBHOOK_USER_ID` (dev/test only; forbidden in production)

2. **Frontend / Express environment:** Copy `frontend/website-preview/.env.example` to `frontend/website-preview/.env` and configure:
   - `PORT=3000`
   - `BACKEND_URL=http://127.0.0.1:8000`
   - `VITE_API_BASE_URL=http://localhost:8000`
   - `JWT_SECRET` (matching the backend `JWT_SECRET`)
   - Optional: `DATABASE_URL` (MySQL connection if enabling Drizzle-backed persistence)

> Never commit `.env` files or place backend secrets inside `VITE_` variables.

---

## Local Startup Instructions

### 1. Database Setup (PostgreSQL)
Ensure PostgreSQL is running locally on port `5432` and create the `razor_recover` database if it does not already exist:
```bash
createdb -h localhost -p 5432 razor_recover
```
On a fresh empty database, starting FastAPI once creates the base tables automatically via `Base.metadata.create_all` (or you can load `database/razorrecover_db.sql`). If upgrading an existing database, apply the idempotent additive migrations:
```bash
psql -h localhost -p 5432 -d razor_recover -f database/migrations/001_security_and_webhook_hardening.sql
psql -h localhost -p 5432 -d razor_recover -f database/migrations/002_second_round_hardening.sql
```

### 2. FastAPI Backend (Port 8000)
Make sure `backend/razor-recover/backend/.env` is configured before starting Uvicorn:
```bash
cd backend/razor-recover/backend
python3 -m venv venv
./venv/bin/pip install -r requirements.txt
./venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
```
- API Docs: `http://localhost:8000/docs`
- Health Check: `http://localhost:8000/health`

### 3. Frontend & Express/tRPC Server (Port 3000)
Requires Node.js (v20/v22+) and `pnpm` (`10.4.1` via Corepack or `npm i -g pnpm@10.4.1`):
```bash
cd frontend/website-preview
pnpm install
pnpm dev
```
- Web App: `http://localhost:3000/` (automatically uses the next free port such as `3001` if `3000` is occupied)

### 4. Redis & Celery Background Worker / Scheduler
Start local Redis via Docker:
```bash
docker run -d --name razorrecover-redis -p 6379:6379 redis:7-alpine
```
Set `REDIS_URL=redis://127.0.0.1:6379/0` in `backend/razor-recover/backend/.env` (or export in the shell), then start the Celery worker and beat scheduler:
```bash
cd backend/razor-recover/backend
REDIS_URL=redis://127.0.0.1:6379/0 ./venv/bin/celery -A app.tasks.celery_app worker --loglevel=info
REDIS_URL=redis://127.0.0.1:6379/0 ./venv/bin/celery -A app.tasks.celery_app beat --loglevel=info
```

### 5. Provisioning the First Admin & Binding Verified Razorpay Accounts (Server CLI Only)
Public `/api/auth/signup` always assigns `role="merchant"` and rejects self-promotion fields. Regular merchants cannot self-claim `razorpay_account_id` via the API (`403`). Provision administrators or bind verified Razorpay account IDs exclusively from trusted server CLI access (or via an authenticated admin account):
```bash
cd backend/razor-recover/backend
./venv/bin/python -m app.cli.create_admin --username <admin_username> --email <admin_email>
# To promote an existing user instead of creating a new account:
./venv/bin/python -m app.cli.create_admin --username <existing_username> --email <existing_email> --promote-existing
# To bind a verified Razorpay account ID (acc_...) to an existing merchant without changing role:
./venv/bin/python -m app.cli.create_admin --username <merchant_username> --link-razorpay-account <acc_...>
```

---

## Testing

### Backend (`pytest`)
```bash
cd backend/razor-recover/backend
./venv/bin/python -m compileall -q app
./venv/bin/python -m pytest -v
```

### Frontend (`vitest`, `tsc`, `vite build`)
```bash
cd frontend/website-preview
pnpm check
pnpm test
pnpm build
```

---

## Security & Operational Notes

- JWT secrets are loaded strictly from environment variables (`JWT_SECRET`); startup fails if missing or set to a known placeholder.
- Passwords enforce bcrypt's 72-byte UTF-8 ceiling explicitly during signup and verification (no silent truncation).
- Login rate limiting uses Redis (`REDIS_URL`) when available, with an in-memory sliding-window fallback for single-process local development.
- **Merchant Isolation & Quarantine Policy:** Regular merchant accounts (`role = "merchant"`) can access only `revenue_cases` where `user_id == current_user.id`. Legacy/unassigned `user_id IS NULL` cases are **quarantined** (accessible only to `role = "admin"` users provisioned via `app.cli.create_admin`). Incoming `payment.failed` webhooks map to a merchant strictly via HMAC-verified `account_id` matched against admin-verified `users.razorpay_account_id` (unverified `notes.user_id` / `notes.merchant_user_id` values are never trusted); `DEFAULT_WEBHOOK_USER_ID` is forbidden when `ENVIRONMENT=production`, and unmapped events fail with HTTP `422` without creating `NULL`-owned cases. `GET /api/webhooks` is also scoped to each merchant's own events and cases.
- All private FastAPI endpoints and tRPC `protectedProcedure` routes reject unauthenticated requests with `401` and cross-merchant or quarantined case access with `403`.
- Razorpay webhook ingestion verifies `X-Razorpay-Signature` via HMAC-SHA256 on the raw request body, recovers stale `PROCESSING` events after `WEBHOOK_PROCESSING_TIMEOUT_SECONDS`, and commits case updates atomically with audit logs.
- **Note on existing seed dump:** `database/razorrecover_db.sql` is retained in the repository for local schema/data reference; review before making a repository public.
- **Production readiness note:** Before production deployment, run behind HTTPS/TLS, configure managed PostgreSQL and Redis (shared rate limiting & Celery), enforce `ENVIRONMENT=production`, and map `razorpay_account_id` for each merchant.

---

## Documentation

- [System Architecture](docs/ARCHITECTURE.md)
- [API Reference](docs/API.md)

## Author & License

- **Author:** Nicksen5501
- **License:** [MIT](LICENSE)
