from datetime import datetime
import logging

from app.services.audit import log_action
from app.services.payment_link import create_recovery_payment_link
from app.services.recovery_policy import evaluate_recovery_policy
from app.services.recovery_state import TERMINAL_STATES, update_case_status

logger = logging.getLogger(__name__)


def execute_recovery(
    db,
    revenue_case,
    actor: str = "RECOVERY_AGENT",
    action_type: str | None = None,
    approve_manual_review: bool = False,
    note: str | None = None,
):
    max_attempts = revenue_case.max_attempts or 3

    policy = evaluate_recovery_policy(
        revenue_case,
        approve_manual_review=approve_manual_review,
    )

    if not policy["allowed"]:
        if policy.get("terminal") and revenue_case.status not in TERMINAL_STATES:
            revenue_case.status = "STOPPED"
            revenue_case.stop_reason = policy["reason"]
            revenue_case.next_action_at = None
            log_action(
                db,
                revenue_case.id,
                actor,
                "RECOVERY_STOPPED",
                policy["reason"],
                commit=False,
            )
            db.commit()

        return {
            "success": False,
            "status": revenue_case.status,
            "case_id": revenue_case.id,
            "reason": policy["reason"],
        }

    if revenue_case.status == "APPROVAL_REQUIRED" and approve_manual_review:
        update_case_status(revenue_case, "RECOMMENDED")
        log_action(
            db,
            revenue_case.id,
            actor,
            "MANUAL_REVIEW_APPROVED",
            note or "Operator approved manual review case",
            commit=False,
        )

    allowed_statuses = {"RECOMMENDED", "ACTION_QUEUED", "EXECUTION_FAILED"}
    if revenue_case.status not in allowed_statuses:
        return {
            "success": False,
            "status": revenue_case.status,
            "case_id": revenue_case.id,
            "reason": "Case is not ready for recovery execution",
        }

    update_case_status(revenue_case, "ACTION_QUEUED")
    db.flush()

    next_attempt = (revenue_case.attempt_count or 0) + 1
    chosen_action = (
        action_type
        or revenue_case.recovery_strategy
        or revenue_case.recommended_action
        or "RECOVERY_PAYMENT_LINK"
    )

    try:
        payment_link = create_recovery_payment_link(
            amount=revenue_case.amount,
            case_id=revenue_case.id,
            attempt_number=next_attempt,
            customer_email=revenue_case.customer_id,
        )

        if not payment_link:
            raise ValueError("Razorpay did not return a payment link")

        payment_link_id = payment_link.get("id")
        payment_link_url = payment_link.get("short_url")

        if not payment_link_id or not payment_link_url:
            raise ValueError("Razorpay payment link ID or URL missing")

        revenue_case.recovery_link_id = payment_link_id
        revenue_case.recovery_link_url = payment_link_url
        revenue_case.attempt_count = next_attempt
        revenue_case.last_action_at = datetime.utcnow()
        revenue_case.last_action_type = chosen_action
        revenue_case.next_action_at = None

        update_case_status(revenue_case, "ACTION_SENT")
        update_case_status(revenue_case, "AWAITING_PAYMENT")

        log_action(
            db,
            revenue_case.id,
            actor,
            "PAYMENT_LINK_CREATED",
            note or "Recovery Payment Link created",
            {
                "payment_link_id": payment_link_id,
                "payment_link_url": payment_link_url,
                "amount": revenue_case.amount,
                "attempt_count": revenue_case.attempt_count,
                "max_attempts": max_attempts,
                "action_type": chosen_action,
                "strategy": revenue_case.recovery_strategy,
            },
            commit=False,
        )
        db.commit()

        return {
            "success": True,
            "status": "AWAITING_PAYMENT",
            "case_id": revenue_case.id,
            "attempt_count": revenue_case.attempt_count,
            "max_attempts": max_attempts,
            "payment_link_id": payment_link_id,
            "payment_link": payment_link_url,
            "strategy": chosen_action,
        }

    except Exception as exc:
        db.rollback()
        logger.exception("Recovery execution failed for case %s", revenue_case.id)

        if revenue_case.status not in TERMINAL_STATES:
            revenue_case.status = "EXECUTION_FAILED"
            revenue_case.stop_reason = f"{type(exc).__name__}: {str(exc)[:300]}"

        log_action(
            db,
            revenue_case.id,
            actor,
            "ACTION_FAILED",
            f"Execution failed ({type(exc).__name__})",
            {"action_type": chosen_action},
            commit=False,
        )
        db.commit()

        return {
            "success": False,
            "status": "EXECUTION_FAILED",
            "case_id": revenue_case.id,
            "reason": "Recovery action execution failed",
        }
