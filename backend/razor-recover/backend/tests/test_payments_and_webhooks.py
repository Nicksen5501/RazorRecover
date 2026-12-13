from datetime import datetime, timedelta
import hashlib
import hmac
import json
from unittest.mock import patch

from app.cli.create_admin import assign_verified_razorpay_account
from app.config import settings
from app.models import AuditLog, RevenueCase, User, WebhookEvent
from app.services.currency import inr_to_paise, paise_to_inr
from app.services.payment_link import create_recovery_payment_link


def _sign(body: bytes) -> str:
    return hmac.new(settings.WEBHOOK_SECRET.encode("utf-8"), body, hashlib.sha256).hexdigest()


def test_currency_conversions_avoid_float_truncation():
    assert inr_to_paise(100) == 10000
    assert inr_to_paise(19.99) == 1999
    assert inr_to_paise(4999.50) == 499950
    assert paise_to_inr(10000) == 100.0
    assert paise_to_inr(499900) == 4999.0
    assert paise_to_inr(None) == 0.0


def test_payment_link_creation_passes_integer_paise():
    with patch("app.razorpay.payment_links.razorpay_client.payment_link.create") as mock_create:
        mock_create.return_value = {"id": "plink_test_1", "short_url": "https://rzp.io/i/test1"}
        res = create_recovery_payment_link(
            amount=19.99,
            case_id=42,
            attempt_number=1,
            customer_email="buyer@example.com",
        )
        assert res["id"] == "plink_test_1"
        payload = mock_create.call_args.args[0]
        assert payload["amount"] == 1999
        assert isinstance(payload["amount"], int)
        assert payload["currency"] == "INR"
        assert payload["reference_id"] == "RECOVERY-42-A1"
        assert payload["notes"]["case_id"] == "42"
        assert payload["notes"]["type"] == "revenue_recovery"


def test_webhook_signature_validation_and_malformed_payload(client):
    payload = json.dumps({"event": "payment.failed", "payload": {}}).encode()
    assert client.post("/webhooks/razorpay", content=payload).status_code == 400
    assert client.post(
        "/webhooks/razorpay",
        content=payload,
        headers={"X-Razorpay-Signature": "bad_sig"},
    ).status_code == 400

    bad_json = b"{not-json"
    assert client.post(
        "/webhooks/razorpay",
        content=bad_json,
        headers={"X-Razorpay-Signature": _sign(bad_json)},
    ).status_code == 400


def test_webhook_payment_failed_duplicate_and_unknown_event(client, db_session):
    merchant = User(
        username="wh_merchant_1",
        email="wh1@example.com",
        password_hash="hashed_pw",
        role="merchant",
        razorpay_account_id="acc_merchant_001",
    )
    db_session.add(merchant)
    db_session.commit()
    db_session.refresh(merchant)

    body = json.dumps({
        "event": "payment.failed",
        "account_id": "acc_merchant_001",
        "payload": {
            "payment": {
                "entity": {
                    "id": "pay_fail_001",
                    "order_id": "order_fail_001",
                    "amount": 500000,
                    "currency": "INR",
                    "email": "customer@example.com",
                    "error_description": "Gateway timeout",
                    "error_reason": "timeout",
                }
            }
        },
    }).encode()
    headers = {
        "X-Razorpay-Signature": _sign(body),
        "X-Razorpay-Event-Id": "evt_fail_001",
    }

    r1 = client.post("/webhooks/razorpay", content=body, headers=headers)
    assert r1.status_code == 200
    assert r1.json()["status"] == "received"

    cases = db_session.query(RevenueCase).all()
    assert len(cases) == 1
    assert cases[0].user_id == merchant.id
    assert cases[0].amount == 5000.0
    assert cases[0].status == "RECOMMENDED"

    ev = db_session.query(WebhookEvent).filter_by(razorpay_event_id="evt_fail_001").first()
    assert ev is not None
    assert ev.processed is True
    assert ev.status == "PROCESSED"

    # Duplicate delivery is idempotent
    r2 = client.post("/webhooks/razorpay", content=body, headers=headers)
    assert r2.status_code == 200
    assert r2.json()["status"] == "already_processed"
    assert db_session.query(RevenueCase).count() == 1

    # Unknown event is persisted safely as PROCESSED
    unknown_body = json.dumps({"event": "order.notification"}).encode()
    r3 = client.post(
        "/webhooks/razorpay",
        content=unknown_body,
        headers={"X-Razorpay-Signature": _sign(unknown_body), "X-Razorpay-Event-Id": "evt_unknown_1"},
    )
    assert r3.status_code == 200
    ev3 = db_session.query(WebhookEvent).filter_by(razorpay_event_id="evt_unknown_1").first()
    assert ev3.status == "PROCESSED"


