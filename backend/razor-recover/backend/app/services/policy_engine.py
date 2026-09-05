# =========================================================
# RECOVERY POLICY ENGINE
# =========================================================

MAX_AUTOMATIC_AMOUNT = 10000

MIN_RECOVERY_PROBABILITY = 0.60

MAX_ATTEMPTS = 3


def evaluate_policy(
    amount,
    recovery_probability,
    attempt_count
):
    """
    Determines whether a revenue case can be
    automatically recovered.
    """

    # -----------------------------------------------------
    # Rule 1: Maximum recovery attempts
    # -----------------------------------------------------

    if attempt_count >= MAX_ATTEMPTS:

        return {
            "allowed": False,
            "decision": "STOP",
            "reason": "Maximum recovery attempts reached"
        }

    # -----------------------------------------------------
    # Rule 2: High-value payment
    # -----------------------------------------------------

    if amount > MAX_AUTOMATIC_AMOUNT:

        return {
            "allowed": False,
            "decision": "HUMAN_APPROVAL",
            "reason": "Amount exceeds automatic recovery limit"
        }

    # -----------------------------------------------------
    # Rule 3: Low recovery probability
    # -----------------------------------------------------

    if recovery_probability < MIN_RECOVERY_PROBABILITY:

        return {
            "allowed": False,
            "decision": "STOP",
            "reason": "Recovery probability below threshold"
        }

    # -----------------------------------------------------
    # Rule 4: Everything is allowed
    # -----------------------------------------------------

    return {
        "allowed": True,
        "decision": "AUTOMATIC_RECOVERY",
        "reason": "Policy conditions satisfied"
    }