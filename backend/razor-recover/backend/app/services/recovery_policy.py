from datetime import datetime, timedelta

DEFAULT_COOLDOWN_MINUTES = 15


def evaluate_recovery_policy(
    revenue_case,
    approve_manual_review: bool = False,
    cooldown_minutes: int = DEFAULT_COOLDOWN_MINUTES,
):
    """Evaluate operational guardrails before executing a recovery action."""
    if revenue_case.status == "STOPPED":
        return {
            "allowed": False,
            "terminal": True,
            "reason": "Case has already been stopped",
        }

    if revenue_case.status == "RECOVERED":
        return {
            "allowed": False,
            "terminal": True,
            "reason": "Revenue has already been recovered",
        }

    if revenue_case.status == "EXPIRED":
        return {
            "allowed": False,
            "terminal": True,
            "reason": "Recovery case has expired",
        }

    max_attempts = revenue_case.max_attempts or 3
    if (revenue_case.attempt_count or 0) >= max_attempts:
        return {
            "allowed": False,
            "terminal": True,
            "reason": "Maximum recovery attempts reached",
        }

    if (revenue_case.amount or 0) <= 0:
        return {
            "allowed": False,
            "terminal": True,
            "reason": "Invalid recovery amount",
        }

    if revenue_case.status == "APPROVAL_REQUIRED" and not approve_manual_review:
        return {
            "allowed": False,
            "terminal": False,
            "reason": "Case requires merchant manual review approval before execution",
        }

    if revenue_case.next_action_at and revenue_case.next_action_at > datetime.utcnow():
        return {
            "allowed": False,
            "terminal": False,
            "reason": "Retry cooldown window has not elapsed yet",
        }

    if (
        revenue_case.status == "AWAITING_PAYMENT"
        and revenue_case.last_action_at
        and (datetime.utcnow() - revenue_case.last_action_at) < timedelta(minutes=cooldown_minutes)
    ):
        return {
            "allowed": False,
            "terminal": False,
            "reason": "Recovery link was recently issued; waiting for cooldown",
        }

    return {
        "allowed": True,
        "terminal": False,
        "reason": "Recovery policy allows action",
    }
