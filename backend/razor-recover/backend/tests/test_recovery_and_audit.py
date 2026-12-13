from datetime import datetime, timedelta
from unittest.mock import patch

import pytest

from app.models import AuditLog, RevenueCase, User
from app.services.adaptive_recovery import compute_backoff_hours, schedule_next_recovery
from app.services.decision_engine import calculate_recovery_score, choose_action, choose_strategy
from app.services.recovery_action import execute_recovery
from app.services.recovery_state import validate_transition
from app.services.scheduler import process_due_recovery_cases


def _auth_headers(client, username="ops_user", email="ops@example.com"):
    client.post(
        "/api/auth/signup",
        json={"username": username, "email": email, "password": "StrongPass123", "confirmPassword": "StrongPass123"},
    )
    res = client.post("/api/auth/login", json={"username_or_email": email, "password": "StrongPass123"})
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_recovery_scoring_and_recommendations():
    high_score = calculate_recovery_score(amount=25000, failure_reason="timeout", previous_failures=0)
    low_score = calculate_recovery_score(amount=200, failure_reason="card_declined", previous_failures=3)
    assert high_score == 0.8
    assert low_score < 0.3
    assert choose_action(high_score, 25000, "timeout", 0) == "HIGH_PRIORITY_RECOVERY"
    assert choose_action(low_score, 200, "card_declined", 3) == "MANUAL_REVIEW"
    assert choose_strategy(0.8, 10000, "timeout", 0) == "RETRY_PAYMENT"
    assert choose_strategy(0.5, 5000, "card_declined", 1) == "RECOVERY_PAYMENT_LINK"


def test_state_transition_validation():
    validate_transition("RECOMMENDED", "ACTION_QUEUED")
    with pytest.raises(ValueError):
        validate_transition("STOPPED", "RECOVERED")
    with pytest.raises(ValueError):
        validate_transition("RECOVERED", "ACTION_QUEUED")


def test_execute_recovery_enforces_attempt_limit_cooldown_manual_review_and_stopped(db_session):
    # 1. Stopped case cannot execute
    stopped = RevenueCase(case_type="PAYMENT_FAILURE", amount=2000, status="STOPPED", attempt_count=0)
    db_session.add(stopped)
    db_session.commit()
    res_stopped = execute_recovery(db_session, stopped)
    assert res_stopped["success"] is False
    assert res_stopped["status"] == "STOPPED"

    # 2. Manual review requires approval
    manual = RevenueCase(case_type="PAYMENT_FAILURE", amount=50000, status="APPROVAL_REQUIRED", attempt_count=0)
    db_session.add(manual)
    db_session.commit()
    res_manual = execute_recovery(db_session, manual)
    assert res_manual["success"] is False
    assert "manual review" in res_manual["reason"].lower()

    # 3. Attempt limit stops case
    maxed = RevenueCase(case_type="PAYMENT_FAILURE", amount=2000, status="RECOMMENDED", attempt_count=3, max_attempts=3)
    db_session.add(maxed)
    db_session.commit()
    res_maxed = execute_recovery(db_session, maxed)
    assert res_maxed["success"] is False
    assert maxed.status == "STOPPED"

    # 4. Cooldown blocks execution while next_action_at is in future
    cooled = RevenueCase(
        case_type="PAYMENT_FAILURE",
        amount=2000,
        status="ACTION_QUEUED",
        attempt_count=1,
        next_action_at=datetime.utcnow() + timedelta(hours=2),
    )
    db_session.add(cooled)
    db_session.commit()
    res_cooled = execute_recovery(db_session, cooled)
    assert res_cooled["success"] is False
    assert "cooldown" in res_cooled["reason"].lower()


def test_adaptive_backoff_and_scheduler_execution(db_session):
    assert compute_backoff_hours(1) == 6
    assert compute_backoff_hours(2) == 12
    assert compute_backoff_hours(3) == 24

    case = RevenueCase(
        customer_id="sched@example.com",
        case_type="PAYMENT_FAILURE",
        amount=5000,
        failure_reason="timeout",
        status="AWAITING_PAYMENT",
        attempt_count=1,
        max_attempts=3,
    )
    db_session.add(case)
    db_session.commit()

    scheduled = schedule_next_recovery(db_session, case, actor="MERCHANT:ops_user")
    assert scheduled["allowed"] is True
    assert case.status == "ACTION_QUEUED"
    assert scheduled["backoff_hours"] == 6

    # Make case due immediately and run scheduler with mocked Razorpay
    case.next_action_at = datetime.utcnow() - timedelta(minutes=1)
    db_session.commit()

    with patch("app.razorpay.payment_links.razorpay_client.payment_link.create") as mock_link:
        mock_link.return_value = {"id": "plink_sched_1", "short_url": "https://rzp.io/i/sched1"}
        summary = process_due_recovery_cases(db_session)

    assert summary["processed"] == 1
    assert summary["succeeded"] == 1
    assert case.status == "AWAITING_PAYMENT"
    assert case.attempt_count == 2


