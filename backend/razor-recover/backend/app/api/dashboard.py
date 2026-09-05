from fastapi import APIRouter

from sqlalchemy import func

from app.database.connection import SessionLocal
from app.models import RevenueCase


router = APIRouter(
    prefix="/api/dashboard",
    tags=["Dashboard"]
)


# ============================================================
# DASHBOARD STATS
# ============================================================

@router.get("/stats")
def dashboard_stats():

    db = SessionLocal()

    try:

        cases = db.query(RevenueCase).all()

        revenue_at_risk = sum(
            case.amount or 0
            for case in cases
            if case.status not in [
                "RECOVERED",
                "STOPPED"
            ]
        )

        expected_recovery = sum(
            case.expected_recovery or 0
            for case in cases
            if case.status not in [
                "RECOVERED",
                "STOPPED"
            ]
        )

        revenue_recovered = sum(
            case.recovered_amount or 0
            for case in cases
        )

        failed_payments = len(cases)

        active_cases = len([
            case
            for case in cases
            if case.status not in [
                "RECOVERED",
                "STOPPED",
                "EXPIRED"
            ]
        ])

        recovery_attempts = sum(
            case.attempt_count or 0
            for case in cases
        )

        successful_recoveries = len([
            case
            for case in cases
            if case.status == "RECOVERED"
        ])

        manual_reviews = len([
            case
            for case in cases
            if case.status == "APPROVAL_REQUIRED"
        ])

        stopped_cases = len([
            case
            for case in cases
            if case.status == "STOPPED"
        ])

        recovery_rate = 0

        if failed_payments > 0:

            recovery_rate = (
                successful_recoveries
                / failed_payments
            ) * 100

        return {
            "revenue_at_risk": revenue_at_risk,
            "expected_recovery": expected_recovery,
            "revenue_recovered": revenue_recovered,
            "recovery_rate": recovery_rate,
            "failed_payments": failed_payments,
            "active_cases": active_cases,
            "recovery_attempts": recovery_attempts,
            "successful_recoveries": successful_recoveries,
            "manual_reviews": manual_reviews,
            "stopped_cases": stopped_cases
        }

    finally:

        db.close()


# ============================================================
# BATCH RECOVERY PERFORMANCE
# ============================================================

@router.get("/recovery-performance")
def recovery_performance():

    db = SessionLocal()

    try:

        # ----------------------------------------------------
        # SUMMARY
        # ----------------------------------------------------

        total_at_risk = (
            db.query(
                func.coalesce(
                    func.sum(RevenueCase.amount),
                    0
                )
            )
            .scalar()
        )

        expected_recovery = (
            db.query(
                func.coalesce(
                    func.sum(
                        RevenueCase.expected_recovery
                    ),
                    0
                )
            )
            .scalar()
        )

        recovered_revenue = (
            db.query(
                func.coalesce(
                    func.sum(
                        RevenueCase.recovered_amount
                    ),
                    0
                )
            )
            .scalar()
        )

        total_cases = (
            db.query(RevenueCase)
            .count()
        )

        recovered_cases = (
            db.query(RevenueCase)
            .filter(
                RevenueCase.status == "RECOVERED"
            )
            .count()
        )

        recovery_attempts = (
            db.query(
                func.coalesce(
                    func.sum(
                        RevenueCase.attempt_count
                    ),
                    0
                )
            )
            .scalar()
        )

        # ----------------------------------------------------
        # OVERALL RECOVERY RATE
        # ----------------------------------------------------

        recovery_rate = 0

        if total_at_risk > 0:

            recovery_rate = (
                recovered_revenue
                / total_at_risk
            ) * 100

        # ----------------------------------------------------
        # PERFORMANCE BY FAILURE REASON
        # ----------------------------------------------------

        failure_rows = (
            db.query(
                RevenueCase.failure_reason,

                func.count(
                    RevenueCase.id
                ).label("cases"),

                func.coalesce(
                    func.sum(
                        RevenueCase.amount
                    ),
                    0
                ).label("revenue_at_risk"),

                func.coalesce(
                    func.sum(
                        RevenueCase.recovered_amount
                    ),
                    0
                ).label("recovered")
            )
            .group_by(
                RevenueCase.failure_reason
            )
            .all()
        )

        by_failure_reason = []

        for row in failure_rows:

            reason = (
                row.failure_reason
                or "unknown"
            )

            reason_recovery_rate = 0

            if row.revenue_at_risk > 0:

                reason_recovery_rate = (
                    row.recovered
                    / row.revenue_at_risk
                ) * 100

            by_failure_reason.append({

                "reason": reason,

                "cases": row.cases,

                "revenue_at_risk": round(
                    float(row.revenue_at_risk),
                    2
                ),

                "recovered": round(
                    float(row.recovered),
                    2
                ),

                "recovery_rate": round(
                    reason_recovery_rate,
                    2
                )
            })

        # ----------------------------------------------------
        # FIND STRONGEST RECOVERY OPPORTUNITY
        # ----------------------------------------------------

        strongest_opportunity = None

        if by_failure_reason:

            strongest_opportunity = max(
                by_failure_reason,
                key=lambda x: x["recovery_rate"]
            )

        # ----------------------------------------------------
        # RESPONSE
        # ----------------------------------------------------

        return {

            "summary": {

                "revenue_at_risk": round(
                    float(total_at_risk),
                    2
                ),

                "expected_recovery": round(
                    float(expected_recovery),
                    2
                ),

                "revenue_recovered": round(
                    float(recovered_revenue),
                    2
                ),

                "recovery_attempts": recovery_attempts,

                "recovery_rate": round(
                    recovery_rate,
                    2
                ),

                "total_cases": total_cases,

                "successful_recoveries":
                    recovered_cases
            },

            "by_failure_reason":
                by_failure_reason,

            "strongest_opportunity": (
                {
                    "reason":
                        strongest_opportunity["reason"],

                    "recovery_rate":
                        strongest_opportunity[
                            "recovery_rate"
                        ],

                    "message":
                        f"{strongest_opportunity['reason']} "
                        f"failures are currently your "
                        f"strongest recovery opportunity."
                }
                if strongest_opportunity
                else None
            )
        }

    finally:

        db.close()

