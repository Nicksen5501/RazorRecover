from app.razorpay.payment_links import (
    create_recovery_payment_link as create_razorpay_payment_link,
)
from app.services.currency import inr_to_paise


def create_recovery_payment_link(
    amount,
    case_id,
    attempt_number,
    customer_email=None,
):
    """Create a Razorpay payment link for a recovery case. `amount` is in INR Rupees."""
    amount_paise = inr_to_paise(amount)
    if amount_paise <= 0:
        raise ValueError("Recovery amount must be greater than zero")

    reference_id = f"RECOVERY-{case_id}-A{attempt_number}"
    description = (
        f"RazorRecover recovery payment "
        f"for case #{case_id} "
        f"(attempt {attempt_number})"
    )
    notes = {
        "case_id": str(case_id),
        "type": "revenue_recovery",
        "attempt": str(attempt_number),
    }

    return create_razorpay_payment_link(
        amount=amount_paise,
        reference_id=reference_id,
        description=description,
        customer_email=customer_email if customer_email and "@" in customer_email else None,
        notes=notes,
        accept_partial=False,
        reminder_enable=False,
    )
