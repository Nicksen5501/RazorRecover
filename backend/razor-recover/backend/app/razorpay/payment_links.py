import time

from app.razorpay.client import razorpay_client


def create_recovery_payment_link(
    amount: int,
    reference_id: str,
    description: str,
    customer_name: str | None = None,
    customer_email: str | None = None,
    customer_contact: str | None = None,
    notes: dict | None = None,
    accept_partial: bool = False,
    reminder_enable: bool = False,
):
    """Create a Razorpay Payment Link. `amount` must be integer paise."""
    data = {
        "amount": int(amount),
        "currency": "INR",
        "accept_partial": accept_partial,
        "reference_id": reference_id,
        "description": description,
        "expire_by": int(time.time()) + (24 * 60 * 60),
        "reminder_enable": reminder_enable,
    }

    if notes:
        data["notes"] = notes

    customer = {}
    if customer_name:
        customer["name"] = customer_name
    if customer_email:
        customer["email"] = customer_email
    if customer_contact:
        customer["contact"] = customer_contact
    if customer:
        data["customer"] = customer

    return razorpay_client.payment_link.create(data)