import time

from app.razorpay.client import razorpay_client


def create_recovery_payment_link(
    amount: int,
    reference_id: str,
    description: str,
    customer_name: str | None = None,
    customer_email: str | None = None,
    customer_contact: str | None = None
):

    data = {
        "amount": amount,
        "currency": "INR",
        "reference_id": reference_id,
        "description": description,
        "expire_by": int(time.time()) + (24 * 60 * 60),
        "reminder_enable": True
    }

    customer = {}

    if customer_name:
        customer["name"] = customer_name

    if customer_email:
        customer["email"] = customer_email

    if customer_contact:
        customer["contact"] = customer_contact

    if customer:
        data["customer"] = customer

    return razorpay_client.payment_link.create(
        data
    )