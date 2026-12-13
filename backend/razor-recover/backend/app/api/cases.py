from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.auth import get_authorized_case, get_current_user_from_token
from app.database.connection import get_db
from app.models import User


router = APIRouter(
    prefix="/cases",
    tags=["Revenue Cases"]
)


@router.get("/{case_id}")
def get_case(
    case_id: int,
    current_user: User = Depends(get_current_user_from_token),
    db: Session = Depends(get_db)
):
    revenue_case = get_authorized_case(db, case_id, current_user)

    return {
        "id": revenue_case.id,
        "customer_id": revenue_case.customer_id,
        "order_id": revenue_case.order_id,
        "payment_id": revenue_case.payment_id,
        "original_payment_id": revenue_case.original_payment_id,
        "recovery_link_id": revenue_case.recovery_link_id,
        "recovery_link_url": revenue_case.recovery_link_url,
        "recovery_payment_id": revenue_case.recovery_payment_id,
        "recovered_amount": revenue_case.recovered_amount,
        "case_type": revenue_case.case_type,
        "amount": revenue_case.amount,
        "failure_reason": revenue_case.failure_reason,
        "recovery_probability": revenue_case.recovery_probability,
        "expected_recovery": revenue_case.expected_recovery,
        "recommended_action": revenue_case.recommended_action,
        "status": revenue_case.status,
        "attempt_count": revenue_case.attempt_count,
        "last_action_at": revenue_case.last_action_at,
        "stop_reason": revenue_case.stop_reason,
        "created_at": revenue_case.created_at,
        "updated_at": revenue_case.updated_at
    }

