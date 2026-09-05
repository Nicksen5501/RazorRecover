from fastapi import APIRouter

from app.database.connection import SessionLocal
from app.models.audit_log import AuditLog


router = APIRouter(
    prefix="/api/audit-logs",
    tags=["Audit Logs"]
)


@router.get("")
def get_audit_logs(
    case_id: int | None = None
):

    db = SessionLocal()

    try:

        query = (
            db.query(AuditLog)
            .order_by(
                AuditLog.created_at.desc()
            )
        )

        if case_id is not None:

            query = query.filter(
                AuditLog.case_id == case_id
            )

        logs = query.all()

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

    finally:

        db.close()