def test_audit_log_actor_reason_and_filters(client, db_session):
    headers = _auth_headers(client, "auditor", "auditor@example.com")
    auditor = db_session.query(User).filter_by(username="auditor").first()
    c1 = RevenueCase(user_id=auditor.id, case_type="PAYMENT_FAILURE", amount=3000, status="RECOMMENDED", attempt_count=0)
    c2 = RevenueCase(user_id=auditor.id, case_type="PAYMENT_FAILURE", amount=4000, status="RECOMMENDED", attempt_count=0)
    db_session.add_all([c1, c2])
    db_session.commit()
    db_session.refresh(c1)
    db_session.refresh(c2)

    stop_res = client.post(
        f"/recovery/cases/{c1.id}/stop",
        json={"note": "Customer requested cancellation"},
        headers=headers,
    )
    assert stop_res.status_code == 200

    db_session.add(AuditLog(case_id=c2.id, actor="WEBHOOK", action="REVENUE_CASE_CREATED", reason="Failure detected"))
    db_session.commit()

    by_case = client.get(f"/api/audit-logs?case_id={c1.id}", headers=headers).json()
    assert len(by_case) == 1
    assert by_case[0]["actor"] == "MERCHANT:auditor"
    assert by_case[0]["reason"] == "Customer requested cancellation"

    by_actor = client.get("/api/audit-logs?actor=WEBHOOK", headers=headers).json()
    assert len(by_actor) == 1
    assert by_actor[0]["case_id"] == c2.id

    by_action = client.get("/api/audit-logs?action=RECOVERY_STOPPED", headers=headers).json()
    assert len(by_action) == 1
    assert by_action[0]["case_id"] == c1.id


def test_atomic_audit_transaction_rolls_back_on_audit_failure(db_session):
    case = RevenueCase(
        customer_id="atomic@example.com",
        case_type="PAYMENT_FAILURE",
        amount=6000,
        failure_reason="timeout",
        status="RECOMMENDED",
        recovery_strategy="RECOVERY_PAYMENT_LINK",
        attempt_count=0,
    )
    db_session.add(case)
    db_session.commit()
    db_session.refresh(case)

    with (
        patch("app.razorpay.payment_links.razorpay_client.payment_link.create") as mock_link,
        patch("app.services.recovery_action.log_action", side_effect=RuntimeError("simulated audit write failure")),
    ):
        mock_link.return_value = {"id": "plink_atomic_1", "short_url": "https://rzp.io/i/atomic"}
        with pytest.raises(RuntimeError, match="simulated audit write failure"):
            execute_recovery(db_session, case, actor="MERCHANT:atomic")

    db_session.rollback()
    db_session.expire_all()
    unchanged = db_session.query(RevenueCase).filter_by(id=case.id).first()
    assert unchanged.status == "RECOMMENDED"
    assert unchanged.attempt_count == 0
    assert unchanged.recovery_link_id is None


def test_copilot_fallback_without_external_keys(client, db_session):
    headers = _auth_headers(client, "cop_user", "cop@example.com")
    cop_user = db_session.query(User).filter_by(username="cop_user").first()
    db_session.add(
        RevenueCase(
            user_id=cop_user.id,
            customer_id="vip@example.com",
            case_type="PAYMENT_FAILURE",
            amount=12000,
            failure_reason="timeout",
            recovery_probability=0.8,
            status="RECOVERED",
            recovered_amount=12000,
        )
    )
    db_session.commit()

    res = client.post("/api/copilot/ask", json={"message": "How much revenue have we recovered?"}, headers=headers)
    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert "12,000" in body["answer"]


def test_manual_review_endpoint_moves_case_and_records_audit(client, db_session):
    headers = _auth_headers(client, "rev_user", "rev@example.com")
    rev_user = db_session.query(User).filter_by(username="rev_user").first()

    active = RevenueCase(
        user_id=rev_user.id,
        customer_id="manual@example.com",
        case_type="PAYMENT_FAILURE",
        amount=4500,
        status="ACTION_QUEUED",
        next_action_at=datetime.utcnow() + timedelta(hours=3),
    )
    stopped = RevenueCase(
        user_id=rev_user.id,
        customer_id="stopped@example.com",
        case_type="PAYMENT_FAILURE",
        amount=4500,
        status="STOPPED",
    )
    db_session.add_all([active, stopped])
    db_session.commit()
    db_session.refresh(active)
    db_session.refresh(stopped)

    res = client.post(
        f"/recovery/cases/{active.id}/manual-review",
        json={"note": "High dispute risk"},
        headers=headers,
    )
    assert res.status_code == 200
    assert res.json()["status"] == "APPROVAL_REQUIRED"

    db_session.expire_all()
    updated = db_session.query(RevenueCase).filter_by(id=active.id).first()
    assert updated.status == "APPROVAL_REQUIRED"
    assert updated.next_action_at is None
    audit = db_session.query(AuditLog).filter_by(case_id=active.id, action="MANUAL_REVIEW_REQUESTED").first()
    assert audit is not None and audit.reason == "High dispute risk"

    assert client.post(f"/recovery/cases/{stopped.id}/manual-review", headers=headers).status_code == 400