def test_webhook_unmapped_payment_failed_rejected_without_null_case(client, db_session):
    body = json.dumps({
        "event": "payment.failed",
        "payload": {
            "payment": {
                "entity": {
                    "id": "pay_unmapped_001",
                    "order_id": "order_unmapped_001",
                    "amount": 100000,
                    "email": "orphan@example.com",
                    "error_reason": "timeout",
                }
            }
        },
    }).encode()
    res = client.post(
        "/webhooks/razorpay",
        content=body,
        headers={"X-Razorpay-Signature": _sign(body), "X-Razorpay-Event-Id": "evt_unmapped_1"},
    )
    assert res.status_code == 422
    assert db_session.query(RevenueCase).count() == 0
    ev = db_session.query(WebhookEvent).filter_by(razorpay_event_id="evt_unmapped_1").first()
    assert ev is not None
    assert ev.status == "FAILED"
    assert ev.processed is False


def test_webhook_retries_failed_event_recovers_stale_processing_and_blocks_concurrent(client, db_session):
    merchant = User(
        username="wh_merchant_retry",
        email="whretry@example.com",
        password_hash="hashed_pw",
        role="merchant",
        razorpay_account_id="acc_retry_001",
    )
    db_session.add(merchant)
    db_session.commit()
    db_session.refresh(merchant)

    def _make_body(pay_id: str) -> bytes:
        return json.dumps({
            "event": "payment.failed",
            "account_id": "acc_retry_001",
            "payload": {
                "payment": {
                    "entity": {
                        "id": pay_id,
                        "order_id": f"order_{pay_id}",
                        "amount": 250000,
                        "email": "retry@example.com",
                        "error_reason": "timeout",
                    }
                }
            },
        }).encode()

    body = _make_body("pay_retry_001")
    stale_body = _make_body("pay_stale_001")
    now = datetime.utcnow()

    # Seed FAILED event, fresh PROCESSING event, stale PROCESSING event, and retry-exhausted FAILED event
    db_session.add_all([
        WebhookEvent(
            razorpay_event_id="evt_retry_001",
            event_type="payment.failed",
            payload=body.decode(),
            processed=False,
            status="FAILED",
            retry_count=0,
            last_error="Temporary DB failure",
        ),
        WebhookEvent(
            razorpay_event_id="evt_inflight_001",
            event_type="payment.failed",
            payload=body.decode(),
            processed=False,
            status="PROCESSING",
            processing_started_at=now,
            retry_count=1,
        ),
        WebhookEvent(
            razorpay_event_id="evt_stale_001",
            event_type="payment.failed",
            payload=stale_body.decode(),
            processed=False,
            status="PROCESSING",
            processing_started_at=now - timedelta(seconds=settings.WEBHOOK_PROCESSING_TIMEOUT_SECONDS + 30),
            retry_count=1,
        ),
        WebhookEvent(
            razorpay_event_id="evt_exhausted_001",
            event_type="payment.failed",
            payload=body.decode(),
            processed=False,
            status="FAILED",
            retry_count=5,
        ),
    ])
    db_session.commit()

    # 1. Retrying FAILED event must succeed and bind to merchant
    retry_res = client.post(
        "/webhooks/razorpay",
        content=body,
        headers={"X-Razorpay-Signature": _sign(body), "X-Razorpay-Event-Id": "evt_retry_001"},
    )
    assert retry_res.status_code == 200
    assert retry_res.json()["status"] == "received"

    db_session.expire_all()
    ev = db_session.query(WebhookEvent).filter_by(razorpay_event_id="evt_retry_001").first()
    assert ev.processed is True
    assert ev.status == "PROCESSED"
    assert ev.retry_count == 1
    case_retry = db_session.query(RevenueCase).filter_by(payment_id="pay_retry_001").first()
    assert case_retry is not None and case_retry.user_id == merchant.id

    # 2. Fresh concurrent PROCESSING event must not double-process
    inflight_res = client.post(
        "/webhooks/razorpay",
        content=body,
        headers={"X-Razorpay-Signature": _sign(body), "X-Razorpay-Event-Id": "evt_inflight_001"},
    )
    assert inflight_res.status_code == 200
    assert inflight_res.json()["status"] == "processing_in_progress"

    # 3. Stale PROCESSING event (crashed worker) must be recovered cleanly
    stale_res = client.post(
        "/webhooks/razorpay",
        content=stale_body,
        headers={"X-Razorpay-Signature": _sign(stale_body), "X-Razorpay-Event-Id": "evt_stale_001"},
    )
    assert stale_res.status_code == 200
    assert stale_res.json()["status"] == "received"

    db_session.expire_all()
    ev_stale = db_session.query(WebhookEvent).filter_by(razorpay_event_id="evt_stale_001").first()
    assert ev_stale.status == "PROCESSED"
    assert ev_stale.processed is True
    assert ev_stale.retry_count == 2
    assert db_session.query(RevenueCase).filter_by(payment_id="pay_stale_001").count() == 1

    # 4. Retry-exhausted FAILED event must be rejected cleanly
    exhausted_res = client.post(
        "/webhooks/razorpay",
        content=body,
        headers={"X-Razorpay-Signature": _sign(body), "X-Razorpay-Event-Id": "evt_exhausted_001"},
    )
    assert exhausted_res.status_code == 200
    assert exhausted_res.json()["status"] == "retry_limit_exceeded"


