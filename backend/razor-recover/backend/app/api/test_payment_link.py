from fastapi import APIRouter

from app.razorpay.payment_links import (
    create_recovery_payment_link
)


router = APIRouter(
    prefix="/api/test",
    tags=["Testing"]
)


@router.post("/payment-link")
def test_payment_link():

    result = create_recovery_payment_link(
        amount=499900,
        reference_id="TEST-RECOVERY-001",
        description="RazorRecover test recovery",
        customer_name="Test Customer",
        customer_email="test@example.com"
    )

    return {
        "payment_link_id": result["id"],
        "short_url": result["short_url"]
    }