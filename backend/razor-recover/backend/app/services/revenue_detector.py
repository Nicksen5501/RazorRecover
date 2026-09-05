from app.razorpay.payments import get_payment


def create_payment_failure_case(
    payment_id: str
):

    payment = get_payment(
        payment_id
    )

    return {
        "payment_id": payment["id"],
        "amount": payment["amount"],
        "status": payment["status"],
        "method": payment.get("method"),
        "error_reason": payment.get(
            "error_reason"
        )
    }