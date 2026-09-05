from fastapi import APIRouter, HTTPException

from app.database.connection import SessionLocal
from app.models import RevenueCase


router = APIRouter(
    prefix="/cases",
    tags=["Revenue Cases"]
)


@router.get("/{case_id}")
def get_case(case_id: int):

    db = SessionLocal()

    try:

        # =====================================================
        # Find the revenue case
        # =====================================================

        revenue_case = (
            db.query(RevenueCase)
            .filter(
                RevenueCase.id == case_id
            )
            .first()
        )

        # =====================================================
        # Case doesn't exist
        # =====================================================

        if not revenue_case:

            raise HTTPException(
                status_code=404,
                detail="Revenue case not found"
            )

        # =====================================================
        # Return complete case information
        # =====================================================

        return {

            # -------------------------------------------------
            # Basic Case Information
            # -------------------------------------------------

            "id":
                revenue_case.id,

            "customer_id":
                revenue_case.customer_id,

            "order_id":
                revenue_case.order_id,

            "payment_id":
                revenue_case.payment_id,

            "original_payment_id":
                revenue_case.original_payment_id,

            # -------------------------------------------------
            # Recovery Payment Information
            # -------------------------------------------------

            "recovery_link_id":
                revenue_case.recovery_link_id,

            "recovery_link_url":
                revenue_case.recovery_link_url,

            "recovery_payment_id":
                revenue_case.recovery_payment_id,

            "recovered_amount":
                revenue_case.recovered_amount,

            # -------------------------------------------------
            # Case Details
            # -------------------------------------------------

            "case_type":
                revenue_case.case_type,

            "amount":
                revenue_case.amount,

            "failure_reason":
                revenue_case.failure_reason,

            # -------------------------------------------------
            # Recovery Decision
            # -------------------------------------------------

            "recovery_probability":
                revenue_case.recovery_probability,

            "expected_recovery":
                revenue_case.expected_recovery,

            "recommended_action":
                revenue_case.recommended_action,

            # -------------------------------------------------
            # Recovery State
            # -------------------------------------------------

            "status":
                revenue_case.status,

            "attempt_count":
                revenue_case.attempt_count,

            # -------------------------------------------------
            # Recovery Action Tracking
            # -------------------------------------------------

            "last_action_at":
                revenue_case.last_action_at,

            "stop_reason":
                revenue_case.stop_reason,

            # -------------------------------------------------
            # Timestamps
            # -------------------------------------------------

            "created_at":
                revenue_case.created_at,

            "updated_at":
                revenue_case.updated_at
        }

    finally:

        db.close()

