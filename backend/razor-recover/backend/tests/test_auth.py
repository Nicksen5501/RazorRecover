from datetime import timedelta

import pytest

from app.api import auth as auth_module
from app.api.auth import create_access_token, hash_password
from app.cli.create_admin import assign_verified_razorpay_account, provision_admin
from app.config import Settings, settings
from app.models import AuditLog, RevenueCase, User, WebhookEvent
from app.webhooks.razorpay import _resolve_webhook_merchant_id


def _signup_and_login(client, username: str, email: str, password: str = "StrongPass123"):
    signup_res = client.post(
        "/api/auth/signup",
        json={
            "username": username,
            "email": email,
            "password": password,
            "confirmPassword": password,
        },
    )
    assert signup_res.status_code == 200, signup_res.text

    login_res = client.post(
        "/api/auth/login",
        json={"username_or_email": email, "password": password},
    )
    assert login_res.status_code == 200, login_res.text
    body = login_res.json()
    return body["user"], body["access_token"]


def test_signup_duplicate_login_and_me(client):
    user, token = _signup_and_login(client, "alice_merchant", "alice@example.com")
    assert user["username"] == "alice_merchant"

    # Duplicate email or username rejected
    dup_email = client.post(
        "/api/auth/signup",
        json={
            "username": "alice_two",
            "email": "alice@example.com",
            "password": "StrongPass123",
            "confirmPassword": "StrongPass123",
        },
    )
    assert dup_email.status_code == 400

    dup_user = client.post(
        "/api/auth/signup",
        json={
            "username": "alice_merchant",
            "email": "alice2@example.com",
            "password": "StrongPass123",
            "confirmPassword": "StrongPass123",
        },
    )
    assert dup_user.status_code == 400

    # Incorrect password fails
    bad_login = client.post(
        "/api/auth/login",
        json={"username_or_email": "alice@example.com", "password": "WrongPassword1"},
    )
    assert bad_login.status_code == 400

    # Valid token accesses /api/auth/me
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "alice@example.com"


def test_invalid_malformed_and_expired_tokens(client):
    _signup_and_login(client, "bob_merchant", "bob@example.com")

    for bad_header in [
        {},
        {"Authorization": "Bearer"},
        {"Authorization": "Basic abc123"},
        {"Authorization": "Bearer not.a.jwt"},
    ]:
        res = client.get("/api/auth/me", headers=bad_header)
        assert res.status_code == 401

    non_numeric_sub = create_access_token({"sub": "not_an_int"})
    res_sub = client.get("/api/auth/me", headers={"Authorization": f"Bearer {non_numeric_sub}"})
    assert res_sub.status_code == 401

    expired_token = create_access_token({"sub": "1"}, expires_delta=timedelta(minutes=-5))
    res_exp = client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired_token}"})
    assert res_exp.status_code == 401


def test_login_rate_limiting(client):
    _signup_and_login(client, "ratelimit_user", "rate@example.com")
    for _ in range(settings.RATE_LIMIT_LOGIN_MAX_ATTEMPTS):
        r = client.post(
            "/api/auth/login",
            json={"username_or_email": "rate@example.com", "password": "WrongPassword1"},
        )
        assert r.status_code == 400

    blocked = client.post(
        "/api/auth/login",
        json={"username_or_email": "rate@example.com", "password": "WrongPassword1"},
    )
    assert blocked.status_code == 429


def test_unauthenticated_private_endpoints_return_401(client):
    protected_gets = [
        "/api/revenue-cases",
        "/api/revenue-cases/1",
        "/cases/1",
        "/api/dashboard/stats",
        "/api/dashboard/recovery-performance",
        "/api/customers",
        "/api/recovery/queue",
        "/api/audit-logs",
        "/api/webhooks",
        "/recovery/scheduler/status",
    ]
    for path in protected_gets:
        assert client.get(path).status_code == 401, path

    protected_posts = [
        "/recovery/cases/1/execute",
        "/recovery/cases/1/stop",
        "/recovery/cases/1/re-evaluate",
        "/recovery/cases/1/approve",
        "/api/copilot/ask",
        "/api/test/payment-link",
    ]
    for path in protected_posts:
        assert client.post(path, json={"message": "hi"}).status_code == 401, path


