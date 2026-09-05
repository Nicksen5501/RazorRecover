from datetime import datetime, timedelta

from app.services.decision_engine import (
    calculate_recovery_score,
    choose_strategy
)

from app.services.audit import log_action


def schedule_next_recovery(
    db,
    revenue_case
):

    max_attempts = (
        revenue_case.max_attempts or 3
    )

    # =====================================================
    # CHECK MAX ATTEMPTS
    # =====================================================

    if revenue_case.attempt_count >= max_attempts:

        revenue_case.status = "STOPPED"

        revenue_case.stop_reason = (
            "Maximum recovery attempts reached"
        )

        revenue_case.next_action_at = None

        db.commit()

        log_action(
            db,
            revenue_case.id,
            "RECOVERY_AGENT",
            "RECOVERY_STOPPED",
            "Maximum recovery attempts reached"
        )

        return {
            "allowed": False,
            "status": "STOPPED",
            "reason": (
                "Maximum recovery attempts reached"
            )
        }

    # =====================================================
    # CALCULATE NEW SCORE
    # =====================================================

    score = calculate_recovery_score(
        amount=revenue_case.amount,
        failure_reason=revenue_case.failure_reason,
        previous_failures=(
            revenue_case.attempt_count
        )
    )

    # =====================================================
    # CHOOSE NEW STRATEGY
    # =====================================================

    strategy = choose_strategy(
        score=score,
        amount=revenue_case.amount,
        failure_reason=revenue_case.failure_reason,
        previous_failures=(
            revenue_case.attempt_count
        )
    )

    # =====================================================
    # STOP IF AUTOMATIC RECOVERY IS NOT SAFE
    # =====================================================

    if strategy in {
        "NO_AUTOMATIC_ACTION",
        "MANUAL_REVIEW"
    }:

        revenue_case.status = "STOPPED"

        revenue_case.stop_reason = (
            f"Recovery strategy requires "
            f"manual review: {strategy}"
        )

        revenue_case.next_action_at = None

        db.commit()

        log_action(
            db,
            revenue_case.id,
            "RECOVERY_AGENT",
            "RECOVERY_STOPPED",
            revenue_case.stop_reason
        )

        return {
            "allowed": False,
            "status": "STOPPED",
            "strategy": strategy,
            "score": score
        }

    # =====================================================
    # SAVE STRATEGY
    # =====================================================

    revenue_case.recovery_strategy = strategy

    # =====================================================
    # SCHEDULE NEXT ATTEMPT
    # =====================================================

    revenue_case.next_action_at = (
        datetime.utcnow()
        + timedelta(hours=24)
    )

    revenue_case.status = "ACTION_QUEUED"

    db.commit()

    # =====================================================
    # AUDIT
    # =====================================================

    log_action(
        db,
        revenue_case.id,
        "RECOVERY_AGENT",
        "NEXT_ATTEMPT_SCHEDULED",
        f"Next strategy: {strategy}",
        {
            "score": score,
            "strategy": strategy,
            "attempt_count": (
                revenue_case.attempt_count
            ),
            "max_attempts": max_attempts,
            "next_action_at": (
                revenue_case.next_action_at.isoformat()
            )
        }
    )

    # =====================================================
    # RESULT
    # =====================================================

    return {
        "allowed": True,
        "status": "ACTION_QUEUED",
        "score": score,
        "strategy": strategy,
        "attempt_count": (
            revenue_case.attempt_count
        ),
        "max_attempts": max_attempts,
        "next_action_at": (
            revenue_case.next_action_at
        )
    }