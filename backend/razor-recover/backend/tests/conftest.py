import os

# Configure isolated test environment BEFORE importing app modules.
os.environ["ENVIRONMENT"] = "test"
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["JWT_SECRET"] = "test_only_jwt_secret_key_for_pytest_suite_32chars"
os.environ["JWT_ALGORITHM"] = "HS256"
os.environ["RAZORPAY_KEY_ID"] = "rzp_test_dummy"
os.environ["RAZORPAY_KEY_SECRET"] = "dummy_razorpay_secret"
os.environ["WEBHOOK_SECRET"] = "test_webhook_secret_12345"
os.environ["ALLOWED_ORIGINS"] = "http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001"
os.environ["OPENAI_API_KEY"] = ""
os.environ["GEMINI_API_KEY"] = ""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import app.database.connection as db_conn
import app.main as main_mod
from app.api.auth import reset_login_rate_limits

# Replace engine with a single shared in-memory SQLite StaticPool engine for tests.
test_engine = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)

db_conn.engine = test_engine
db_conn.SessionLocal = TestSessionLocal
main_mod.engine = test_engine

db_conn.Base.metadata.create_all(bind=test_engine)


def override_get_db():
    db = TestSessionLocal()
    try:
        yield db
    finally:
        db.close()


main_mod.app.dependency_overrides[db_conn.get_db] = override_get_db


@pytest.fixture(autouse=True)
def reset_db_and_limits():
    reset_login_rate_limits()
    db_conn.Base.metadata.drop_all(bind=test_engine)
    db_conn.Base.metadata.create_all(bind=test_engine)
    yield


@pytest.fixture()
def db_session():
    db = TestSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture()
def client():
    with TestClient(main_mod.app) as c:
        yield c
