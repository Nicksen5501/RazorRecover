def calculate_metrics(
    total_at_risk,
    expected_recovery,
    actual_recovery,
    total_cases,
    recovered_cases
):

    recovery_rate = 0

    if total_at_risk > 0:

        recovery_rate = (
            actual_recovery /
            total_at_risk
        ) * 100


    case_success_rate = 0

    if total_cases > 0:

        case_success_rate = (
            recovered_cases /
            total_cases
        ) * 100


    return {
        "total_at_risk": total_at_risk,
        "expected_recovery": expected_recovery,
        "actual_recovery": actual_recovery,
        "recovery_rate": recovery_rate,
        "case_success_rate": case_success_rate
    }