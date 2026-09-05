from app.razorpay.client import razorpay_client


def get_payment(payment_id: str):
    return razorpay_client.payment.fetch(
        payment_id
    )


def get_order_payments(order_id: str):
    return razorpay_client.order.payments(
        order_id
    )