from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database.connection import Base, engine

from app.models import (
    RevenueCase,
    WebhookEvent,
    AuditLog,
    User
)

from app.config import settings

from app.api.auth import router as auth_router

from app.api.test_payment_link import (
    router as test_payment_router
)

from app.api.cases import (
    router as cases_router
)

from app.api.recovery import (
    router as recovery_router
)

from app.api.revenue_cases import (
    router as revenue_cases_router
)

from app.webhooks.razorpay import (
    router as razorpay_webhook_router
)

from app.api.dashboard import (
    router as dashboard_router
)

from app.api.audit import router as audit_router

from app.api.recovery_queue import router as recovery_queue_router

from app.api.copilot import router as copilot_router
from app.api.webhooks import router as webhooks_router
from app.api.customers import router as customers_router





# =========================================================
# DATABASE TABLE CREATION
# =========================================================

Base.metadata.create_all(
    bind=engine
)


# =========================================================
# FASTAPI APPLICATION
# =========================================================

app = FastAPI(
    title="RazorRecover API",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Requested-With"],
)


# =========================================================
# ROUTERS
# =========================================================

# Test Payment Link APIs
app.include_router(
    test_payment_router
)


# Case APIs
app.include_router(
    cases_router
)


# Recovery APIs
app.include_router(
    recovery_router
)


# Revenue Case APIs
app.include_router(
    revenue_cases_router
)

app.include_router(
    dashboard_router
)


# Razorpay Webhook
# Razorpay calls:
# POST /webhooks/razorpay
app.include_router(
    razorpay_webhook_router
)

app.include_router(audit_router)

app.include_router(
    recovery_queue_router
)

app.include_router(
    copilot_router
)

app.include_router(
    webhooks_router
)

app.include_router(
    auth_router
)

app.include_router(
    customers_router
)

# =========================================================
# ROOT ENDPOINT
# =========================================================

@app.get("/")
def root():

    return {
        "message": "RazorRecover API is running"
    }


# =========================================================
# HEALTH CHECK
# =========================================================

@app.get("/health")
def health():

    return {
        "status": "healthy"
    }