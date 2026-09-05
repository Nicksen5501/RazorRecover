from app.services.decision_engine import (
    calculate_recovery_score,
    choose_action
)

from app.services.policy_engine import (
    evaluate_policy
)

from app.services.audit import log_action


def evaluate_revenue_case(
    db,
    revenue_case
):

    # -----------------------------------------
    # 1. Move to SCORING
    # -----------------------------------------

    revenue_case.status = "SCORING"

    db.commit()


    # -----------------------------------------
    # 2. Calculate recovery score
    # -----------------------------------------

    score = calculate_recovery_score(
        amount=revenue_case.amount,
        failure_reason=revenue_case.failure_reason,
        previous_failures=revenue_case.attempt_count
    )


    # -----------------------------------------
    # 3. Select recommended action
    # -----------------------------------------

    action = choose_action(
    score=score,
    amount=revenue_case.amount
    )


    revenue_case.recovery_probability = score

    revenue_case.recommended_action = action

    revenue_case.expected_recovery = (
        revenue_case.amount * score
    )

    db.commit()


    # -----------------------------------------
    # 4. Audit score
    # -----------------------------------------

    log_action(
        db,
        revenue_case.id,
        "RECOVERY_ENGINE",
        "SCORE_CALCULATED",
        "Recovery probability calculated",
        {
            "score": score,
            "amount": revenue_case.amount
        }
    )


    # -----------------------------------------
    # 5. Apply policy
    # -----------------------------------------

    policy = evaluate_policy(
        amount=revenue_case.amount,
        recovery_probability=score,
        attempt_count=revenue_case.attempt_count
    )


    # -----------------------------------------
    # 6. Update status
    # -----------------------------------------

    if policy["decision"] == "STOP":

        revenue_case.status = "STOPPED"

        revenue_case.stop_reason = (
            policy["reason"]
        )


    elif policy["decision"] == "HUMAN_APPROVAL":

        revenue_case.status = (
            "APPROVAL_REQUIRED"
        )


    else:

        revenue_case.status = "RECOMMENDED"


    db.commit()


    # -----------------------------------------
    # 7. Audit policy decision
    # -----------------------------------------

    log_action(
        db,
        revenue_case.id,
        "POLICY_ENGINE",
        policy["decision"],
        policy["reason"]
    )


    return policy