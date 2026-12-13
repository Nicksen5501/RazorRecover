from datetime import datetime, timedelta

from app.services.audit import log_action
from app.services.decision_engine import (
    calculate_expected_recovery,
    calculate_recovery_score,
    choose_strategy,
)
from app.services.recovery_state import update_case_status


def compute_backoff_hours(attempt_count: int, base_hours: int = 6, max_hours: int = 72) -> int:
    """Compute exponential retry backoff in hours."""
    exponent = max(0, (attempt_count or 1) - 1)
    return min(max_hours, base_hours * (2 ** exponent))


def schedule_next_recovery(
    db,
    revenue_case,
    actor: str = "RECOVERY_AGENT",
):
    max_attempts = revenue_case.max_attempts or 3
    attempts = revenue_case.attempt_count or 0

    if attempts >= max_attempts:
        update_case_status(revenue_case, "STOPPED")
        revenue_case.stop_reason = "Maximum recovery attempts reached"
        revenue_case.next_action_at = None

        log_action(
            db,
            revenue_case.id,
            actor,
            "RECOVERY_STOPPED",
            "Maximum recovery attempts reached",
            commit=False,
        )
        db.commit()

        return {
            "allowed": False,
            "status": "STOPPED",
            "reason": "Maximum recovery attempts reached",
        }

    score = calculate_recovery_score(
        amount=revenue_case.amount,
        failure_reason=revenue_case.failure_reason,
        previous_failures=attempts,
    )

    strategy = choose_strategy(
        score=score,
        amount=revenue_case.amount,
        failure_reason=revenue_case.failure_reason,
        previous_failures=attempts,
    )

    revenue_case.recovery_probability = score
    revenue_case.expected_recovery = calculate_expected_recovery(revenue_case.amount, score)

    if strategy in {"NO_AUTOMATIC_ACTION", "MANUAL_REVIEW"}:
        update_case_status(revenue_case, "STOPPED")
        revenue_case.stop_reason = f"Recovery strategy requires manual review: {strategy}"
        revenue_case.next_action_at = None

        log_action(
            db,
            revenue_case.id,
            actor,
            "RECOVERY_STOPPED",
            revenue_case.stop_reason,
            commit=False,
        )
        db.commit()

        return {
            "allowed": False,
            "status": "STOPPED",
            "strategy": strategy,
            "score": score,
        }

    backoff_hours = compute_backoff_hours(attempts)
    revenue_case.recovery_strategy = strategy
    revenue_case.next_action_at = datetime.utcnow() + timedelta(hours=backoff_hours)
    update_case_status(revenue_case, "ACTION_QUEUED")

    log_action(
        db,
        revenue_case.id,
        actor,
        "NEXT_ATTEMPT_SCHEDULED",
        f"Next strategy: {strategy} (backoff {backoff_hours}h)",
        {
            "score": score,
            "strategy": strategy,
            "backoff_hours": backoff_hours,
            "attempt_count": attempts,
            "max_attempts": max_attempts,
            "next_action_at": revenue_case.next_action_at.isoformat(),
        },
        commit=False,
    )
    db.commit()

    return {
        "allowed": True,
        "status": "ACTION_QUEUED",
        "score": score,
        "strategy": strategy,
        "backoff_hours": backoff_hours,
        "attempt_count": attempts,
        "max_attempts": max_attempts,
        "next_action_at": revenue_case.next_action_at,
    }
