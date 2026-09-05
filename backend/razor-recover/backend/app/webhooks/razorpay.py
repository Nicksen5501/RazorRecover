import json
import hmac
import hashlib
from typing import Optional
from datetime import datetime

from fastapi import APIRouter, Request, Header
from fastapi.responses import JSONResponse

from app.config import settings
from app.database.connection import SessionLocal

from app.models import (
    WebhookEvent,
    RevenueCase
)

from app.services.recovery_engine import (
    evaluate_revenue_case
)

from app.services.audit import log_action


router = APIRouter(
    prefix="/webhooks",
    tags=["Webhooks"]
)


# =========================================================
# RAZORPAY SIGNATURE VERIFICATION
# =========================================================

def verify_signature(
    body: bytes,
    signature: str
):

    expected = hmac.new(
        settings.WEBHOOK_SECRET.encode(),
        body,
        hashlib.sha256
    ).hexdigest()

    return hmac.compare_digest(
        expected,
        signature
    )


# =========================================================
# RAZORPAY WEBHOOK
# =========================================================

@router.post("/razorpay")
async def razorpay_webhook(
    request: Request,
    x_razorpay_signature: Optional[str] = Header(None),
    x_razorpay_event_id: Optional[str] = Header(None)
):

    # =====================================================
    # STEP 1: Read raw request body
    # =====================================================

    body = await request.body()


    # =====================================================
    # STEP 2: Check signature
    # =====================================================

    if not x_razorpay_signature:

        return JSONResponse(
            status_code=400,
            content={
                "error": "Missing Razorpay signature"
            }
        )


    # =====================================================
    # STEP 3: Verify Razorpay signature
    # =====================================================

    if not verify_signature(
        body,
        x_razorpay_signature
    ):

        return JSONResponse(
            status_code=400,
            content={
                "error": "Invalid Razorpay signature"
            }
        )


    # =====================================================
    # STEP 4: Convert request body to JSON
    # =====================================================

    try:

        payload = json.loads(body)

    except json.JSONDecodeError:

        return JSONResponse(
            status_code=400,
            content={
                "error": "Invalid JSON payload"
            }
        )


    # =====================================================
    # STEP 5: Get event type
    # =====================================================

    event_type = payload.get("event")


    print()
    print("======================================")
    print("RAZORPAY WEBHOOK RECEIVED")
    print("======================================")

    print(
        "Event:",
        event_type
    )

    print(
        "Event ID:",
        x_razorpay_event_id
    )


    # =====================================================
    # STEP 6: Open database connection
    # =====================================================

    db = SessionLocal()


    try:

        # =================================================
        # STEP 7: Prevent duplicate webhook processing
        # =================================================

        if x_razorpay_event_id:

            existing_event = (
                db.query(WebhookEvent)
                .filter(
                    WebhookEvent.razorpay_event_id
                    == x_razorpay_event_id
                )
                .first()
            )

            if existing_event:

                print(
                    "Duplicate webhook received."
                )

                return {
                    "status": "already_processed",
                    "event": event_type
                }


        # =================================================
        # STEP 8: Save webhook event
        # =================================================

        webhook_event = WebhookEvent(

            razorpay_event_id=x_razorpay_event_id,

            event_type=event_type,

            payload=body.decode("utf-8"),

            processed=False
        )


        db.add(webhook_event)

        db.commit()

        db.refresh(webhook_event)


        print(
            "Webhook event saved to database."
        )


        # =================================================
        # STEP 9: Handle payment.failed
        # =================================================

        if event_type == "payment.failed":

            # ---------------------------------------------
            # Extract payment entity
            # ---------------------------------------------

            payment = (
                payload
                .get("payload", {})
                .get("payment", {})
                .get("entity", {})
            )


            # ---------------------------------------------
            # Extract payment information
            # ---------------------------------------------

            payment_id = payment.get(
                "id"
            )

            order_id = payment.get(
                "order_id"
            )

            amount = payment.get(
                "amount",
                0
            )


            # Razorpay amount is in paise

            amount_inr = amount / 100


            currency = payment.get(
                "currency",
                "INR"
            )


            # ---------------------------------------------
            # Failure information
            # ---------------------------------------------

            error_description = payment.get(
                "error_description"
            )

            error_reason = payment.get(
                "error_reason"
            )

            error_code = payment.get(
                "error_code"
            )


            # ---------------------------------------------
            # Print payment information
            # ---------------------------------------------

            print()
            print("FAILED PAYMENT")
            print("------------------------------")

            print(
                "Payment ID:",
                payment_id
            )

            print(
                "Order ID:",
                order_id
            )

            print(
                "Amount:",
                amount_inr,
                currency
            )

            print(
                "Error:",
                error_description
            )

            print(
                "Reason:",
                error_reason
            )

            print(
                "Error Code:",
                error_code
            )


            # =================================================
            # STEP 10:
            # Find existing RevenueCase
            # =================================================

            revenue_case = (
                db.query(RevenueCase)
                .filter(
                    RevenueCase.payment_id
                    == payment_id
                )
                .first()
            )


            # =================================================
            # STEP 11:
            # Create RevenueCase if it doesn't exist
            # =================================================

            if revenue_case:

                print(
                    "Existing RevenueCase found."
                )

                print(
                    "Case ID:",
                    revenue_case.id
                )


            else:

                revenue_case = RevenueCase(

                    customer_id=payment.get(
                        "email"
                    ),

                    order_id=order_id,

                    payment_id=payment_id,

                    original_payment_id=payment_id,

                    case_type="PAYMENT_FAILURE",

                    amount=amount_inr,

                    failure_reason=(
                        error_description
                        or error_reason
                        or error_code
                    ),

                    recovery_probability=None,

                    expected_recovery=None,

                    recommended_action=None,

                    status="DETECTED",

                    attempt_count=0,

                    recovered_amount=0
                )


                db.add(
                    revenue_case
                )

                db.commit()

                db.refresh(
                    revenue_case
                )


                log_action(
                    db,
                    revenue_case.id,
                    "WEBHOOK",
                    "REVENUE_CASE_CREATED",
                    "Payment failure detected",
                    {
                        "payment_id": payment_id,
                        "order_id": order_id,
                        "amount": amount_inr
                    }
                )


                policy_result = evaluate_revenue_case(
                    db,
                    revenue_case
                )


                print(
                    "Recovery decision:",
                    policy_result
                )


                print()
                print(
                    "REVENUE CASE CREATED"
                )

                print(
                    "------------------------------"
                )

                print(
                    "Case ID:",
                    revenue_case.id
                )

                print(
                    "Payment ID:",
                    revenue_case.payment_id
                )

                print(
                    "Amount at risk:",
                    revenue_case.amount
                )

                print(
                    "Status:",
                    revenue_case.status
                )


        # =================================================
        # STEP 12:
        # Handle payment_link.paid
        # =================================================

        elif event_type == "payment_link.paid":

            print()
            print("RECOVERY PAYMENT LINK PAID")
            print("------------------------------")


            # -------------------------------------------------
            # Extract Payment Link entity
            # -------------------------------------------------

            payment_link = (
                payload
                .get("payload", {})
                .get("payment_link", {})
                .get("entity", {})
            )


            # -------------------------------------------------
            # Extract Payment entity
            # -------------------------------------------------

            payment = (
                payload
                .get("payload", {})
                .get("payment", {})
                .get("entity", {})
            )


            # -------------------------------------------------
            # Extract Order entity
            # -------------------------------------------------

            order = (
                payload
                .get("payload", {})
                .get("order", {})
                .get("entity", {})
            )


            # -------------------------------------------------
            # Extract IDs
            # -------------------------------------------------

            recovery_link_id = payment_link.get(
                "id"
            )

            payment_id = payment.get(
                "id"
            )

            order_id = (
                order.get("id")
                or payment.get("order_id")
                or payment_link.get("order_id")
            )


            # -------------------------------------------------
            # Extract amount
            # -------------------------------------------------

            amount_in_paise = payment.get(
                "amount",
                payment_link.get(
                    "amount_paid",
                    0
                )
            )


            recovered_amount = (
                amount_in_paise / 100
            )


            print(
                "Recovery Link ID:",
                recovery_link_id
            )

            print(
                "Payment ID:",
                payment_id
            )

            print(
                "Order ID:",
                order_id
            )

            print(
                "Recovered Amount:",
                recovered_amount
            )


            # =================================================
            # Find RevenueCase using recovery_link_id
            # =================================================

            revenue_case = (
                db.query(RevenueCase)
                .filter(
                    RevenueCase.recovery_link_id
                    == recovery_link_id
                )
                .first()
            )


            # =================================================
            # FALLBACK:
            # Find case using payment notes
            # =================================================

            if not revenue_case:

                payment_notes = payment.get(
                    "notes",
                    {}
                )

                case_id = payment_notes.get(
                    "case_id"
                )

                if case_id:

                    try:

                        revenue_case = (
                            db.query(RevenueCase)
                            .filter(
                                RevenueCase.id
                                == int(case_id)
                            )
                            .first()
                        )

                    except (
                        ValueError,
                        TypeError
                    ):

                        revenue_case = None


            # =================================================
            # If no matching case
            # =================================================

            if not revenue_case:

                print()
                print(
                    "No RevenueCase found "
                    "for this recovery payment."
                )

                print(
                    "Recovery Link ID:",
                    recovery_link_id
                )


            # =================================================
            # Matching RevenueCase found
            # =================================================

            else:

                print()
                print(
                    "Recovery RevenueCase found."
                )

                print(
                    "Case ID:",
                    revenue_case.id
                )


                # -------------------------------------------------
                # Store recovery payment ID
                # -------------------------------------------------

                revenue_case.recovery_payment_id = (
                    payment_id
                )


                # -------------------------------------------------
                # Store recovered amount
                # -------------------------------------------------

                revenue_case.recovered_amount = (
                    recovered_amount
                )


                # -------------------------------------------------
                # Store recovery link if missing
                # -------------------------------------------------

                if recovery_link_id:

                    revenue_case.recovery_link_id = (
                        recovery_link_id
                    )


                # -------------------------------------------------
                # Store recovery link URL if available
                # -------------------------------------------------

                recovery_link_url = payment_link.get(
                    "short_url"
                )

                if recovery_link_url:

                    revenue_case.recovery_link_url = (
                        recovery_link_url
                    )


                # -------------------------------------------------
                # Make sure order ID is stored
                # -------------------------------------------------

                if order_id:

                    revenue_case.order_id = (
                        order_id
                    )


                # -------------------------------------------------
                # Change state
                # -------------------------------------------------

                revenue_case.status = (
                    "RECOVERED"
                )


                revenue_case.updated_at = (
                    datetime.utcnow()
                )


                # -------------------------------------------------
                # Save database changes
                # -------------------------------------------------

                db.commit()

                db.refresh(
                    revenue_case
                )


                # -------------------------------------------------
                # Audit successful recovery
                # -------------------------------------------------

                log_action(
                    db,
                    revenue_case.id,
                    "RAZORPAY_WEBHOOK",
                    "PAYMENT_RECOVERED",
                    "Recovery Payment Link was successfully paid",
                    {
                        "recovery_link_id":
                            recovery_link_id,

                        "recovery_payment_id":
                            payment_id,

                        "order_id":
                            order_id,

                        "recovered_amount":
                            recovered_amount
                    }
                )


                # -------------------------------------------------
                # Print successful recovery
                # -------------------------------------------------

                print()
                print(
                    "======================================"
                )

                print(
                    "REVENUE RECOVERED!"
                )

                print(
                    "======================================"
                )

                print(
                    "Case ID:",
                    revenue_case.id
                )

                print(
                    "Recovery Link ID:",
                    recovery_link_id
                )

                print(
                    "Payment ID:",
                    payment_id
                )

                print(
                    "Recovered:",
                    recovered_amount
                )

                print(
                    "Status:",
                    revenue_case.status
                )

                print(
                    "======================================"
                )


        # =================================================
        # STEP 13:
        # Handle payment.captured
        # =================================================

        elif event_type == "payment.captured":

            payment = (
                payload
                .get("payload", {})
                .get("payment", {})
                .get("entity", {})
            )


            print()
            print("CAPTURED PAYMENT ENTITY")
            print("------------------------------")
            print(payment)


            payment_id = payment.get(
                "id"
            )


            amount = (
                payment.get(
                    "amount",
                    0
                ) / 100
            )


            print()
            print(
                "SUCCESSFUL PAYMENT"
            )

            print(
                "Payment ID:",
                payment_id
            )

            print(
                "Amount:",
                amount
            )


            # =================================================
            # STEP 13.1:
            # First try recovery_payment_id
            # =================================================

            revenue_case = (
                db.query(RevenueCase)
                .filter(
                    RevenueCase.recovery_payment_id
                    == payment_id
                )
                .first()
            )


            # =================================================
            # STEP 13.2:
            # Fallback to Razorpay payment notes
            # =================================================

            if not revenue_case:

                payment_notes = payment.get(
                    "notes",
                    {}
                )

                case_id = payment_notes.get(
                    "case_id"
                )

                recovery_type = payment_notes.get(
                    "type"
                )


                print(
                    "Payment Notes:",
                    payment_notes
                )


                if (
                    recovery_type
                    == "revenue_recovery"
                    and case_id
                ):

                    try:

                        revenue_case = (
                            db.query(RevenueCase)
                            .filter(
                                RevenueCase.id
                                == int(case_id)
                            )
                            .first()
                        )

                    except (
                        ValueError,
                        TypeError
                    ):

                        revenue_case = None


            # =================================================
            # STEP 13.3:
            # Recovery case found
            # =================================================

            if revenue_case:

                print()
                print(
                    "Recovery RevenueCase found."
                )

                print(
                    "Case ID:",
                    revenue_case.id
                )


                # -------------------------------------------------
                # Store recovery payment ID
                # -------------------------------------------------

                revenue_case.recovery_payment_id = (
                    payment_id
                )


                # -------------------------------------------------
                # Store recovered amount
                # -------------------------------------------------

                revenue_case.recovered_amount = (
                    amount
                )


                # -------------------------------------------------
                # Change status
                # -------------------------------------------------

                revenue_case.status = (
                    "RECOVERED"
                )


                revenue_case.updated_at = (
                    datetime.utcnow()
                )


                db.commit()

                db.refresh(
                    revenue_case
                )


                # -------------------------------------------------
                # Audit recovery
                # -------------------------------------------------

                log_action(
                    db,
                    revenue_case.id,
                    "RAZORPAY_WEBHOOK",
                    "PAYMENT_RECOVERED",
                    "Recovery payment captured",
                    {
                        "payment_id":
                            payment_id,

                        "amount":
                            amount
                    }
                )


                print()
                print(
                    "======================================"
                )

                print(
                    "REVENUE RECOVERED!"
                )

                print(
                    "======================================"
                )

                print(
                    "Case ID:",
                    revenue_case.id
                )

                print(
                    "Recovered:",
                    amount
                )

                print(
                    "Status:",
                    revenue_case.status
                )

                print(
                    "======================================"
                )


            else:

                print(
                    "Payment captured, "
                    "but it is not linked "
                    "to a recovery case."
                )


        # =================================================
        # STEP 14:
        # Mark webhook as processed
        # =================================================

        webhook_event.processed = True

        db.commit()


    except Exception as e:

        db.rollback()

        print(
            "Webhook processing error:",
            str(e)
        )

        return JSONResponse(
            status_code=500,
            content={
                "error": "Webhook processing failed",
                "details": str(e)
            }
        )


    finally:

        db.close()


    # =====================================================
    # STEP 15:
    # Return successful response
    # =====================================================

    print(
        "Webhook processing completed."
    )

    print(
        "======================================"
    )


    return {
        "status": "received",
        "event": event_type
    }