def test_webhook_payment_link_paid_recovers_case_idempotently(client, db_session):
    case = RevenueCase(
        customer_id="buyer@example.com",
        order_id="order_orig_1",
        payment_id="pay_orig_1",
        original_payment_id="pay_orig_1",
        recovery_link_id="plink_rec_1",
        case_type="PAYMENT_FAILURE",
        amount=4000.0,
        failure_reason="timeout",
        status="AWAITING_PAYMENT",
        attempt_count=1,
    )
    db_session.add(case)
    db_session.commit()
    db_session.refresh(case)

    paid_body = json.dumps({
        "event": "payment_link.paid",
        "payload": {
            "payment_link": {"entity": {"id": "plink_rec_1", "amount_paid": 400000, "short_url": "https://rzp.io/i/ok"}},
            "payment": {"entity": {"id": "pay_rec_success_1", "amount": 400000, "order_id": "order_rec_1"}},
            "order": {"entity": {"id": "order_rec_1"}},
        },
    }).encode()

    r1 = client.post(
        "/webhooks/razorpay",
        content=paid_body,
        headers={"X-Razorpay-Signature": _sign(paid_body), "X-Razorpay-Event-Id": "evt_paid_1"},
    )
    assert r1.status_code == 200

    db_session.expire_all()
    updated = db_session.query(RevenueCase).filter_by(id=case.id).first()
    assert updated.status == "RECOVERED"
    assert updated.recovered_amount == 4000.0
    assert updated.recovery_payment_id == "pay_rec_success_1"

    # A subsequent payment.failed for the same original payment_id must NOT overwrite RECOVERED
    fail_body = json.dumps({
        "event": "payment.failed",
        "payload": {"payment": {"entity": {"id": "pay_orig_1", "amount": 400000, "error_reason": "timeout"}}},
    }).encode()
    client.post(
        "/webhooks/razorpay",
        content=fail_body,
        headers={"X-Razorpay-Signature": _sign(fail_body), "X-Razorpay-Event-Id": "evt_fail_after_rec"},
    )
    db_session.expire_all()
    assert db_session.query(RevenueCase).filter_by(id=case.id).first().status == "RECOVERED"
    assert db_session.query(AuditLog).filter_by(case_id=case.id, action="PAYMENT_RECOVERED").count() == 1


