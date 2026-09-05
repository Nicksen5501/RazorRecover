from datetime import datetime

from app.services.payment_link import (
    create_recovery_payment_link
)

from app.services.audit import log_action

from app.services.recovery_policy import (
    evaluate_recovery_policy
)


def execute_recovery(
    db,
    revenue_case
):

    # =====================================================
    # STEP 1: CHECK MAX ATTEMPTS
    # =====================================================

    max_attempts = revenue_case.max_attempts or 3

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
            "success": False,
            "status": "STOPPED",
            "case_id": revenue_case.id,
            "reason": (
                "Maximum recovery attempts reached"
            )
        }

    # =====================================================
    # STEP 2: SAFETY / POLICY CHECK
    # =====================================================

    policy = evaluate_recovery_policy(
        revenue_case
    )

    if not policy["allowed"]:

        revenue_case.status = "STOPPED"

        revenue_case.stop_reason = (
            policy["reason"]
        )

        revenue_case.next_action_at = None

        db.commit()

        log_action(
            db,
            revenue_case.id,
            "RECOVERY_POLICY",
            "RECOVERY_STOPPED",
            policy["reason"]
        )

        return {
            "success": False,
            "status": "STOPPED",
            "case_id": revenue_case.id,
            "reason": policy["reason"]
        }

    # =====================================================
    # STEP 3: CHECK WHETHER CURRENT STATUS IS VALID
    # =====================================================

    allowed_statuses = {
        "RECOMMENDED",
        "ACTION_QUEUED"
    }

    if revenue_case.status not in allowed_statuses:

        return {
            "success": False,
            "status": revenue_case.status,
            "case_id": revenue_case.id,
            "reason": (
                "Case is not ready "
                "for recovery execution"
            )
        }

    # =====================================================
    # STEP 4: QUEUE ACTION
    # =====================================================

    revenue_case.status = "ACTION_QUEUED"

    db.commit()

    # =====================================================
    # STEP 5: CREATE NEW RAZORPAY RECOVERY LINK
    # =====================================================

    try:
 
        payment_link = create_recovery_payment_link(
            amount=revenue_case.amount,
            case_id=revenue_case.id,
            attempt_number=(
            revenue_case.attempt_count + 1
            )
        )

        # =================================================
        # STEP 6: VALIDATE RAZORPAY RESPONSE
        # =================================================

        if not payment_link:

            raise Exception(
                "Razorpay did not return "
                "a payment link"
            )

        payment_link_id = payment_link.get(
            "id"
        )

        payment_link_url = payment_link.get(
            "short_url"
        )

        if not payment_link_id:

            raise Exception(
                "Razorpay payment link ID missing"
            )

        if not payment_link_url:

            raise Exception(
                "Razorpay payment link URL missing"
            )

        # =================================================
        # STEP 7: SAVE LATEST RECOVERY LINK
        # =================================================

        revenue_case.recovery_link_id = (
            payment_link_id
        )

        revenue_case.recovery_link_url = (
            payment_link_url
        )

        # =================================================
        # STEP 8: INCREMENT ATTEMPT COUNT
        # =================================================

        revenue_case.attempt_count = (
            revenue_case.attempt_count + 1
        )

        # =================================================
        # STEP 9: RECORD ACTION
        # =================================================

        revenue_case.last_action_at = (
            datetime.utcnow()
        )

        revenue_case.last_action_type = (
            revenue_case.recovery_strategy
            or revenue_case.recommended_action
            or "RECOVERY_PAYMENT_LINK"
        )

        # =================================================
        # STEP 10: ACTION SENT
        # =================================================

        revenue_case.status = "ACTION_SENT"

        revenue_case.next_action_at = None

        db.commit()

        # =================================================
        # STEP 11: WAITING FOR CUSTOMER PAYMENT
        # =================================================

        revenue_case.status = "AWAITING_PAYMENT"

        db.commit()

        # =================================================
        # STEP 12: AUDIT LOG
        # =================================================

        log_action(
            db,
            revenue_case.id,
            "RECOVERY_AGENT",
            "PAYMENT_LINK_CREATED",
            "Recovery Payment Link created",
            {
                "payment_link_id": payment_link_id,
                "payment_link_url": payment_link_url,
                "amount": revenue_case.amount,
                "attempt_count": (
                    revenue_case.attempt_count
                ),
                "max_attempts": max_attempts,
                "strategy": (
                    revenue_case.recovery_strategy
                )
            }
        )

        # =================================================
        # STEP 13: RETURN RESULT
        # =================================================

        return {
            "success": True,
            "status": "AWAITING_PAYMENT",
            "case_id": revenue_case.id,
            "attempt_count": (
                revenue_case.attempt_count
            ),
            "max_attempts": max_attempts,
            "payment_link_id": payment_link_id,
            "payment_link": payment_link_url,
            "strategy": (
                revenue_case.recovery_strategy
            )
        }

    # =====================================================
    # STEP 14: HANDLE RAZORPAY FAILURE
    # =====================================================

    except Exception as e:

        db.rollback()

        revenue_case.status = (
            "EXECUTION_FAILED"
        )

        revenue_case.stop_reason = str(e)

        db.commit()

        log_action(
            db,
            revenue_case.id,
            "RECOVERY_AGENT",
            "ACTION_FAILED",
            str(e)
        )

        return {
            "success": False,
            "status": "EXECUTION_FAILED",
            "case_id": revenue_case.id,
            "reason": str(e)
        }