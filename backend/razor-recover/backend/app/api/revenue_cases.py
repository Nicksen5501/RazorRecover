from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.auth import accessible_cases_filter, get_authorized_case, get_current_user_from_token
from app.database.connection import get_db
from app.models import RevenueCase, User


# =========================================================
# REVENUE CASE ROUTER
# =========================================================

router = APIRouter(
    prefix="/api/revenue-cases",
    tags=["Revenue Cases"]
)


# =========================================================
# HELPER
# =========================================================

def serialize_case(case):

    return {

        # -------------------------------------------------
        # IDENTIFICATION
        # -------------------------------------------------

        "id":
            case.id,

        "user_id":
            case.user_id,

        "customer_id":
            case.customer_id,

        "order_id":
            case.order_id,

        "payment_id":
            case.payment_id,

        "original_payment_id":
            case.original_payment_id,

        # -------------------------------------------------
        # RECOVERY PAYMENT
        # -------------------------------------------------

        "recovery_payment_id":
            case.recovery_payment_id,

        "recovery_link_id":
            case.recovery_link_id,

        "recovery_link_url":
            case.recovery_link_url,

        "recovered_amount":
            case.recovered_amount or 0,

        # -------------------------------------------------
        # CASE INFORMATION
        # -------------------------------------------------

        "case_type":
            case.case_type,

        "amount":
            case.amount,

        "failure_reason":
            case.failure_reason,

        # -------------------------------------------------
        # DECISION ENGINE
        # -------------------------------------------------

        "recovery_probability":
            case.recovery_probability,

        "expected_recovery":
            case.expected_recovery,

        "recommended_action":
            case.recommended_action,

        # -------------------------------------------------
        # ADAPTIVE RECOVERY
        # -------------------------------------------------

        "recovery_strategy":
            case.recovery_strategy,

        "attempt_count":
            case.attempt_count,

        "max_attempts":
            case.max_attempts,

        "last_action_type":
            case.last_action_type,

        "last_action_at":
            case.last_action_at,

        "next_action_at":
            case.next_action_at,

        # -------------------------------------------------
        # STATE
        # -------------------------------------------------

        "status":
            case.status,

        "stop_reason":
            case.stop_reason,

        # -------------------------------------------------
        # TIMESTAMPS
        # -------------------------------------------------

        "created_at":
            case.created_at,

        "updated_at":
            case.updated_at
    }


# =========================================================
# GET ALL REVENUE CASES
# =========================================================

@router.get("")
def get_revenue_cases(
    limit: int = Query(default=200, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user_from_token),
    db: Session = Depends(get_db)
):
    cases = (
        db.query(RevenueCase)
        .filter(accessible_cases_filter(current_user))
        .order_by(RevenueCase.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    return [serialize_case(case) for case in cases]


# =========================================================
# GET SINGLE REVENUE CASE
# =========================================================

@router.get("/{case_id}")
def get_revenue_case(
    case_id: int,
    current_user: User = Depends(get_current_user_from_token),
    db: Session = Depends(get_db)
):
    case = get_authorized_case(db, case_id, current_user)
    return serialize_case(case)