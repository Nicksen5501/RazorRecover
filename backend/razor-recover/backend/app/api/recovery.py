from datetime import datetime
import logging
from typing import Optional
from fastapi import APIRouter, Body, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.auth import accessible_cases_filter, get_authorized_case, get_current_user_from_token
from app.database.connection import get_db
from app.models import RevenueCase, User

from app.services.recovery_action import execute_recovery
from app.services.audit import log_action
from app.services.adaptive_recovery import schedule_next_recovery
from app.services.recovery_state import TERMINAL_STATES, update_case_status
from app.services.scheduler import process_due_recovery_cases

logger = logging.getLogger(__name__)


router = APIRouter(
    prefix="/recovery",
    tags=["Recovery"]
)


class ExecuteActionRequest(BaseModel):
    action_type: Optional[str] = None
    note: Optional[str] = None
    approve_manual_review: bool = False


class StopRecoveryRequest(BaseModel):
    note: Optional[str] = None


@router.post("/cases/{case_id}/execute")
def execute_case_recovery(
    case_id: int,
    payload: Optional[ExecuteActionRequest] = Body(default=None),
    current_user: User = Depends(get_current_user_from_token),
    db: Session = Depends(get_db)
):
    try:
        case = get_authorized_case(db, case_id, current_user)
        actor = f"MERCHANT:{current_user.username}"
        result = execute_recovery(
            db,
            case,
            actor=actor,
            action_type=payload.action_type if payload else None,
            approve_manual_review=bool(payload and payload.approve_manual_review),
            note=payload.note if payload else None
        )
        return result
    except HTTPException:
        raise
    except Exception:
        db.rollback()
        logger.exception("Failed to execute recovery for case %s", case_id)
        raise HTTPException(
            status_code=500,
            detail="Failed to execute recovery action"
        )


@router.post("/cases/{case_id}/approve")
def approve_manual_review_case(
    case_id: int,
    payload: Optional[ExecuteActionRequest] = Body(default=None),
    current_user: User = Depends(get_current_user_from_token),
    db: Session = Depends(get_db)
):
    try:
        case = get_authorized_case(db, case_id, current_user)
        if case.status != "APPROVAL_REQUIRED":
            raise HTTPException(
                status_code=400,
                detail="Only cases awaiting manual review can be approved"
            )
        actor = f"MERCHANT:{current_user.username}"
        case.status = "RECOMMENDED"
        log_action(
            db,
            case.id,
            actor,
            "MANUAL_REVIEW_APPROVED",
            (payload.note if payload and payload.note else "Operator approved manual review case"),
            {"approved_by_user_id": current_user.id},
            commit=False
        )
        db.commit()
        return {
            "success": True,
            "case_id": case.id,
            "status": case.status
        }
    except HTTPException:
        raise
    except Exception:
        db.rollback()
        logger.exception("Failed to approve case %s", case_id)
        raise HTTPException(status_code=500, detail="Failed to approve manual review case")


@router.post("/cases/{case_id}/manual-review")
def move_case_to_manual_review(
    case_id: int,
    payload: Optional[StopRecoveryRequest] = Body(default=None),
    current_user: User = Depends(get_current_user_from_token),
    db: Session = Depends(get_db)
):
    try:
        case = get_authorized_case(db, case_id, current_user)
        if case.status in TERMINAL_STATES:
            raise HTTPException(
                status_code=400,
                detail=f"Cannot move a terminal case ({case.status}) to manual review"
            )
        reason = (
            payload.note.strip()
            if payload and payload.note and payload.note.strip()
            else "Moved to manual review by operator"
        )
        update_case_status(case, "APPROVAL_REQUIRED")
        case.next_action_at = None
        log_action(
            db,
            case.id,
            f"MERCHANT:{current_user.username}",
            "MANUAL_REVIEW_REQUESTED",
            reason,
            {"requested_by_user_id": current_user.id},
            commit=False
        )
        db.commit()
        return {
            "success": True,
            "case_id": case.id,
            "status": case.status,
            "reason": reason
        }
    except HTTPException:
        raise
    except Exception:
        db.rollback()
        logger.exception("Failed to move case %s to manual review", case_id)
        raise HTTPException(
            status_code=500,
            detail="Failed to move case to manual review"
        )


@router.post("/cases/{case_id}/re-evaluate")
def reevaluate_recovery(
    case_id: int,
    current_user: User = Depends(get_current_user_from_token),
    db: Session = Depends(get_db)
):
    try:
        case = get_authorized_case(db, case_id, current_user)
        if case.status not in {"AWAITING_PAYMENT", "EXECUTION_FAILED"}:
            raise HTTPException(
                status_code=400,
                detail="Case can only be re-evaluated while awaiting payment or after execution failure"
            )
        result = schedule_next_recovery(db, case, actor=f"MERCHANT:{current_user.username}")
        return result
    except HTTPException:
        raise
    except Exception:
        db.rollback()
        logger.exception("Failed to re-evaluate recovery for case %s", case_id)
        raise HTTPException(
            status_code=500,
            detail="Failed to re-evaluate recovery"
        )


@router.post("/cases/{case_id}/stop")
def stop_recovery(
    case_id: int,
    payload: Optional[StopRecoveryRequest] = Body(default=None),
    current_user: User = Depends(get_current_user_from_token),
    db: Session = Depends(get_db)
):
    try:
        case = get_authorized_case(db, case_id, current_user)
        if case.status == "RECOVERED":
            raise HTTPException(
                status_code=400,
                detail="Cannot stop a case that is already recovered"
            )

        reason = (payload.note.strip() if payload and payload.note and payload.note.strip() else "Manually stopped by merchant")
        case.status = "STOPPED"
        case.stop_reason = reason
        case.next_action_at = None

        log_action(
            db,
            case.id,
            f"MERCHANT:{current_user.username}",
            "RECOVERY_STOPPED",
            reason,
            {"stopped_by_user_id": current_user.id},
            commit=False
        )
        db.commit()

        return {
            "success": True,
            "case_id": case.id,
            "status": "STOPPED",
            "reason": reason
        }
    except HTTPException:
        raise
    except Exception:
        db.rollback()
        logger.exception("Failed to stop recovery for case %s", case_id)
        raise HTTPException(
            status_code=500,
            detail="Failed to stop recovery"
        )


@router.get("/scheduler/status")
def scheduler_status(
    current_user: User = Depends(get_current_user_from_token),
    db: Session = Depends(get_db)
):
    now = datetime.utcnow()
    queued_query = db.query(RevenueCase).filter(
        accessible_cases_filter(current_user),
        RevenueCase.status == "ACTION_QUEUED",
        RevenueCase.next_action_at.isnot(None),
    )
    total_queued = queued_query.count()
    due_now = queued_query.filter(RevenueCase.next_action_at <= now).count()
    next_case = queued_query.order_by(RevenueCase.next_action_at.asc()).first()
    return {
        "queued_cases": total_queued,
        "due_now": due_now,
        "next_action_at": next_case.next_action_at if next_case else None,
    }


@router.post("/scheduler/run")
def run_scheduler(
    current_user: User = Depends(get_current_user_from_token),
    db: Session = Depends(get_db)
):
    return process_due_recovery_cases(db, user_id=current_user.id)