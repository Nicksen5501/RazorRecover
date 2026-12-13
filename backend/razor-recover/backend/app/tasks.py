from celery import Celery

from app.config import settings
from app.database.connection import SessionLocal
from app.models import RevenueCase
from app.services.recovery_action import execute_recovery
from app.services.scheduler import process_due_recovery_cases

broker_url = settings.REDIS_URL or "redis://localhost:6379/0"

celery_app = Celery(
    "razorrecover",
    broker=broker_url,
    backend=broker_url,
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    broker_connection_retry_on_startup=True,
    beat_schedule={
        "process-due-recovery-cases": {
            "task": "app.tasks.run_due_recovery_tasks",
            "schedule": 300.0,
        },
    },
)


@celery_app.task(bind=True, max_retries=3, default_retry_delay=60)
def run_due_recovery_tasks(self):
    db = SessionLocal()
    try:
        return process_due_recovery_cases(db)
    except Exception as exc:
        db.rollback()
        raise self.retry(exc=exc)
    finally:
        db.close()


@celery_app.task(bind=True, max_retries=3, default_retry_delay=60)
def execute_single_case_task(self, case_id: int):
    db = SessionLocal()
    try:
        case = (
            db.query(RevenueCase)
            .filter(RevenueCase.id == case_id)
            .with_for_update()
            .first()
        )
        if not case:
            return {"success": False, "reason": "Revenue case not found"}
        if case.status != "ACTION_QUEUED":
            return {"success": False, "reason": f"Case status is {case.status}"}
        return execute_recovery(db, case, actor="CELERY_WORKER", action_type=case.recovery_strategy)
    except Exception as exc:
        db.rollback()
        raise self.retry(exc=exc)
    finally:
        db.close()
