import json
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.auth import accessible_cases_filter, get_current_user_from_token, is_admin_user
from app.config import settings
from app.database.connection import get_db
from app.models import RevenueCase, User
from app.models.webhook_event import WebhookEvent

router = APIRouter(
    prefix="/api/webhooks",
    tags=["Webhooks"]
)


def _webhook_belongs_to_merchant(
    event: WebhookEvent,
    merchant_account_id: str | None,
    owned_payment_ids: set[str],
    owned_link_ids: set[str],
) -> bool:
    try:
        payload = json.loads(event.payload or "{}")
    except json.JSONDecodeError:
        return False
    if not isinstance(payload, dict):
        return False

    account_id = payload.get("account_id")
    if merchant_account_id and isinstance(account_id, str) and account_id.strip() == merchant_account_id:
        return True

    entities = payload.get("payload") or {}
    if not isinstance(entities, dict):
        return False

    payment = (entities.get("payment") or {}).get("entity") or {}
    payment_link = (entities.get("payment_link") or {}).get("entity") or {}
    payment_id = payment.get("id") if isinstance(payment, dict) else None
    link_id = payment_link.get("id") if isinstance(payment_link, dict) else None

    return (
        (isinstance(payment_id, str) and payment_id in owned_payment_ids)
        or (isinstance(link_id, str) and link_id in owned_link_ids)
    )


@router.get("")
def get_webhooks(
    limit: int = Query(default=200, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user_from_token),
    db: Session = Depends(get_db)
):
    all_events = (
        db.query(WebhookEvent)
        .order_by(WebhookEvent.received_at.desc())
        .all()
    )

    if is_admin_user(current_user):
        scoped_events = all_events
    else:
        merchant_cases = (
            db.query(
                RevenueCase.payment_id,
                RevenueCase.original_payment_id,
                RevenueCase.recovery_payment_id,
                RevenueCase.recovery_link_id,
            )
            .filter(accessible_cases_filter(current_user))
            .all()
        )
        owned_payment_ids = {
            pid
            for row in merchant_cases
            for pid in (row.payment_id, row.original_payment_id, row.recovery_payment_id)
            if pid
        }
        owned_link_ids = {row.recovery_link_id for row in merchant_cases if row.recovery_link_id}
        merchant_acct = getattr(current_user, "razorpay_account_id", None)
        scoped_events = [
            ev
            for ev in all_events
            if _webhook_belongs_to_merchant(ev, merchant_acct, owned_payment_ids, owned_link_ids)
        ]

    events = scoped_events[offset : offset + limit]

    event_list = []
    failed_events = 0
    for event in events:
        event_status = event.status or ("PROCESSED" if event.processed else "PENDING")
        if event_status == "FAILED":
            failed_events += 1
        processed_at = event.processed_at or (event.received_at if event.processed else None)
        event_list.append({
            "id": event.id,
            "eventId": event.razorpay_event_id,
            "eventType": event.event_type,
            "status": event_status,
            "retryCount": event.retry_count or 0,
            "receivedAt": event.received_at.isoformat() if event.received_at else None,
            "processedAt": processed_at.isoformat() if processed_at else None
        })

    has_webhook_secret = bool(settings.WEBHOOK_SECRET)
    last_event = events[0].received_at.isoformat() if (events and events[0].received_at) else None

    last_successful = None
    for event in events:
        if event.processed and (event.processed_at or event.received_at):
            last_successful = (event.processed_at or event.received_at).isoformat()
            break

    return {
        "events": event_list,
        "health": {
            "connected": has_webhook_secret,
            "lastEvent": last_event,
            "lastSuccessfulEvent": last_successful,
            "failedEvents": failed_events,
            "processingStatus": f"{len(events)} live events recorded" if events else "No live events"
        }
    }
