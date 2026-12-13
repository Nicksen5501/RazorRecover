VALID_STATES = {
    "DETECTED",
    "SCORING",
    "RECOMMENDED",
    "APPROVAL_REQUIRED",
    "ACTION_QUEUED",
    "ACTION_SENT",
    "AWAITING_PAYMENT",
    "RECOVERED",
    "STOPPED",
    "EXECUTION_FAILED",
    "EXPIRED",
}

TERMINAL_STATES = {"RECOVERED", "STOPPED", "EXPIRED"}

VALID_TRANSITIONS: dict[str, set[str]] = {
    "DETECTED": {"SCORING", "STOPPED", "EXPIRED"},
    "SCORING": {"RECOMMENDED", "APPROVAL_REQUIRED", "STOPPED", "EXPIRED"},
    "RECOMMENDED": {"ACTION_QUEUED", "APPROVAL_REQUIRED", "STOPPED", "EXPIRED"},
    "APPROVAL_REQUIRED": {"RECOMMENDED", "ACTION_QUEUED", "STOPPED", "EXPIRED"},
    "ACTION_QUEUED": {"ACTION_SENT", "AWAITING_PAYMENT", "EXECUTION_FAILED", "APPROVAL_REQUIRED", "STOPPED", "EXPIRED"},
    "ACTION_SENT": {"AWAITING_PAYMENT", "RECOVERED", "APPROVAL_REQUIRED", "STOPPED", "EXPIRED"},
    "AWAITING_PAYMENT": {"ACTION_QUEUED", "RECOVERED", "APPROVAL_REQUIRED", "STOPPED", "EXPIRED"},
    "EXECUTION_FAILED": {"ACTION_QUEUED", "RECOMMENDED", "APPROVAL_REQUIRED", "STOPPED", "EXPIRED"},
    "RECOVERED": set(),
    "STOPPED": set(),
    "EXPIRED": set(),
}


def validate_transition(current_status: str | None, new_status: str) -> None:
    if new_status not in VALID_STATES:
        raise ValueError(f"Invalid recovery state: {new_status}")
    if current_status == new_status:
        return
    if current_status is None:
        return
    allowed = VALID_TRANSITIONS.get(current_status, set())
    if new_status not in allowed:
        raise ValueError(f"Invalid state transition: {current_status} -> {new_status}")


def update_case_status(revenue_case, new_status: str):
    validate_transition(revenue_case.status, new_status)
    revenue_case.status = new_status
    return revenue_case
