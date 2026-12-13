RazorRecover – AI-Powered Revenue Recovery Platform

Turn failed payments into recoverable revenue

RazorRecover is an AI-assisted revenue recovery platform designed to help businesses identify failed payments, understand payment failures, estimate recovery opportunities, and manage recovery actions through a centralized dashboard.

The platform connects payment activity with intelligent recovery workflows, helping merchants monitor revenue at risk and make better decisions about which failed transactions should be pursued.

---

Table of Contents

- [Overview](#overview)
- [Problem Statement](#problem-statement)
- [Key Features](#key-features)
- [System Architecture](#system-architecture)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [How RazorRecover Works](#how-razorrecover-works)
- [Getting Started](#getting-started)
- [Environment Configuration](#environment-configuration)
- [Running the Application](#running-the-application)
- [Creating an Admin Account](#creating-an-admin-account)
- [Testing](#testing)
- [API Documentation](#api-documentation)
- [Security](#security)
- [Current Limitations](#current-limitations)
- [Future Scope](#future-scope)
- [License](#license)

---

 Overview

Payment failures are a common challenge for online businesses. A failed transaction can result in lost revenue, unsuccessful customer purchases, and additional manual work for payment operations teams.

RazorRecover addresses this problem by providing a centralized system that:

- Detects failed payment events.
- Creates and manages revenue recovery cases.
- Classifies payment failure reasons.
- Estimates the probability of successful recovery.
- Calculates expected recoverable revenue.
- Recommends suitable recovery actions.
- Tracks payment recovery progress.
- Provides analytics and audit visibility.

The platform integrates with Razorpay and uses a secure backend workflow to process payment events and manage recovery operations.

 Problem Statement

Businesses often lose revenue because failed transactions are not followed up systematically.

Common challenges include:

- Lack of visibility into failed payments.
- Difficulty identifying why transactions failed.
- No centralized tracking of recovery attempts.
- Manual follow-up processes.
- Limited understanding of expected recovery opportunities.

**Our Solution:** RazorRecover brings failed-payment monitoring, recovery intelligence, payment operations, and analytics together in one platform.

---

 Key Features

 1. Dashboard and Overview
- Centralized revenue recovery dashboard.
- Revenue at risk and expected recovery metrics.
- Average recovery probability.
- Recovery case statistics.
- Overview of payment and recovery activity.

 2. Payment Management
- Payment activity monitoring.
- Payment status tracking.
- Search by payment ID, order ID, or customer.
- Payment-related recovery context.

 3. Revenue Case Management
- Automatic creation of cases from eligible failed-payment events.
- Failure reason classification.
- Recovery probability estimation.
- Expected recovery calculation.
- Recommended recovery actions.
- Case status tracking.

 4. Recovery Queue
Organizes recovery cases into operational categories:

- High Priority
- Standard
- Manual Review
- Waiting
- Stopped

Operators can review cases and perform supported recovery actions.

 5. Customer Intelligence
- Customer-level payment information.
- Failed payment history.
- Revenue at risk.
- Revenue recovered.
- Related recovery cases.

 6. AI Copilot
Provides an interface for asking questions about recovery operations and understanding available recovery information.

AI functionality depends on the configured provider and available API credentials. Fallback behavior is included where supported.

 7. Analytics
- Revenue recovery performance.
- Expected recovery.
- Payment failure trends.
- Recovery outcomes.
- Operational metrics.

8. Razorpay Integration
- Razorpay API integration.
- Payment event handling through webhooks.
- Webhook signature verification.
- Merchant account mapping.
- Payment and recovery link operations.

9. Audit Logs
Records important operational activities to support traceability and accountability.

---

System Architecture

RazorRecover follows a frontend-backend architecture supported by a relational database and background task processing.

Architecture Diagram

```mermaid
flowchart TB
    USER["Merchant / Operator"]

    subgraph FRONTEND["Frontend Layer"]
        UI["React + TypeScript Dashboard"]
        PAGES["Payments | Revenue Cases | Recovery Queue"]
        ANALYTICS["Analytics | Customers | AI Copilot"]
    end

    subgraph BACKEND["Backend Layer"]
        API["FastAPI REST API"]
        AUTH["Authentication & Authorization"]
        CASE["Revenue Case Management"]
        RECOVERY["Recovery Engine"]
        WEBHOOK["Webhook Handler"]
        AI["AI / Recovery Intelligence"]
    end

    subgraph DATA["Data Layer"]
        DB[("PostgreSQL Database")]
        REDIS[("Redis")]
    end

    subgraph WORKERS["Background Processing"]
        CELERY["Celery Worker"]
        BEAT["Celery Beat Scheduler"]
    end

    RAZORPAY["Razorpay API"]
    EVENTS["Razorpay Webhook Events"]

    USER --> UI
    UI --> PAGES
    UI --> ANALYTICS
    PAGES --> API
    ANALYTICS --> API

    API --> AUTH
    API --> CASE
    API --> RECOVERY
    API --> AI

    CASE --> DB
    AUTH --> DB
    RECOVERY --> DB
    WEBHOOK --> DB

    EVENTS --> WEBHOOK
    WEBHOOK --> RECOVERY
    RECOVERY --> RAZORPAY

    API --> REDIS
    BEAT --> REDIS
    REDIS --> CELERY
    CELERY --> RECOVERY
    CELERY --> DB
```

Architecture Explanation

| Component | Responsibility |
|---|---|
| React Frontend | Displays the dashboard and provides the merchant interface. |
| FastAPI Backend | Handles API requests and application business logic. |
| Authentication | Manages user identity, roles, and protected operations. |
| PostgreSQL | Stores users, revenue cases, payment-related records, and audit information. |
| Redis | Provides message brokering and supports background processing. |
| Celery Worker | Executes scheduled and asynchronous recovery tasks. |
| Celery Beat | Schedules recovery-related background jobs. |
| Razorpay | Provides payment operations and payment event notifications. |
| Webhook Handler | Receives and verifies payment events before processing them. |

---

Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| UI and Styling | Tailwind CSS, Radix UI |
| Charts | Recharts |
| Backend API | Python, FastAPI |
| Database | PostgreSQL |
| ORM | SQLAlchemy |
| Background Tasks | Celery |
| Message Broker | Redis |
| Payment Gateway | Razorpay |
| AI Integration | Configured LLM provider with fallback support |
| Frontend Testing | Vitest |
| Backend Testing | Pytest |
| Package Manager | pnpm |
| Version Control | Git and GitHub |

---

Project Structure

The main application is organized into frontend, backend, and database directories.

```text
RazorRecover/
│
├── backend/
│   └── razor-recover/
│       └── backend/
│           ├── app/
│           │   ├── api/
│           │   ├── cli/
│           │   ├── models/
│           │   ├── schemas/
│           │   ├── services/
│           │   ├── tasks/
│           │   └── main.py
│           │
│           ├── tests/
│           ├── migrations/
│           ├── requirements.txt
│           └── .env.example
│
├── frontend/
│   └── website-preview/
│       ├── src/
│       │   ├── components/
│       │   ├── pages/
│       │   ├── services/
│       │   └── ...
│       │
│       ├── server/
│       ├── package.json
│       └── vite.config.ts
│
├── database/
│
├── .gitignore
├── LICENSE
└── README.md
```

*Note: This is a simplified overview of the main project areas. Individual module names may differ as the application evolves.*

---

How RazorRecover Works

The main recovery workflow follows these steps:

Step 1 – Payment Processing

A customer attempts to make a payment through the merchant's payment gateway.

Step 2 – Failure Detection

When a payment fails, Razorpay sends a webhook event to the RazorRecover backend.

Step 3 – Webhook Verification

The backend verifies the webhook signature and identifies the associated merchant using the verified payment account information.

Step 4 – Revenue Case Creation

The system processes the eligible failed-payment event and creates a corresponding revenue recovery case.

Step 5 – Recovery Intelligence

The system evaluates the available payment information and calculates recovery-related information, such as:

- Failure reason.
- Recovery probability.
- Expected recovery amount.
- Recommended next action.

Step 6 – Recovery Queue

The case is organized into the appropriate operational category, allowing the merchant to review and manage it.

Step 7 – Recovery Action

Depending on the case and its status, the system can execute supported recovery operations, request manual approval, or wait for further action.

Step 8 – Recovery Tracking

Subsequent payment events and recovery updates are used to track the case outcome.

---

Getting Started

Follow these instructions to run RazorRecover locally on macOS.

### Prerequisites

Install the following tools before starting:

| Requirement | Purpose |
|---|---|
| Python 3.11+ | Backend runtime |
| Node.js | Frontend runtime |
| pnpm | Frontend package management |
| PostgreSQL | Application database |
| Redis | Background task broker |
| Docker Desktop | Convenient Redis setup |
| Git | Source code management |

Check your installations:

```bash
python3 --version
node --version
pnpm --version
git --version
docker --version
```

Step 1 – Clone the Repository

```bash
git clone https://github.com/Nicksen5501/RazorRecover.git

cd RazorRecover
```

Step 2 – Configure the Backend

Navigate to the backend directory:

```bash
cd backend/razor-recover/backend
```

Create a Python virtual environment if one does not already exist:

```bash
python3 -m venv venv
```

Activate it:

```bash
source venv/bin/activate
```

Install backend dependencies:

```bash
pip install -r requirements.txt
```

Create your local environment file using the supplied example, if available:

```bash
cp .env.example .env
```

If you already have an `.env` file, do not overwrite it. Configure the existing file instead.

### Step 3 – Configure Environment Variables

Open the backend `.env` file and configure the required values.

Typical configuration includes:

```env
DATABASE_URL=your_postgresql_connection_string

REDIS_URL=redis://127.0.0.1:6379/0

RAZORPAY_KEY_ID=your_razorpay_key_id
RAZORPAY_KEY_SECRET=your_razorpay_key_secret
RAZORPAY_WEBHOOK_SECRET=your_webhook_secret

ENVIRONMENT=development
```

Additional variables may be required depending on the backend configuration.

Use the project's `.env.example` and application settings as the source of truth for exact variable names and requirements.

**Important:** Never upload `.env` files or real credentials to GitHub.

### Step 4 – Start Redis

Make sure Docker Desktop is running.

If the Redis container already exists:

```bash
docker start razorrecover-redis
```

If it does not exist:

```bash
docker run -d \
  --name razorrecover-redis \
  -p 6379:6379 \
  redis:7-alpine
```

Verify Redis:

```bash
docker exec razorrecover-redis redis-cli ping
```

Expected output:

```text
PONG
```

---

Running the Application

Run the following services in separate terminal windows.

Terminal 1 – FastAPI Backend

```bash
cd ~/Desktop/RazorRecover/backend/razor-recover/backend

REDIS_URL=redis://127.0.0.1:6379/0 \
./venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Backend address:

http://localhost:8000

Terminal 2 – Celery Worker

```bash
cd ~/Desktop/RazorRecover/backend/razor-recover/backend

REDIS_URL=redis://127.0.0.1:6379/0 \
./venv/bin/celery -A app.tasks.celery_app worker --loglevel=info
```

The worker processes background recovery tasks.

Terminal 3 – Celery Beat

```bash
cd ~/Desktop/RazorRecover/backend/razor-recover/backend

REDIS_URL=redis://127.0.0.1:6379/0 \
./venv/bin/celery -A app.tasks.celery_app beat --loglevel=info
```

Celery Beat schedules periodic tasks.

Terminal 4 – Frontend

```bash
cd ~/Desktop/RazorRecover/frontend/website-preview

pnpm install

pnpm dev
```

The frontend normally runs at:

http://localhost:3000

If port 3000 is already in use, the development server may automatically select another port, such as 3001. Open the URL printed in the terminal.

Make sure the frontend API configuration points to the running FastAPI backend.

Step 5 – Open RazorRecover

Once all required services are running, open the frontend URL in your browser.

Sign in using your registered account.

You can now explore:

1. Overview Dashboard
2. Payments
3. Revenue Cases
4. Customers
5. Recovery Queue
6. Intelligence
7. Analytics
8. AI Copilot
9. Audit Logs
10. Webhooks
11. Integrations
12. Settings

---

Creating an Admin Account

RazorRecover provides a CLI utility for trusted administrator provisioning.

Navigate to the backend directory:

```bash
cd backend/razor-recover/backend
```

Create an administrator:

```bash
./venv/bin/python -m app.cli.create_admin \
  --username YOUR_USERNAME \
  --email YOUR_EMAIL
```

Follow the password prompts.

Existing accounts can be promoted explicitly using the supported `--promote-existing` option.

Administrator access should only be granted to trusted users.

---

Testing

RazorRecover includes automated backend and frontend tests.

Backend Tests

```bash
cd backend/razor-recover/backend

./venv/bin/python -m compileall app

./venv/bin/python -m pytest
```

Frontend Tests

```bash
cd frontend/website-preview

pnpm check

pnpm test

pnpm build
```

The project has previously passed:

- Backend: 31 tests.
- Frontend: 28 tests.
- TypeScript validation.
- Production frontend build.

Test results can change as the project is updated. Run the commands above to verify your current checkout.

---

API Documentation

RazorRecover provides interactive API documentation through FastAPI.

After starting the backend, open:

Swagger UI:

http://localhost:8000/docs

OpenAPI Schema:

http://localhost:8000/openapi.json

The documentation allows developers to inspect available endpoints, understand request parameters, and test supported API operations.

---

Security

Security is an important part of RazorRecover.

The application includes:

- Password-based authentication.
- Role-based access control.
- Merchant-scoped data access.
- Webhook signature verification.
- Protected Razorpay account linking.
- Input validation.
- Rate limiting with Redis support and fallback behavior.
- Audit logging for important operations.
- Protected API endpoints.

Razorpay credentials are maintained on the backend and should never be exposed in frontend code.

For payment integrations, begin with Razorpay Test Mode before using live credentials.

---

Current Limitations

- Hosted Razorpay checkout and complete live payment recovery should be verified separately before production deployment.
- Razorpay test accounts may have payment-link creation quotas.
- Email and OAuth functionality require their respective provider configurations.
- AI Copilot capabilities depend on the configured AI provider and available credentials.
- Production deployment requires HTTPS, production database configuration, secure environment variables, and verified webhook settings.

---

Future Scope

Potential improvements include:

- Additional payment gateway integrations.
- Advanced recovery prediction models.
- Automated customer communication.
- More detailed recovery analytics.
- Custom recovery strategies.
- Enhanced merchant reporting.
- Additional notification integrations.

---

 License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.

---

Author

Nicksen Vinod

GitHub: [@Nicksen5501](https://github.com/Nicksen5501)

Project Repository: [RazorRecover](https://github.com/Nicksen5501/RazorRecover)

---

RazorRecover – Recover revenue. Reduce payment leakage. Make every transaction count.
