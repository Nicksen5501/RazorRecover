from fastapi import APIRouter

from app.database.connection import SessionLocal
from app.models import RevenueCase


router = APIRouter(
    prefix="/api/recovery",
    tags=["Recovery Queue"]
)


@router.get("/queue")
def get_recovery_queue():

    db = SessionLocal()

    try:

        cases = (
            db.query(RevenueCase)
            .order_by(
                RevenueCase.recovery_probability.desc()
            )
            .all()
        )

        high_priority = []
        standard = []
        manual_review = []
        waiting = []
        stopped = []

        for case in cases:

            item = {
                "id": case.id,
                "amount": case.amount,
                "failure_reason": case.failure_reason,
                "recovery_probability":
                    case.recovery_probability,
                "expected_recovery":
                    case.expected_recovery,
                "status": case.status,
                "attempt_count":
                    case.attempt_count
            }

            if case.status == "RECOMMENDED":

                if (
                    case.recovery_probability
                    and case.recovery_probability >= 0.8
                ):
                    high_priority.append(item)

                else:
                    standard.append(item)

            elif case.status == "APPROVAL_REQUIRED":

                manual_review.append(item)

            elif case.status == "AWAITING_PAYMENT":

                waiting.append(item)

            elif case.status == "STOPPED":

                stopped.append(item)

        return {
            "HIGH_PRIORITY": high_priority,
            "STANDARD": standard,
            "MANUAL_REVIEW": manual_review,
            "WAITING": waiting,
            "STOPPED": stopped
        }

    finally:

        db.close()