def test_multiple_merchants_independent_webhooks(client, db_session):
    from app.api.auth import create_access_token, hash_password

    m1 = User(
        username="multi_m1",
        email="m1@example.com",
        password_hash=hash_password("StrongPass123"),
        role="merchant",
        razorpay_account_id="acc_multi_001",
    )
    m2 = User(
        username="multi_m2",
        email="m2@example.com",
        password_hash=hash_password("StrongPass123"),
        role="merchant",
        razorpay_account_id="acc_multi_002",
    )
    db_session.add_all([m1, m2])
    db_session.commit()
    db_session.refresh(m1)
    db_session.refresh(m2)

    body1 = json.dumps({
        "event": "payment.failed",
        "account_id": "acc_multi_001",
        "payload": {"payment": {"entity": {"id": "pay_m1_fail", "order_id": "ord_m1", "amount": 150000, "email": "c1@example.com", "error_reason": "timeout"}}},
    }).encode()
    body2 = json.dumps({
        "event": "payment.failed",
        "account_id": "acc_multi_002",
        "payload": {"payment": {"entity": {"id": "pay_m2_fail", "order_id": "ord_m2", "amount": 250000, "email": "c2@example.com", "error_reason": "card_declined"}}},
    }).encode()
    spoofed_notes_body = json.dumps({
        "event": "payment.failed",
        "payload": {"payment": {"entity": {"id": "pay_spoofed_notes", "order_id": "ord_spoof", "amount": 99000, "email": "spoof@example.com", "notes": {"merchant_user_id": str(m1.id)}}}},
    }).encode()

    assert client.post("/webhooks/razorpay", content=body1, headers={"X-Razorpay-Signature": _sign(body1), "X-Razorpay-Event-Id": "evt_multi_1"}).status_code == 200
    assert client.post("/webhooks/razorpay", content=body2, headers={"X-Razorpay-Signature": _sign(body2), "X-Razorpay-Event-Id": "evt_multi_2"}).status_code == 200
    assert client.post("/webhooks/razorpay", content=spoofed_notes_body, headers={"X-Razorpay-Signature": _sign(spoofed_notes_body), "X-Razorpay-Event-Id": "evt_spoof_notes"}).status_code == 422

    tok1 = create_access_token({"sub": str(m1.id), "role": "merchant"})
    tok2 = create_access_token({"sub": str(m2.id), "role": "merchant"})

    m1_cases = client.get("/api/revenue-cases", headers={"Authorization": f"Bearer {tok1}"}).json()
    m2_cases = client.get("/api/revenue-cases", headers={"Authorization": f"Bearer {tok2}"}).json()
    assert [c["payment_id"] for c in m1_cases] == ["pay_m1_fail"]
    assert [c["payment_id"] for c in m2_cases] == ["pay_m2_fail"]
    assert client.get(f"/api/revenue-cases/{m2_cases[0]['id']}", headers={"Authorization": f"Bearer {tok1}"}).status_code == 403

    # Mismatched account_id in payment_link.paid must not mark Merchant 2's case RECOVERED
    m2_case = db_session.query(RevenueCase).filter_by(id=m2_cases[0]["id"]).first()
    m2_case.recovery_link_id = "plink_m2_only"
    db_session.commit()
    wrong_acct_paid = json.dumps({
        "event": "payment_link.paid",
        "account_id": "acc_multi_001",
        "payload": {
            "payment_link": {"entity": {"id": "plink_m2_only", "amount_paid": 250000}},
            "payment": {"entity": {"id": "pay_cross_attempt", "amount": 250000}},
        },
    }).encode()
    assert client.post("/webhooks/razorpay", content=wrong_acct_paid, headers={"X-Razorpay-Signature": _sign(wrong_acct_paid), "X-Razorpay-Event-Id": "evt_wrong_acct_paid"}).status_code == 200
    db_session.expire_all()
    assert db_session.query(RevenueCase).filter_by(id=m2_cases[0]["id"]).first().status != "RECOVERED"


