import razorpay

from app.config import settings


client = razorpay.Client(
    auth=(
        settings.RAZORPAY_KEY_ID,
        settings.RAZORPAY_KEY_SECRET
    )
)


def create_recovery_payment_link(
    amount,
    description
):

    payment_link = client.payment_link.create({
        "amount": int(amount * 100),
        "currency": "INR",
        "description": description
    })

    return payment_link