from datetime import datetime
import logging
from typing import Optional

from sqlalchemy.orm import Session

from app.models import RevenueCase
from app.services.recovery_action import execute_recovery

logger = logging.getLogger(__name__)


def process_due_recovery_cases(
    db: Session,
    user_id: Optional[int] = None,
    limit: int = 25,
) -> dict:
    """
    Execute scheduled recovery cases whose `next_action_at` is due.

    Uses row-level locking (`skip_locked=True` when supported) to prevent duplicate execution
    across concurrent workers.
    """
    now = datetime.utcnow()
    query = db.query(RevenueCase).filter(
        RevenueCase.status == "ACTION_QUEUED",
        RevenueCase.next_action_at.isnot(None),
        RevenueCase.next_action_at <= now,
    )
    if user_id is not None:
        query = query.filter(RevenueCase.user_id == user_id)

    due_cases = query.order_by(RevenueCase.next_action_at.asc()).limit(limit).with_for_update(skip_locked=True).all()

    processed = 0
    succeeded = 0
    failed = 0
    results = []

    for case in due_cases:
        processed += 1
        try:
            res = execute_recovery(
                db,
                case,
                actor="RECOVERY_SCHEDULER",
                action_type=case.recovery_strategy,
                note="Scheduled adaptive recovery execution",
            )
            if res.get("success"):
                succeeded += 1
            else:
                failed += 1
            results.append({"case_id": case.id, "success": bool(res.get("success")), "status": res.get("status")})
        except Exception:
            db.rollback()
            failed += 1
            logger.exception("Scheduler failed executing case %s", case.id)
            results.append({"case_id": case.id, "success": False, "status": "EXECUTION_FAILED"})

    return {
        "processed": processed,
        "succeeded": succeeded,
        "failed": failed,
        "results": results,
    }
