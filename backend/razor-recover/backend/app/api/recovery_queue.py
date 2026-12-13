from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.auth import accessible_cases_filter, get_current_user_from_token
from app.database.connection import get_db
from app.models import RevenueCase, User


router = APIRouter(
    prefix="/api/recovery",
    tags=["Recovery Queue"]
)


@router.get("/queue")
def get_recovery_queue(
    current_user: User = Depends(get_current_user_from_token),
    db: Session = Depends(get_db)
):
    cases = (
        db.query(RevenueCase)
        .filter(accessible_cases_filter(current_user))
        .order_by(RevenueCase.recovery_probability.desc())
        .all()
    )

    high_priority = []
    standard = []
    manual_review = []
    waiting = []
    stopped = []

    for case in cases:
        item = {
            "id": case.id,
            "customer_id": case.customer_id,
            "payment_id": case.payment_id or case.original_payment_id,
            "amount": case.amount,
            "failure_reason": case.failure_reason,
            "recovery_probability": case.recovery_probability,
            "expected_recovery": case.expected_recovery,
            "recommended_action": case.recommended_action or case.recovery_strategy,
            "status": case.status,
            "attempt_count": case.attempt_count,
            "created_at": case.created_at,
            "next_action_at": case.next_action_at,
        }

        if case.status in {"RECOMMENDED", "DETECTED", "SCORING", "ACTION_QUEUED"}:
            if case.recovery_probability and case.recovery_probability >= 0.8:
                high_priority.append(item)
            else:
                standard.append(item)
        elif case.status in {"APPROVAL_REQUIRED", "EXECUTION_FAILED"}:
            manual_review.append(item)
        elif case.status in {"AWAITING_PAYMENT", "ACTION_SENT"}:
            waiting.append(item)
        elif case.status in {"STOPPED", "EXPIRED"}:
            stopped.append(item)

    return {
        "HIGH_PRIORITY": high_priority,
        "STANDARD": standard,
        "MANUAL_REVIEW": manual_review,
        "WAITING": waiting,
        "STOPPED": stopped
    }