def test_merchant_isolation_forbids_cross_tenant_access(client, db_session):
    user_a, token_a = _signup_and_login(client, "merchant_a", "a@example.com")
    _, token_b = _signup_and_login(client, "merchant_b", "b@example.com")

    case_a = RevenueCase(
        user_id=user_a["id"],
        customer_id="cust_a@example.com",
        payment_id="pay_a_001",
        original_payment_id="pay_a_001",
        case_type="PAYMENT_FAILURE",
        amount=5000.0,
        failure_reason="timeout",
        recovery_probability=0.75,
        expected_recovery=3750.0,
        recommended_action="STANDARD_RECOVERY",
        status="RECOMMENDED",
        attempt_count=0,
    )
    db_session.add(case_a)
    db_session.commit()
    db_session.refresh(case_a)

    db_session.add(
        AuditLog(
            case_id=case_a.id,
            actor="MERCHANT:merchant_a",
            action="REVENUE_CASE_CREATED",
            reason="Owned by Merchant A",
        )
    )
    db_session.commit()

    # Merchant A can access its case
    assert client.get(f"/api/revenue-cases/{case_a.id}", headers={"Authorization": f"Bearer {token_a}"}).status_code == 200
    assert len(client.get("/api/revenue-cases", headers={"Authorization": f"Bearer {token_a}"}).json()) == 1

    # Merchant B cannot see or mutate Merchant A's case
    assert client.get(f"/api/revenue-cases/{case_a.id}", headers={"Authorization": f"Bearer {token_b}"}).status_code == 403
    assert client.get(f"/cases/{case_a.id}", headers={"Authorization": f"Bearer {token_b}"}).status_code == 403
    assert client.post(f"/recovery/cases/{case_a.id}/stop", headers={"Authorization": f"Bearer {token_b}"}).status_code == 403
    assert client.post(f"/recovery/cases/{case_a.id}/execute", headers={"Authorization": f"Bearer {token_b}"}).status_code == 403
    assert client.get(f"/api/audit-logs?case_id={case_a.id}", headers={"Authorization": f"Bearer {token_b}"}).status_code == 403
    assert client.get("/api/revenue-cases", headers={"Authorization": f"Bearer {token_b}"}).json() == []
    assert client.get("/api/audit-logs", headers={"Authorization": f"Bearer {token_b}"}).json() == []

    # Quarantined legacy case (user_id=None) must be hidden from regular merchants and visible only to admin
    null_case = RevenueCase(
        user_id=None,
        customer_id="legacy_quarantined@example.com",
        payment_id="pay_legacy_001",
        original_payment_id="pay_legacy_001",
        case_type="PAYMENT_FAILURE",
        amount=9900.0,
        failure_reason="timeout",
        status="RECOMMENDED",
        attempt_count=0,
    )
    db_session.add(null_case)
    db_session.commit()
    db_session.refresh(null_case)

    for tok in (token_a, token_b):
        assert client.get(f"/api/revenue-cases/{null_case.id}", headers={"Authorization": f"Bearer {tok}"}).status_code == 403
        assert client.post(f"/recovery/cases/{null_case.id}/stop", headers={"Authorization": f"Bearer {tok}"}).status_code == 403
        ids = [c["id"] for c in client.get("/api/revenue-cases", headers={"Authorization": f"Bearer {tok}"}).json()]
        assert null_case.id not in ids

    admin_user = User(
        username="ops_admin",
        email="admin@example.com",
        password_hash=hash_password("AdminPass123"),
        role="admin",
    )
    db_session.add(admin_user)
    db_session.commit()
    admin_login = client.post("/api/auth/login", json={"username_or_email": "admin@example.com", "password": "AdminPass123"})
    assert admin_login.status_code == 200
    admin_token = admin_login.json()["access_token"]

    assert client.get(f"/api/revenue-cases/{null_case.id}", headers={"Authorization": f"Bearer {admin_token}"}).status_code == 200
    admin_ids = [c["id"] for c in client.get("/api/revenue-cases", headers={"Authorization": f"Bearer {admin_token}"}).json()]
    assert null_case.id in admin_ids


def test_password_72_byte_limit_enforced(client):
    _signup_and_login(client, "pw_user", "pw@example.com")
    too_long = "A" * 73

    signup_res = client.post(
        "/api/auth/signup",
        json={
            "username": "pw_user_2",
            "email": "pw2@example.com",
            "password": too_long,
            "confirmPassword": too_long,
        },
    )
    assert signup_res.status_code == 422

    login_res = client.post(
        "/api/auth/login",
        json={"username_or_email": "pw@example.com", "password": too_long},
    )
    assert login_res.status_code == 400