def test_e2e_test_mode_recovery_lifecycle(client, db_session):
    client.post(
        "/api/auth/signup",
        json={"username": "e2e_merchant", "email": "e2e@example.com", "password": "StrongPass123", "confirmPassword": "StrongPass123"},
    )
    login_res = client.post("/api/auth/login", json={"username_or_email": "e2e@example.com", "password": "StrongPass123"})
    token = login_res.json()["access_token"]
    merchant_id = login_res.json()["user"]["id"]
    headers = {"Authorization": f"Bearer {token}"}

    # Unverified self-claim is blocked; trusted CLI/admin binds verified Razorpay account
    assert client.put("/api/auth/razorpay-account", json={"razorpay_account_id": "acc_E2ETest001"}, headers=headers).status_code == 403
    assign_verified_razorpay_account(db_session, username_or_email="e2e_merchant", razorpay_account_id="acc_E2ETest001")

    fail_payload = json.dumps({
        "event": "payment.failed",
        "account_id": "acc_E2ETest001",
        "payload": {
            "payment": {
                "entity": {
                    "id": "pay_e2e_orig_1",
                    "order_id": "order_e2e_orig_1",
                    "amount": 500000,
                    "currency": "INR",
                    "email": "buyer.e2e@example.com",
                    "error_reason": "timeout",
                    "error_description": "Bank gateway timeout",
                }
            }
        },
    }).encode()
    wh_fail = client.post(
        "/webhooks/razorpay",
        content=fail_payload,
        headers={"X-Razorpay-Signature": _sign(fail_payload), "X-Razorpay-Event-Id": "evt_e2e_fail_1"},
    )
    assert wh_fail.status_code == 200

    cases = client.get("/api/revenue-cases", headers=headers).json()
    assert len(cases) == 1
    case_id = cases[0]["id"]
    assert cases[0]["user_id"] == merchant_id
    assert cases[0]["amount"] == 5000.0

    with patch("app.razorpay.payment_links.razorpay_client.payment_link.create") as mock_link:
        mock_link.return_value = {"id": "plink_e2e_1", "short_url": "https://rzp.io/i/e2e1"}
        exec_res = client.post(f"/recovery/cases/{case_id}/execute", json={"action_type": "RECOVERY_PAYMENT_LINK"}, headers=headers)
        assert exec_res.status_code == 200
        assert exec_res.json()["status"] == "AWAITING_PAYMENT"
        assert mock_link.call_args.args[0]["amount"] == 500000

    paid_payload = json.dumps({
        "event": "payment_link.paid",
        "account_id": "acc_E2ETest001",
        "payload": {
            "payment_link": {"entity": {"id": "plink_e2e_1", "amount_paid": 500000, "short_url": "https://rzp.io/i/e2e1"}},
            "payment": {"entity": {"id": "pay_e2e_rec_1", "amount": 500000, "order_id": "order_e2e_rec_1"}},
            "order": {"entity": {"id": "order_e2e_rec_1"}},
        },
    }).encode()
    wh_paid = client.post(
        "/webhooks/razorpay",
        content=paid_payload,
        headers={"X-Razorpay-Signature": _sign(paid_payload), "X-Razorpay-Event-Id": "evt_e2e_paid_1"},
    )
    assert wh_paid.status_code == 200

    dup_paid = client.post(
        "/webhooks/razorpay",
        content=paid_payload,
        headers={"X-Razorpay-Signature": _sign(paid_payload), "X-Razorpay-Event-Id": "evt_e2e_paid_1"},
    )
    assert dup_paid.status_code == 200
    assert dup_paid.json()["status"] == "already_processed"

    final_case = client.get(f"/api/revenue-cases/{case_id}", headers=headers).json()
    assert final_case["status"] == "RECOVERED"
    assert final_case["recovered_amount"] == 5000.0

    logs = client.get(f"/api/audit-logs?case_id={case_id}", headers=headers).json()
    actions = {entry["action"] for entry in logs}
    assert {"REVENUE_CASE_CREATED", "PAYMENT_LINK_CREATED", "PAYMENT_RECOVERED"}.issubset(actions)
    assert sum(1 for entry in logs if entry["action"] == "PAYMENT_RECOVERED") == 1
