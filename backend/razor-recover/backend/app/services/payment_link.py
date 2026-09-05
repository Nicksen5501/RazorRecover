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
    case_id,
    attempt_number
):

    # =====================================================
    # UNIQUE REFERENCE ID
    # =====================================================

    reference_id = (
        f"RECOVERY-{case_id}-A{attempt_number}"
    )

    data = {
        "amount": int(amount * 100),

        "currency": "INR",

        "accept_partial": False,

        "reference_id": reference_id,

        "description": (
            f"RazorRecover recovery payment "
            f"for case #{case_id} "
            f"(attempt {attempt_number})"
        ),

        "notes": {
            "case_id": str(case_id),
            "type": "revenue_recovery",
            "attempt": str(attempt_number)
        },

        "reminder_enable": False
    }

    payment_link = client.payment_link.create(
        data
    )

    return payment_link