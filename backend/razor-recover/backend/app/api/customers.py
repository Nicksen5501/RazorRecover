from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.auth import accessible_cases_filter, get_current_user_from_token
from app.database.connection import get_db
from app.models import AuditLog, RevenueCase, User

router = APIRouter(
    prefix="/api/customers",
    tags=["Customers"]
)


def synthesize_customer_name(customer_id: str | None) -> str:
    if not customer_id:
        return "Unassigned Customer"
    if "@" in customer_id:
        local = customer_id.split("@", 1)[0]
        parts = [p for p in local.replace(".", " ").replace("_", " ").replace("-", " ").split() if p]
        return " ".join(p.capitalize() for p in parts) or customer_id
    return customer_id


def synthesize_customer_email(customer_id: str | None) -> str:
    if customer_id and "@" in customer_id:
        return customer_id
    return "Email unavailable"


@router.get("")
def get_customers(
    search: str | None = None,
    current_user: User = Depends(get_current_user_from_token),
    db: Session = Depends(get_db)
):
    all_cases = (
        db.query(RevenueCase)
        .filter(accessible_cases_filter(current_user))
        .all()
    )

    customer_map: dict = {}
    for c in all_cases:
        cid = c.customer_id or "unassigned"
        if cid not in customer_map:
            customer_map[cid] = []
        customer_map[cid].append(c)

    customers = []
    for cid, cases in customer_map.items():
        name = synthesize_customer_name(cid if cid != "unassigned" else None)
        email = synthesize_customer_email(cid if cid != "unassigned" else None)

        if search:
            search_lower = search.lower()
            if search_lower not in name.lower() and search_lower not in email.lower() and search_lower not in cid.lower():
                continue

        failed_payments = len(cases)
        total_payments = failed_payments
        revenue_at_risk = sum(c.amount or 0 for c in cases if c.status not in ["RECOVERED", "STOPPED"])
        revenue_recovered = sum(c.recovered_amount or 0 for c in cases)
        recovery_cases = len(cases)
        last_payment = max((c.created_at for c in cases if c.created_at), default=None)

        statuses = [c.status for c in cases]
        if all(s in ["STOPPED", "EXPIRED"] for s in statuses):
            recovery_status = "STOPPED"
        elif any(s == "RECOVERED" for s in statuses):
            recovery_status = "RECOVERED" if revenue_at_risk == 0 else "PARTIAL"
        elif any(s == "AWAITING_PAYMENT" for s in statuses):
            recovery_status = "AWAITING_PAYMENT"
        elif any(s == "ACTION_SENT" for s in statuses):
            recovery_status = "ACTION_SENT"
        else:
            recovery_status = next((s for s in statuses if s not in ["STOPPED", "EXPIRED"]), statuses[0])

        customers.append({
            "id": cid,
            "name": name,
            "email": email,
            "totalPayments": total_payments,
            "failedPayments": failed_payments,
            "revenueAtRisk": float(revenue_at_risk),
            "revenueRecovered": float(revenue_recovered),
            "recoveryCases": recovery_cases,
            "lastPayment": last_payment,
            "recoveryStatus": recovery_status
        })

    customers.sort(key=lambda x: x["revenueAtRisk"], reverse=True)
    return customers


@router.get("/{customer_id}")
def get_customer_detail(
    customer_id: str,
    current_user: User = Depends(get_current_user_from_token),
    db: Session = Depends(get_db)
):
    db_customer_id = None if customer_id == "unassigned" else customer_id

    cases = (
        db.query(RevenueCase)
        .filter(
            accessible_cases_filter(current_user),
            (RevenueCase.customer_id == db_customer_id) if db_customer_id else (RevenueCase.customer_id.is_(None))
        )
        .all()
    )

    if not cases:
        raise HTTPException(status_code=404, detail="Customer not found")

    name = synthesize_customer_name(db_customer_id)
    email = synthesize_customer_email(db_customer_id)

    failed_payments = len(cases)
    total_payments = failed_payments

    outstanding_risk = sum(c.amount or 0 for c in cases if c.status not in ["RECOVERED", "STOPPED"])
    total_recovered = sum(c.recovered_amount or 0 for c in cases)

    recovery_status = "AWAITING"
    if total_recovered > 0 and outstanding_risk == 0:
        recovery_status = "RECOVERED"
    elif total_recovered > 0:
        recovery_status = "PARTIAL"

    payments = []
    failed_payments_history = []
    for c in cases:
        payment_entry = {
            "id": c.id,
            "paymentId": c.payment_id or f"pay_{c.id}",
            "amount": c.amount or 0,
            "status": "recovered" if c.status == "RECOVERED" else "failed",
            "method": "card",
            "createdAt": c.created_at
        }
        payments.append(payment_entry)
        failed_payments_history.append({
            "id": c.id,
            "paymentId": c.payment_id or f"pay_{c.id}",
            "amount": c.amount or 0,
            "failureReason": c.failure_reason or "unknown"
        })

    payments.sort(key=lambda x: x["createdAt"], reverse=True)

    revenue_cases = []
    case_ids = []
    for c in cases:
        case_ids.append(c.id)
        revenue_cases.append({
            "id": c.id,
            "recommendedAction": c.recommended_action or "Smart Retries",
            "amount": c.amount or 0,
            "status": c.status
        })

    audit_logs = (
        db.query(AuditLog)
        .filter(AuditLog.case_id.in_(case_ids))
        .order_by(AuditLog.created_at.desc())
        .all()
    )
    recovery_history = [
        {
            "id": log.id,
            "message": f"{log.action}: {log.reason}" if log.reason else log.action,
            "outcome": log.actor,
            "createdAt": log.created_at
        }
        for log in audit_logs
    ]

    timeline = [
        {
            "id": log.id,
            "type": "event",
            "label": log.action,
            "date": log.created_at,
            "status": "recorded"
        }
        for log in audit_logs
    ]

    return {
        "id": customer_id,
        "name": name,
        "email": email,
        "recoveryStatus": recovery_status,
        "totalRecovered": total_recovered,
        "outstandingRisk": outstanding_risk,
        "totalPayments": total_payments,
        "failedPayments": failed_payments,
        "recoveryCases": len(cases),
        "payments": payments,
        "failedPaymentsHistory": failed_payments_history,
        "revenueCases": revenue_cases,
        "recoveryHistory": recovery_history,
        "timeline": timeline
    }
