from fastapi import APIRouter, HTTPException

from app.database.connection import SessionLocal
from app.models import RevenueCase

from app.services.recovery_action import execute_recovery

from app.services.audit import log_action

from app.services.adaptive_recovery import (
    schedule_next_recovery
)


# =========================================================
# RECOVERY ROUTER
# =========================================================

router = APIRouter(
    prefix="/recovery",
    tags=["Recovery"]
)


# =========================================================
# EXECUTE RECOVERY
# =========================================================

@router.post("/cases/{case_id}/execute")
def execute_case_recovery(case_id: int):

    db = SessionLocal()

    try:

        # -------------------------------------------------
        # Find Revenue Case
        # -------------------------------------------------

        case = (
            db.query(RevenueCase)
            .filter(
                RevenueCase.id == case_id
            )
            .first()
        )

        # -------------------------------------------------
        # Case not found
        # -------------------------------------------------

        if not case:

            raise HTTPException(
                status_code=404,
                detail="Revenue case not found"
            )

        # -------------------------------------------------
        # Execute Recovery
        # -------------------------------------------------

        result = execute_recovery(
            db,
            case
        )

        return result

    except HTTPException:

        raise

    except Exception as e:

        db.rollback()

        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:

        db.close()


# =========================================================
# RE-EVALUATE RECOVERY
# =========================================================

@router.post("/cases/{case_id}/re-evaluate")
def reevaluate_recovery(case_id: int):

    db = SessionLocal()

    try:

        # -------------------------------------------------
        # Find Revenue Case
        # -------------------------------------------------

        case = (
            db.query(RevenueCase)
            .filter(
                RevenueCase.id == case_id
            )
            .first()
        )

        # -------------------------------------------------
        # Case not found
        # -------------------------------------------------

        if not case:

            raise HTTPException(
                status_code=404,
                detail="Revenue case not found"
            )

        # -------------------------------------------------
        # Only AWAITING_PAYMENT cases can be
        # re-evaluated
        # -------------------------------------------------

        if case.status != "AWAITING_PAYMENT":

            raise HTTPException(
                status_code=400,
                detail=(
                    "Case can only be re-evaluated "
                    "while awaiting payment"
                )
            )

        # -------------------------------------------------
        # Adaptive Recovery Engine
        # -------------------------------------------------

        result = schedule_next_recovery(
            db,
            case
        )

        return result

    except HTTPException:

        raise

    except Exception as e:

        db.rollback()

        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:

        db.close()


# =========================================================
# STOP RECOVERY
# =========================================================

@router.post("/cases/{case_id}/stop")
def stop_recovery(case_id: int):

    db = SessionLocal()

    try:

        # -------------------------------------------------
        # Find Revenue Case
        # -------------------------------------------------

        case = (
            db.query(RevenueCase)
            .filter(
                RevenueCase.id == case_id
            )
            .first()
        )

        # -------------------------------------------------
        # Case not found
        # -------------------------------------------------

        if not case:

            raise HTTPException(
                status_code=404,
                detail="Revenue case not found"
            )

        # -------------------------------------------------
        # Stop Recovery
        # -------------------------------------------------

        case.status = "STOPPED"

        case.stop_reason = (
            "Manually stopped by merchant"
        )

        # No further automatic action
        case.next_action_at = None

        db.commit()

        # -------------------------------------------------
        # Audit Log
        # -------------------------------------------------

        log_action(
            db,
            case.id,
            "MERCHANT",
            "RECOVERY_STOPPED",
            "Merchant manually stopped recovery"
        )

        # -------------------------------------------------
        # Return Response
        # -------------------------------------------------

        return {
            "success": True,
            "case_id": case.id,
            "status": "STOPPED",
            "reason": (
                "Merchant manually stopped recovery"
            )
        }

    except HTTPException:

        raise

    except Exception as e:

        db.rollback()

        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:

        db.close()