def test_redis_backed_login_rate_limiter_when_configured(client, monkeypatch):
    _signup_and_login(client, "redis_rl_user", "redisrl@example.com")
    buckets: dict[str, list[tuple[str, float]]] = {}

    class FakePipeline:
        def __init__(self):
            self.ops = []

        def zremrangebyscore(self, key, min_score, max_score):
            self.ops.append(("zrem", key, float(max_score)))
            return self

        def zcard(self, key):
            self.ops.append(("zcard", key))
            return self

        def zadd(self, key, mapping):
            self.ops.append(("zadd", key, mapping))
            return self

        def expire(self, key, ttl):
            self.ops.append(("expire", key, ttl))
            return self

        def execute(self):
            results = []
            for op in self.ops:
                kind = op[0]
                if kind == "zrem":
                    _, key, max_s = op
                    buckets[key] = [(m, s) for m, s in buckets.get(key, []) if s > max_s]
                    results.append(0)
                elif kind == "zcard":
                    _, key = op
                    results.append(len(buckets.get(key, [])))
                elif kind == "zadd":
                    _, key, mapping = op
                    lst = buckets.setdefault(key, [])
                    for m, s in mapping.items():
                        lst.append((m, float(s)))
                    results.append(len(mapping))
                elif kind == "expire":
                    results.append(True)
            return results

    class FakeRedis:
        def pipeline(self):
            return FakePipeline()

    monkeypatch.setattr(auth_module, "_get_redis_client", lambda: FakeRedis())

    for _ in range(settings.RATE_LIMIT_LOGIN_MAX_ATTEMPTS):
        res = client.post(
            "/api/auth/login",
            json={"username_or_email": "redisrl@example.com", "password": "WrongPassword1"},
        )
        assert res.status_code == 400

    blocked = client.post(
        "/api/auth/login",
        json={"username_or_email": "redisrl@example.com", "password": "WrongPassword1"},
    )
    assert blocked.status_code == 429
    assert len(buckets) >= 1


def test_cors_blocks_untrusted_origin_and_allows_frontend(client):
    for origin in ("http://localhost:3000", "http://localhost:3001"):
        for path, method in (
            ("/api/dashboard/stats", "GET"),
            ("/api/auth/signup", "POST"),
            ("/api/auth/login", "POST"),
        ):
            ok = client.options(
                path,
                headers={
                    "Origin": origin,
                    "Access-Control-Request-Method": method,
                    "Access-Control-Request-Headers": "Authorization, Content-Type",
                },
            )
            assert ok.status_code == 200, (origin, path)
            assert ok.headers.get("access-control-allow-origin") == origin
            assert ok.headers.get("access-control-allow-credentials") == "true"

    for path, method in (("/api/dashboard/stats", "GET"), ("/api/auth/login", "POST")):
        blocked = client.options(
            path,
            headers={
                "Origin": "https://untrusted.example.com",
                "Access-Control-Request-Method": method,
            },
        )
        assert blocked.status_code == 400
        assert blocked.headers.get("access-control-allow-origin") is None

    with pytest.raises(ValueError, match="Wildcard"):
        _ = Settings(
            RAZORPAY_KEY_ID="rzp_test_dummy",
            RAZORPAY_KEY_SECRET="dummy_secret",
            DATABASE_URL="sqlite://",
            WEBHOOK_SECRET="dummy_webhook",
            JWT_SECRET="test_jwt_secret_at_least_32_chars_long",
            ALLOWED_ORIGINS="*",
        ).cors_origins


def test_merchant_razorpay_account_linking_and_conflict(client, db_session):
    user_a, token_a = _signup_and_login(client, "onboard_a", "onboarda@example.com")
    user_b, token_b = _signup_and_login(client, "onboard_b", "onboardb@example.com")

    # Regular merchants cannot self-claim a Razorpay account ID without verification
    self_claim = client.put(
        "/api/auth/razorpay-account",
        json={"razorpay_account_id": "acc_LiveTest12345"},
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert self_claim.status_code == 403

    provision_admin(
        db_session,
        username="onboard_admin",
        email="onboardadmin@example.com",
        password="AdminStrongPass123",
    )
    admin_tok = client.post(
        "/api/auth/login",
        json={"username_or_email": "onboardadmin@example.com", "password": "AdminStrongPass123"},
    ).json()["access_token"]

    bad_fmt = client.put(
        "/api/auth/razorpay-account",
        json={"razorpay_account_id": "invalid_acc", "user_id": user_a["id"]},
        headers={"Authorization": f"Bearer {admin_tok}"},
    )
    assert bad_fmt.status_code == 422

    link_ok = client.put(
        "/api/auth/razorpay-account",
        json={"razorpay_account_id": "acc_LiveTest12345", "user_id": user_a["id"]},
        headers={"Authorization": f"Bearer {admin_tok}"},
    )
    assert link_ok.status_code == 200
    assert link_ok.json()["user_id"] == user_a["id"]
    assert link_ok.json()["razorpay_account_id"] == "acc_LiveTest12345"

    me_res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token_a}"})
    assert me_res.status_code == 200
    assert me_res.json()["razorpay_account_id"] == "acc_LiveTest12345"

    conflict = client.put(
        "/api/auth/razorpay-account",
        json={"razorpay_account_id": "acc_LiveTest12345", "user_id": user_b["id"]},
        headers={"Authorization": f"Bearer {admin_tok}"},
    )
    assert conflict.status_code == 409

    # Trusted CLI helper binds verified Razorpay account to user_b cleanly
    bound_b = assign_verified_razorpay_account(
        db_session,
        username_or_email="onboard_b",
        razorpay_account_id="acc_LiveTest67890",
    )
    assert bound_b.razorpay_account_id == "acc_LiveTest67890"
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {token_b}"}).json()["razorpay_account_id"] == "acc_LiveTest67890"


