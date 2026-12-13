from app.services.decision_engine import (
    calculate_recovery_score,
    choose_action
)

from app.services.policy_engine import (
    evaluate_policy
)

from app.services.currency import paise_to_inr
from app.services.audit import log_action


def evaluate_revenue_case(
    db,
    revenue_case,
    commit=True
):
    revenue_case.status = "SCORING"

    score = calculate_recovery_score(
        amount=revenue_case.amount,
        failure_reason=revenue_case.failure_reason,
        previous_failures=revenue_case.attempt_count or 0
    )

    action = choose_action(
        score=score,
        amount=revenue_case.amount,
        failure_reason=revenue_case.failure_reason,
        previous_failures=revenue_case.attempt_count or 0
    )

    revenue_case.recovery_probability = score
    revenue_case.recommended_action = action
    revenue_case.expected_recovery = round((revenue_case.amount or 0) * score, 2)

    log_action(
        db,
        revenue_case.id,
        "RECOVERY_ENGINE",
        "SCORE_CALCULATED",
        "Recovery probability calculated",
        {
            "score": score,
            "amount": revenue_case.amount,
            "failure_reason": revenue_case.failure_reason
        },
        commit=False
    )

    policy = evaluate_policy(
        amount=revenue_case.amount,
        recovery_probability=score,
        attempt_count=revenue_case.attempt_count or 0
    )

    if policy["decision"] == "STOP":
        revenue_case.status = "STOPPED"
        revenue_case.stop_reason = policy["reason"]
    elif policy["decision"] == "HUMAN_APPROVAL":
        revenue_case.status = "APPROVAL_REQUIRED"
    else:
        revenue_case.status = "RECOMMENDED"

    log_action(
        db,
        revenue_case.id,
        "POLICY_ENGINE",
        policy["decision"],
        policy["reason"],
        commit=False
    )

    if commit:
        db.commit()
    else:
        db.flush()

    return policy