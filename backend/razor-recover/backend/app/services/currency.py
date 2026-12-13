"""
Currency conversion utilities for RazorRecover.

Storage and API convention:
- PostgreSQL (`revenue_cases.amount`, `expected_recovery`, `recovered_amount`) stores
  amounts in **INR Rupees** (e.g. `4999.00` = ₹4,999.00).
- Razorpay REST APIs expect amounts in **integer paise** (e.g. `499900` = ₹4,999.00).
"""


def paise_to_inr(amount_paise: int | float | None) -> float:
    """Convert Razorpay integer paise to INR Rupees rounded to 2 decimal places."""
    if amount_paise is None:
        return 0.0
    return round(float(amount_paise) / 100.0, 2)


def inr_to_paise(amount_inr: int | float | None) -> int:
    """Convert INR Rupees to Razorpay integer paise without float truncation bugs."""
    if amount_inr is None:
        return 0
    return int(round(float(amount_inr) * 100))
