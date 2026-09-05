RETRYABLE_FAILURES = {
    "timeout",
    "network_error",
    "issuer_unavailable",
    "temporary_failure",
    "gateway_timeout",
}

NON_RETRYABLE_FAILURES = {
    "card_declined",
    "insufficient_funds",
    "authentication_failed",
    "invalid_request",
}


def normalize_failure_reason(failure_reason):
    if not failure_reason:
        return "unknown"

    reason = failure_reason.lower().strip()

    if "timeout" in reason:
        return "timeout"

    if "network" in reason:
        return "network_error"

    if "issuer" in reason:
        return "issuer_unavailable"

    if "insufficient" in reason:
        return "insufficient_funds"

    if "declined" in reason:
        return "card_declined"

    if "authentication" in reason:
        return "authentication_failed"

    return reason


def calculate_recovery_score(
    amount,
    failure_reason=None,
    previous_failures=0
):
    """
    Returns a recovery probability between 0 and 1.
    """

    reason = normalize_failure_reason(
        failure_reason
    )

    # Start with neutral probability
    score = 0.50

    # --------------------------------
    # 1. FAILURE TYPE
    # --------------------------------

    if reason in RETRYABLE_FAILURES:
        score += 0.20

    elif reason in NON_RETRYABLE_FAILURES:
        score -= 0.20

    # --------------------------------
    # 2. PAYMENT VALUE
    # --------------------------------

    if amount >= 25000:
        score += 0.10

    elif amount >= 10000:
        score += 0.07

    elif amount >= 5000:
        score += 0.04

    elif amount < 500:
        score -= 0.05

    # --------------------------------
    # 3. PREVIOUS FAILURES
    # --------------------------------

    if previous_failures == 1:
        score -= 0.05

    elif previous_failures == 2:
        score -= 0.10

    elif previous_failures >= 3:
        score -= 0.20

    # Keep score between 0 and 1
    return round(
        max(0.05, min(score, 0.95)),
        2
    )


def calculate_expected_recovery(
    amount,
    recovery_probability
):
    return round(
        amount * recovery_probability,
        2
    )


def choose_action(
    score,
    amount,
    failure_reason=None,
    previous_failures=0
):
    reason = normalize_failure_reason(
        failure_reason
    )

    # Too many previous failures
    if previous_failures >= 3:
        return "MANUAL_REVIEW"

    # Non-retryable payment issue
    if reason in NON_RETRYABLE_FAILURES:
        return "MANUAL_REVIEW"

    # High confidence + high value
    if score >= 0.80 and amount >= 10000:
        return "HIGH_PRIORITY_RECOVERY"

    # High confidence but smaller amount
    if score >= 0.80:
        return "STANDARD_RECOVERY"

    # Medium confidence
    if score >= 0.60:
        return "STANDARD_RECOVERY"

    # Low confidence
    return "NO_AUTOMATIC_ACTION"


def choose_strategy(
    score,
    amount,
    failure_reason=None,
    previous_failures=0
):
    reason = normalize_failure_reason(
        failure_reason
    )

    # Stop aggressive automation after repeated failures
    if previous_failures >= 3:
        return "MANUAL_REVIEW"

    # Retryable infrastructure failures
    if reason in {
        "timeout",
        "network_error",
        "gateway_timeout"
    }:
        if score >= 0.75:
            return "RETRY_PAYMENT"

        return "STANDARD_RECOVERY_LINK"

    # Issuer temporarily unavailable
    if reason == "issuer_unavailable":
        return "DELAYED_RETRY"

    # Customer/payment-method issue
    if reason in {
        "insufficient_funds",
        "card_declined"
    }:
        return "RECOVERY_PAYMENT_LINK"

    # Authentication problem
    if reason == "authentication_failed":
        return "MANUAL_REVIEW"

    # Default
    if score >= 0.80:
        return "HIGH_PRIORITY_RECOVERY"

    if score >= 0.60:
        return "STANDARD_RECOVERY_LINK"

    return "NO_AUTOMATIC_ACTION"