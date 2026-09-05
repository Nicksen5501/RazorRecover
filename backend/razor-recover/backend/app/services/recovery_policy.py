def evaluate_recovery_policy(revenue_case):

    if revenue_case.status == "STOPPED":
        return {
            "allowed": False,
            "reason": "Case has already been stopped"
        }

    if revenue_case.status == "RECOVERED":
        return {
            "allowed": False,
            "reason": "Revenue has already been recovered"
        }

    if revenue_case.attempt_count >= 3:
        return {
            "allowed": False,
            "reason": "Maximum recovery attempts reached"
        }

    if revenue_case.amount <= 0:
        return {
            "allowed": False,
            "reason": "Invalid recovery amount"
        }

    return {
        "allowed": True,
        "reason": "Recovery policy allows action"
    }