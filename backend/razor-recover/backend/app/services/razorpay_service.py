from app.razorpay.payment_links import (
    create_recovery_payment_link as create_razorpay_payment_link,
)
from app.services.currency import inr_to_paise


def create_recovery_payment_link(
    amount,
    description,
    reference_id="RECOVERY-DIRECT",
):
    """Create a Razorpay payment link from an INR Rupee amount."""
    amount_paise = inr_to_paise(amount)
    if amount_paise <= 0:
        raise ValueError("Amount must be greater than zero")
    return create_razorpay_payment_link(
        amount=amount_paise,
        reference_id=reference_id,
        description=description,
    )