def test_merchants_cannot_self_promote_to_admin(client, db_session):
    _, token = _signup_and_login(client, "regular_merch", "regmerch@example.com")

    # Public signup rejects unknown/role fields
    bad_signup = client.post(
        "/api/auth/signup",
        json={
            "username": "evil_admin",
            "email": "evil@example.com",
            "password": "StrongPass123",
            "confirmPassword": "StrongPass123",
            "role": "admin",
        },
    )
    assert bad_signup.status_code == 422
    assert db_session.query(User).filter_by(username="evil_admin").first() is None

    # Account linking rejects extra role field AND blocks non-admin users
    bad_link = client.put(
        "/api/auth/razorpay-account",
        json={"razorpay_account_id": "acc_SelfPromo123", "role": "admin"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert bad_link.status_code == 422
    assert client.put(
        "/api/auth/razorpay-account",
        json={"razorpay_account_id": "acc_SelfPromo123"},
        headers={"Authorization": f"Bearer {token}"},
    ).status_code == 403

    # No HTTP promotion endpoint exists
    assert client.put("/api/auth/me", json={"role": "admin"}, headers={"Authorization": f"Bearer {token}"}).status_code == 405
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).json()["role"] == "merchant"


def test_admin_provisioning_cli_and_quarantined_case_access(client, db_session):
    _, merch_token = _signup_and_login(client, "cli_merch", "climerch@example.com")
    quarantined = RevenueCase(
        user_id=None,
        customer_id="quarantine@example.com",
        payment_id="pay_quarantine_99",
        original_payment_id="pay_quarantine_99",
        case_type="PAYMENT_FAILURE",
        amount=8800.0,
        status="RECOMMENDED",
    )
    db_session.add(quarantined)
    db_session.commit()
    db_session.refresh(quarantined)

    admin_user, action = provision_admin(
        db_session,
        username="root_cli_admin",
        email="rootadmin@example.com",
        password="AdminStrongPass123",
    )
    assert action == "created"
    assert admin_user.role == "admin"

    # Re-running without --promote-existing must refuse overwrite
    with pytest.raises(ValueError, match="already exists"):
        provision_admin(
            db_session,
            username="cli_merch",
            email="climerch@example.com",
            password="AdminStrongPass123",
        )

    admin_login = client.post("/api/auth/login", json={"username_or_email": "rootadmin@example.com", "password": "AdminStrongPass123"})
    assert admin_login.status_code == 200
    admin_tok = admin_login.json()["access_token"]

    assert client.get(f"/api/revenue-cases/{quarantined.id}", headers={"Authorization": f"Bearer {merch_token}"}).status_code == 403
    assert client.get(f"/api/revenue-cases/{quarantined.id}", headers={"Authorization": f"Bearer {admin_tok}"}).status_code == 200


def test_production_forbids_default_webhook_user_id(db_session, monkeypatch):
    with pytest.raises(ValueError, match="DEFAULT_WEBHOOK_USER_ID"):
        Settings(
            ENVIRONMENT="production",
            RAZORPAY_KEY_ID="rzp_test_dummy123",
            RAZORPAY_KEY_SECRET="dummy_secret_123456",
            DATABASE_URL="sqlite://",
            WEBHOOK_SECRET="dummy_webhook_secret",
            JWT_SECRET="prod_jwt_secret_key_at_least_32_chars",
            DEFAULT_WEBHOOK_USER_ID=1,
        )

    user = User(username="prod_fallback_user", email="pfu@example.com", password_hash="x", role="merchant")
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    monkeypatch.setattr(settings, "DEFAULT_WEBHOOK_USER_ID", user.id)
    assert _resolve_webhook_merchant_id(db_session, {"event": "payment.failed"}, {"id": "pay_x"}) is None


def test_redis_disconnect_fallback_and_reconnect(client, monkeypatch):
    _signup_and_login(client, "reconnect_user", "reconn@example.com")
    redis_state = {"online": False, "buckets": {}}

    class FlakyPipeline:
        def __init__(self):
            self.ops = []

        def zremrangebyscore(self, key, min_score, max_score):
            self.ops.append(("zrem", key, float(max_score)))
            return self

        def zcard(self, key):
            self.ops.append(("zcard", key))
            return self

        def zadd(self, key, mapping):
            self.ops.append(("zadd", key, mapping))
            return self

        def expire(self, key, ttl):
            self.ops.append(("expire", key, ttl))
            return self

        def execute(self):
            if not redis_state["online"]:
                raise ConnectionError("Redis temporarily disconnected")
            results = []
            for op in self.ops:
                kind = op[0]
                if kind == "zrem":
                    _, key, max_s = op
                    redis_state["buckets"][key] = [(m, s) for m, s in redis_state["buckets"].get(key, []) if s > max_s]
                    results.append(0)
                elif kind == "zcard":
                    _, key = op
                    results.append(len(redis_state["buckets"].get(key, [])))
                elif kind == "zadd":
                    _, key, mapping = op
                    lst = redis_state["buckets"].setdefault(key, [])
                    for m, s in mapping.items():
                        lst.append((m, float(s)))
                    results.append(len(mapping))
                elif kind == "expire":
                    results.append(True)
            return results

    class FlakyRedis:
        def pipeline(self):
            return FlakyPipeline()

    monkeypatch.setattr(auth_module, "_get_redis_client", lambda: FlakyRedis())

    # While Redis is down, login gracefully falls back to memory without 500 error
    down_res = client.post(
        "/api/auth/login",
        json={"username_or_email": "reconn@example.com", "password": "WrongPassword1"},
    )
    assert down_res.status_code == 400

    # Once Redis reconnects, shared Redis rate limiting resumes and enforces 429
    redis_state["online"] = True
    for _ in range(settings.RATE_LIMIT_LOGIN_MAX_ATTEMPTS):
        res = client.post(
            "/api/auth/login",
            json={"username_or_email": "reconn@example.com", "password": "WrongPassword1"},
        )
        assert res.status_code == 400

    blocked = client.post(
        "/api/auth/login",
        json={"username_or_email": "reconn@example.com", "password": "WrongPassword1"},
    )
    assert blocked.status_code == 429


def test_webhooks_endpoint_isolated_by_merchant(client, db_session):
    import json

    _, tok_a = _signup_and_login(client, "wh_scope_a", "whsa@example.com")
    _, tok_b = _signup_and_login(client, "wh_scope_b", "whsb@example.com")
    assign_verified_razorpay_account(db_session, username_or_email="wh_scope_a", razorpay_account_id="acc_ScopeA11")
    assign_verified_razorpay_account(db_session, username_or_email="wh_scope_b", razorpay_account_id="acc_ScopeB22")

    db_session.add_all([
        WebhookEvent(
            razorpay_event_id="evt_scope_a",
            event_type="payment.failed",
            payload=json.dumps({"event": "payment.failed", "account_id": "acc_ScopeA11", "payload": {"payment": {"entity": {"id": "pay_sa"}}}}),
            processed=True,
            status="PROCESSED",
        ),
        WebhookEvent(
            razorpay_event_id="evt_scope_b",
            event_type="payment.failed",
            payload=json.dumps({"event": "payment.failed", "account_id": "acc_ScopeB22", "payload": {"payment": {"entity": {"id": "pay_sb"}}}}),
            processed=False,
            status="FAILED",
        ),
    ])
    db_session.commit()

    res_a = client.get("/api/webhooks", headers={"Authorization": f"Bearer {tok_a}"}).json()
    res_b = client.get("/api/webhooks", headers={"Authorization": f"Bearer {tok_b}"}).json()
    assert [e["eventId"] for e in res_a["events"]] == ["evt_scope_a"]
    assert res_a["health"]["failedEvents"] == 0
    assert [e["eventId"] for e in res_b["events"]] == ["evt_scope_b"]
    assert res_b["health"]["failedEvents"] == 1
