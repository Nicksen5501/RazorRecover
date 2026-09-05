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
    "EXPIRED"
}


def update_case_status(
    revenue_case,
    new_status
):
    if new_status not in VALID_STATES:
        raise ValueError(
            f"Invalid recovery state: {new_status}"
        )

    revenue_case.status = new_status

    return revenue_case