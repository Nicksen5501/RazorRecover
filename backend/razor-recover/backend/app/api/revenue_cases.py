from fastapi import APIRouter, HTTPException

from app.database.connection import SessionLocal
from app.models import RevenueCase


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
def get_revenue_cases():

    db = SessionLocal()

    try:

        cases = (
            db.query(RevenueCase)
            .order_by(
                RevenueCase.created_at.desc()
            )
            .all()
        )

        return [
            serialize_case(case)
            for case in cases
        ]

    finally:

        db.close()


# =========================================================
# GET SINGLE REVENUE CASE
# =========================================================

@router.get("/{case_id}")
def get_revenue_case(
    case_id: int
):

    db = SessionLocal()

    try:

        # -------------------------------------------------
        # Find Case
        # -------------------------------------------------

        case = (
            db.query(RevenueCase)
            .filter(
                RevenueCase.id == case_id
            )
            .first()
        )

        # -------------------------------------------------
        # Case Not Found
        # -------------------------------------------------

        if not case:

            raise HTTPException(
                status_code=404,
                detail="Revenue case not found"
            )

        # -------------------------------------------------
        # Return Case
        # -------------------------------------------------

        return serialize_case(case)

    finally:

        db.close()