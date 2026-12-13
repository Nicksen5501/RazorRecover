from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.auth import accessible_cases_filter, get_authorized_case, get_current_user_from_token
from app.database.connection import get_db
from app.models import RevenueCase, User
from app.models.audit_log import AuditLog


router = APIRouter(
    prefix="/api/audit-logs",
    tags=["Audit Logs"]
)


@router.get("")
def get_audit_logs(
    case_id: int | None = None,
    actor: str | None = None,
    action: str | None = None,
    limit: int = Query(default=200, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user_from_token),
    db: Session = Depends(get_db)
):
    if case_id is not None:
        get_authorized_case(db, case_id, current_user)
        query = db.query(AuditLog).filter(AuditLog.case_id == case_id)
    else:
        accessible_case_ids = db.query(RevenueCase.id).filter(accessible_cases_filter(current_user))
        query = db.query(AuditLog).filter(AuditLog.case_id.in_(accessible_case_ids))

    if actor:
        query = query.filter(AuditLog.actor == actor)
    if action:
        query = query.filter(AuditLog.action == action)

    logs = (
        query.order_by(AuditLog.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    return [
        {
            "id": log.id,
            "case_id": log.case_id,
            "actor": log.actor,
            "action": log.action,
            "reason": log.reason,
            "metadata": log.metadata_json,
            "created_at": log.created_at
        }
        for log in logs
    ]