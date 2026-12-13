from fastapi import APIRouter, Depends, HTTPException

from app.api.auth import get_current_user_from_token
from app.config import settings
from app.models import User
from app.razorpay.payment_links import create_recovery_payment_link


router = APIRouter(
    prefix="/api/test",
    tags=["Testing"]
)


@router.post("/payment-link")
def create_sample_payment_link(
    current_user: User = Depends(get_current_user_from_token)
):
    if settings.ENVIRONMENT.lower() == "production":
        raise HTTPException(
            status_code=403,
            detail="Test payment link endpoint is disabled in production"
        )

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