import hashlib
import hmac
import json
import logging
from datetime import datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, Header, Request
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.database.connection import get_db
from app.models import RevenueCase, User, WebhookEvent
from app.services.audit import log_action
from app.services.currency import paise_to_inr
from app.services.recovery_engine import evaluate_revenue_case

logger = logging.getLogger(__name__)

MAX_WEBHOOK_RETRIES = 5

router = APIRouter(
    prefix="/webhooks",
    tags=["Webhooks"]
)


class UnmappedMerchantError(ValueError):
    """Raised when an incoming payment.failed webhook cannot be mapped to a merchant user."""


def verify_signature(body: bytes, signature: str) -> bool:
    expected = hmac.new(
        settings.WEBHOOK_SECRET.encode("utf-8"),
        body,
        hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(expected, signature)


def _derive_event_id(body: bytes, header_event_id: Optional[str], payload: dict) -> str:
    if header_event_id and header_event_id.strip():
        return header_event_id.strip()
    payload_event_id = payload.get("event_id")
    if isinstance(payload_event_id, str) and payload_event_id.strip():
        return payload_event_id.strip()
    return f"sha256:{hashlib.sha256(body).hexdigest()[:32]}"


def _resolve_webhook_merchant_id(db: Session, payload: dict, payment: dict) -> Optional[int]:
    """
    Resolve owning merchant User.id for an incoming Razorpay webhook event.

    Security policy:
    - Do NOT blindly trust unverified client-supplied webhook `notes.user_id` or `notes.merchant_user_id`.
    - Primary trusted attribution: HMAC-signed top-level `account_id` matched against a verified `users.razorpay_account_id`.
    - Explicit dev/test fallback: `settings.DEFAULT_WEBHOOK_USER_ID` ONLY when `ENVIRONMENT != "production"`
      and no unrecognized `account_id` was supplied.
    """
    account_id = payload.get("account_id")
    if isinstance(account_id, str) and account_id.strip():
        owner = db.query(User).filter(User.razorpay_account_id == account_id.strip()).first()
        if owner:
            return owner.id
        # Explicit account_id was provided by Razorpay but is not verified/registered -> do not misattribute.
        return None

    if settings.DEFAULT_WEBHOOK_USER_ID is not None and (settings.ENVIRONMENT or "").strip().lower() != "production":
        owner = db.query(User).filter(User.id == settings.DEFAULT_WEBHOOK_USER_ID).first()
        if owner:
            return owner.id

    return None


def _is_stale_processing(webhook_event: WebhookEvent, now: datetime) -> bool:
    started_at = webhook_event.processing_started_at or webhook_event.received_at
    if started_at is None:
        return False
    timeout = max(1, settings.WEBHOOK_PROCESSING_TIMEOUT_SECONDS)
    return (now - started_at) >= timedelta(seconds=timeout)


def _find_case_for_recovery(
    db: Session,
    payload: dict,
    payment: dict,
    payment_link: dict | None = None,
) -> Optional[RevenueCase]:
    recovery_link_id = payment_link.get("id") if payment_link else None
    payment_id = payment.get("id")

    verified_owner_id: Optional[int] = None
    account_id = payload.get("account_id")
    account_id_present = isinstance(account_id, str) and bool(account_id.strip())
    if account_id_present:
        owner = db.query(User).filter(User.razorpay_account_id == account_id.strip()).first()
        verified_owner_id = owner.id if owner else None

    def _check_owner(case: Optional[RevenueCase]) -> Optional[RevenueCase]:
        if case is None:
            return None
        if account_id_present:
            # When webhook carries an explicit account_id, never apply it to a different merchant's case.
            if verified_owner_id is not None and case.user_id is not None and case.user_id != verified_owner_id:
                logger.warning(
                    "Webhook account_id owner %s does not match case %s owner %s; ignoring recovery link match",
                    verified_owner_id,
                    case.id,
                    case.user_id,
                )
                return None
        return case

    if recovery_link_id:
        case = (
            db.query(RevenueCase)
            .filter(RevenueCase.recovery_link_id == recovery_link_id)
            .first()
        )
        if case:
            return _check_owner(case)

    if payment_id:
        case = (
            db.query(RevenueCase)
            .filter(RevenueCase.recovery_payment_id == payment_id)
            .first()
        )
        if case:
            return _check_owner(case)

    # Only use notes.case_id when paired with a verified server-issued payment_link entity or verified account owner.
    notes = payment.get("notes") or {}
    if isinstance(notes, dict):
        case_id = notes.get("case_id")
        recovery_type = notes.get("type")
        if case_id and ((payment_link is not None and recovery_link_id) or (recovery_type == "revenue_recovery" and verified_owner_id is not None)):
            try:
                case = db.query(RevenueCase).filter(RevenueCase.id == int(case_id)).first()
                return _check_owner(case)
            except (ValueError, TypeError):
                return None

    return None


def _mark_case_recovered(
    db: Session,
    revenue_case: RevenueCase,
    payment_id: Optional[str],
    recovered_amount_inr: float,
    order_id: Optional[str] = None,
    recovery_link_id: Optional[str] = None,
    recovery_link_url: Optional[str] = None,
    reason: str = "Recovery payment captured",
    extra_metadata: Optional[dict] = None
) -> bool:
    """Idempotently mark a RevenueCase as RECOVERED. Returns True if newly recovered."""
    if revenue_case.status == "RECOVERED":
        return False

    revenue_case.recovery_payment_id = payment_id
    revenue_case.recovered_amount = recovered_amount_inr
    if recovery_link_id:
        revenue_case.recovery_link_id = recovery_link_id
    if recovery_link_url:
        revenue_case.recovery_link_url = recovery_link_url
    if order_id:
        revenue_case.order_id = order_id
    revenue_case.status = "RECOVERED"
    revenue_case.next_action_at = None
    revenue_case.updated_at = datetime.utcnow()

    metadata = {
        "payment_id": payment_id,
        "recovered_amount": recovered_amount_inr,
    }
    if extra_metadata:
        metadata.update(extra_metadata)

    log_action(
        db,
        revenue_case.id,
        "RAZORPAY_WEBHOOK",
        "PAYMENT_RECOVERED",
        reason,
        metadata,
        commit=False
    )
    return True


@router.post("/razorpay")
async def razorpay_webhook(
    request: Request,
    x_razorpay_signature: Optional[str] = Header(None),
    x_razorpay_event_id: Optional[str] = Header(None),
    db: Session = Depends(get_db)
):
    body = await request.body()

    if not x_razorpay_signature:
        return JSONResponse(status_code=400, content={"error": "Missing Razorpay signature"})

    if not verify_signature(body, x_razorpay_signature):
        return JSONResponse(status_code=400, content={"error": "Invalid Razorpay signature"})

    try:
        payload = json.loads(body)
    except json.JSONDecodeError:
        return JSONResponse(status_code=400, content={"error": "Invalid JSON payload"})

    if not isinstance(payload, dict) or not isinstance(payload.get("event"), str) or not payload["event"].strip():
        return JSONResponse(status_code=400, content={"error": "Invalid webhook event payload"})

    event_type = payload["event"].strip()
    event_id = _derive_event_id(body, x_razorpay_event_id, payload)
    logger.info("Razorpay webhook received: event=%s event_id=%s", event_type, event_id)

    webhook_event: Optional[WebhookEvent] = None

    try:
        now = datetime.utcnow()
        webhook_event = (
            db.query(WebhookEvent)
            .filter(WebhookEvent.razorpay_event_id == event_id)
            .with_for_update()
            .first()
        )

        created_here = False
        if webhook_event is None:
            webhook_event = WebhookEvent(
                razorpay_event_id=event_id,
                event_type=event_type,
                payload=body.decode("utf-8"),
                processed=False,
                status="PROCESSING",
                retry_count=0,
                processing_started_at=now,
            )
            db.add(webhook_event)
            try:
                db.commit()
                db.refresh(webhook_event)
                created_here = True
            except IntegrityError:
                db.rollback()
                webhook_event = (
                    db.query(WebhookEvent)
                    .filter(WebhookEvent.razorpay_event_id == event_id)
                    .with_for_update()
                    .first()
                )

        if webhook_event is None:
            return JSONResponse(status_code=500, content={"error": "Failed to persist webhook event"})

        if webhook_event.processed or webhook_event.status == "PROCESSED":
            return {"status": "already_processed", "event": event_type, "event_id": event_id}

        if not created_here and webhook_event.status == "PROCESSING":
            if not _is_stale_processing(webhook_event, now):
                return {"status": "processing_in_progress", "event": event_type, "event_id": event_id}

            if (webhook_event.retry_count or 0) >= MAX_WEBHOOK_RETRIES:
                webhook_event.status = "FAILED"
                webhook_event.processed = False
                webhook_event.last_error = "Retry limit exceeded after stale processing"
                db.commit()
                return {"status": "retry_limit_exceeded", "event": event_type, "event_id": event_id}

            webhook_event.retry_count = (webhook_event.retry_count or 0) + 1
            webhook_event.processing_started_at = now
            webhook_event.last_error = "Recovered stale PROCESSING event"
            db.commit()

        elif webhook_event.status in {"FAILED", "RECEIVED"}:
            if (webhook_event.retry_count or 0) >= MAX_WEBHOOK_RETRIES:
                return {"status": "retry_limit_exceeded", "event": event_type, "event_id": event_id}
            webhook_event.status = "PROCESSING"
            webhook_event.retry_count = (webhook_event.retry_count or 0) + 1
            webhook_event.processing_started_at = now
            webhook_event.last_error = None
            db.commit()

        # Process event within an atomic transaction
        if event_type == "payment.failed":
            payment = payload.get("payload", {}).get("payment", {}).get("entity", {})
            if not isinstance(payment, dict) or not payment.get("id"):
                raise ValueError("Missing payment entity in payment.failed payload")

            payment_id = payment["id"]
            order_id = payment.get("order_id")
            amount_inr = paise_to_inr(payment.get("amount", 0))
            failure_reason = (
                payment.get("error_description")
                or payment.get("error_reason")
                or payment.get("error_code")
            )

            existing_case = (
                db.query(RevenueCase)
                .filter(RevenueCase.payment_id == payment_id)
                .with_for_update()
                .first()
            )

            if existing_case:
                # Never overwrite a RECOVERED case back to failed.
                if existing_case.status != "RECOVERED" and existing_case.recovery_probability is None:
                    evaluate_revenue_case(db, existing_case, commit=False)
            else:
                merchant_user_id = _resolve_webhook_merchant_id(db, payload, payment)
                if merchant_user_id is None:
                    raise UnmappedMerchantError(
                        "Merchant mapping not configured for payment.failed webhook"
                    )

                revenue_case = RevenueCase(
                    user_id=merchant_user_id,
                    customer_id=payment.get("email"),
                    order_id=order_id,
                    payment_id=payment_id,
                    original_payment_id=payment_id,
                    case_type="PAYMENT_FAILURE",
                    amount=amount_inr,
                    failure_reason=failure_reason,
                    recovery_probability=None,
                    expected_recovery=None,
                    recommended_action=None,
                    status="DETECTED",
                    attempt_count=0,
                    recovered_amount=0.0,
                )
                db.add(revenue_case)
                db.flush()

                log_action(
                    db,
                    revenue_case.id,
                    "WEBHOOK",
                    "REVENUE_CASE_CREATED",
                    "Payment failure detected",
                    {
                        "payment_id": payment_id,
                        "order_id": order_id,
                        "amount": amount_inr,
                        "merchant_user_id": merchant_user_id,
                    },
                    commit=False
                )
                evaluate_revenue_case(db, revenue_case, commit=False)

        elif event_type == "payment_link.paid":
            payment_link = payload.get("payload", {}).get("payment_link", {}).get("entity", {})
            payment = payload.get("payload", {}).get("payment", {}).get("entity", {})
            order = payload.get("payload", {}).get("order", {}).get("entity", {})

            recovery_link_id = payment_link.get("id")
            payment_id = payment.get("id")
            order_id = order.get("id") or payment.get("order_id") or payment_link.get("order_id")
            amount_paise = payment.get("amount", payment_link.get("amount_paid", 0))
            recovered_amount_inr = paise_to_inr(amount_paise)

            revenue_case = _find_case_for_recovery(db, payload, payment, payment_link=payment_link)
            if revenue_case:
                _mark_case_recovered(
                    db,
                    revenue_case,
                    payment_id=payment_id,
                    recovered_amount_inr=recovered_amount_inr,
                    order_id=order_id,
                    recovery_link_id=recovery_link_id,
                    recovery_link_url=payment_link.get("short_url"),
                    reason="Recovery Payment Link was successfully paid",
                    extra_metadata={
                        "recovery_link_id": recovery_link_id,
                        "recovery_payment_id": payment_id,
                        "order_id": order_id,
                    },
                )

        elif event_type == "payment.captured":
            payment = payload.get("payload", {}).get("payment", {}).get("entity", {})
            if not isinstance(payment, dict):
                raise ValueError("Invalid payment entity in payment.captured payload")

            payment_id = payment.get("id")
            recovered_amount_inr = paise_to_inr(payment.get("amount", 0))
            revenue_case = _find_case_for_recovery(db, payload, payment, payment_link=None)
            if revenue_case:
                _mark_case_recovered(
                    db,
                    revenue_case,
                    payment_id=payment_id,
                    recovered_amount_inr=recovered_amount_inr,
                    order_id=payment.get("order_id"),
                    reason="Recovery payment captured",
                )

        webhook_event.processed = True
        webhook_event.status = "PROCESSED"
        webhook_event.last_error = None
        webhook_event.processed_at = datetime.utcnow()
        db.commit()

    except UnmappedMerchantError as exc:
        db.rollback()
        logger.warning("Unmapped merchant for webhook event_id=%s", event_id)
        if webhook_event is not None:
            try:
                failed_event = (
                    db.query(WebhookEvent)
                    .filter(WebhookEvent.razorpay_event_id == event_id)
                    .first()
                )
                if failed_event is not None:
                    failed_event.processed = False
                    failed_event.status = "FAILED"
                    failed_event.last_error = str(exc)
                    db.commit()
            except Exception:
                db.rollback()
        return JSONResponse(
            status_code=422,
            content={"error": "Merchant mapping not configured for webhook event", "event_id": event_id}
        )

    except Exception as exc:
        db.rollback()
        logger.exception("Webhook processing failed for event_id=%s", event_id)
        if webhook_event is not None:
            try:
                failed_event = (
                    db.query(WebhookEvent)
                    .filter(WebhookEvent.razorpay_event_id == event_id)
                    .first()
                )
                if failed_event is not None:
                    failed_event.processed = False
                    failed_event.status = "FAILED"
                    failed_event.last_error = f"{type(exc).__name__}: {str(exc)[:400]}"
                    db.commit()
            except Exception:
                db.rollback()

        return JSONResponse(
            status_code=500,
            content={"error": "Webhook processing failed"}
        )

    return {
        "status": "received",
        "event": event_type,
        "event_id": event_id
    }
