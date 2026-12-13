from collections import defaultdict, deque
import logging
import re
import time
from datetime import datetime, timedelta, timezone
from threading import Lock
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Header, Request, status
from pydantic import BaseModel, ConfigDict, field_validator
from sqlalchemy import or_
from sqlalchemy.orm import Session
import bcrypt
from jose import JWTError, jwt

from app.config import settings
from app.database.connection import get_db
from app.models.revenue_case import RevenueCase
from app.models.user import User

logger = logging.getLogger(__name__)

BCRYPT_MAX_BYTES = 72
_login_attempts: dict[str, deque[float]] = defaultdict(deque)
_rate_limit_lock = Lock()
_redis_client = None


def _get_redis_client():
    """Return a lazily initialized Redis client when REDIS_URL is configured."""
    global _redis_client
    if not settings.REDIS_URL:
        return None
    if _redis_client is None:
        try:
            import redis
            _redis_client = redis.Redis.from_url(
                settings.REDIS_URL,
                socket_connect_timeout=0.5,
                socket_timeout=0.5,
                decode_responses=True,
            )
        except Exception as exc:
            logger.warning("Redis rate limiter unavailable, using in-memory fallback: %s", type(exc).__name__)
            _redis_client = None
    return _redis_client


def reset_login_rate_limits() -> None:
    """Clear login rate limit state (for tests)."""
    with _rate_limit_lock:
        _login_attempts.clear()
    client = _get_redis_client()
    if client is not None:
        try:
            keys = client.keys("login_rl:*")
            if keys:
                client.delete(*keys)
        except Exception:
            pass


def _check_login_rate_limit(key: str) -> None:
    """Enforce a sliding-window rate limit on failed login attempts (Redis when configured, memory fallback)."""
    window = max(1, settings.RATE_LIMIT_LOGIN_WINDOW_SECONDS)
    max_attempts = max(1, settings.RATE_LIMIT_LOGIN_MAX_ATTEMPTS)
    client = _get_redis_client()

    if client is not None:
        redis_key = f"login_rl:{key}"
        now_ms = int(time.time() * 1000)
        cutoff_ms = now_ms - (window * 1000)
        try:
            pipe = client.pipeline()
            pipe.zremrangebyscore(redis_key, 0, cutoff_ms)
            pipe.zcard(redis_key)
            _, count = pipe.execute()
            if int(count) >= max_attempts:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many failed login attempts. Please try again later."
                )
            return
        except HTTPException:
            raise
        except Exception as exc:
            logger.warning("Redis rate limit check failed, falling back to memory: %s", type(exc).__name__)

    now = time.monotonic()
    with _rate_limit_lock:
        bucket = _login_attempts[key]
        while bucket and now - bucket[0] > window:
            bucket.popleft()
        if len(bucket) >= max_attempts:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many failed login attempts. Please try again later."
            )


def _record_failed_login(key: str) -> None:
    window = max(1, settings.RATE_LIMIT_LOGIN_WINDOW_SECONDS)
    client = _get_redis_client()
    if client is not None:
        redis_key = f"login_rl:{key}"
        now_ms = int(time.time() * 1000)
        member = f"{now_ms}:{time.monotonic_ns()}"
        try:
            pipe = client.pipeline()
            pipe.zadd(redis_key, {member: now_ms})
            pipe.expire(redis_key, window + 5)
            pipe.execute()
            return
        except Exception as exc:
            logger.warning("Redis rate limit record failed, falling back to memory: %s", type(exc).__name__)

    now = time.monotonic()
    with _rate_limit_lock:
        _login_attempts[key].append(now)


def _clear_failed_logins(key: str) -> None:
    client = _get_redis_client()
    if client is not None:
        try:
            client.delete(f"login_rl:{key}")
        except Exception:
            pass
    with _rate_limit_lock:
        _login_attempts.pop(key, None)


def hash_password(password: str) -> str:
    pwd_bytes = password.encode("utf-8")
    if len(pwd_bytes) > BCRYPT_MAX_BYTES:
        raise ValueError("Password must not exceed 72 bytes.")
    return bcrypt.hashpw(pwd_bytes, bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, hashed_password: str) -> bool:
    pwd_bytes = password.encode("utf-8")
    if len(pwd_bytes) > BCRYPT_MAX_BYTES:
        return False
    try:
        return bcrypt.checkpw(pwd_bytes, hashed_password.encode("utf-8"))
    except Exception:
        return False


router = APIRouter(prefix="/api/auth", tags=["Authentication"])


class SignUpRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: str
    email: str
    password: str
    confirmPassword: Optional[str] = None
    confirm_password: Optional[str] = None

    @field_validator("username")
    def validate_username(cls, v: str) -> str:
        username = v.strip()
        if not username or len(username) < 3 or len(username) > 50:
            raise ValueError("Username must be between 3 and 50 characters.")
        if not re.match(r"^[a-zA-Z0-9_.-]+$", username):
            raise ValueError("Username contains invalid characters.")
        return username

    @field_validator("email")
    def validate_email(cls, v: str) -> str:
        email = v.strip().lower()
        if not re.match(r"^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$", email):
            raise ValueError("Invalid email format.")
        return email

    @field_validator("password")
    def validate_password(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters.")
        if len(v.encode("utf-8")) > BCRYPT_MAX_BYTES:
            raise ValueError("Password must not exceed 72 bytes.")
        if not re.search(r"[A-Z]", v):
            raise ValueError("Password must contain at least one uppercase letter.")
        if not re.search(r"[a-z]", v):
            raise ValueError("Password must contain at least one lowercase letter.")
        if not re.search(r"[0-9]", v):
            raise ValueError("Password must contain at least one number.")
        return v


class LoginRequest(BaseModel):
    username_or_email: Optional[str] = None
    email: Optional[str] = None
    username: Optional[str] = None
    password: str


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    now = datetime.now(timezone.utc)
    expire = now + (expires_delta or timedelta(days=settings.ACCESS_TOKEN_EXPIRE_DAYS))
    to_encode.update({"exp": expire, "iat": now})
    return jwt.encode(to_encode, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def get_current_user_from_token(
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db)
) -> User:
    if not authorization:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid authentication token"
        )
    parts = authorization.strip().split()
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1]:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid authentication token"
        )
    token = parts[1]
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET,
            algorithms=[settings.JWT_ALGORITHM]
        )
        raw_sub = payload.get("sub")
        if raw_sub is None or isinstance(raw_sub, bool):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token payload")
        parsed_user_id = int(str(raw_sub).strip())
        if parsed_user_id <= 0:
            raise ValueError("Subject must be positive")
    except (JWTError, ValueError, TypeError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")

    user = db.query(User).filter(User.id == parsed_user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    return user


def is_admin_user(user: User) -> bool:
    return (getattr(user, "role", None) or "merchant").lower() == "admin"


def accessible_cases_filter(current_user: User):
    """
    Strictly isolate cases by merchant ownership.
    Regular merchants see only `RevenueCase.user_id == current_user.id`.
    Quarantined `user_id IS NULL` cases are accessible only to authorized admin users.
    """
    if is_admin_user(current_user):
        return or_(RevenueCase.user_id == current_user.id, RevenueCase.user_id.is_(None))
    return RevenueCase.user_id == current_user.id


def get_authorized_case(db: Session, case_id: int, current_user: User) -> RevenueCase:
    """Fetch a RevenueCase and enforce strict merchant ownership (404 if missing, 403 if unauthorized)."""
    case = db.query(RevenueCase).filter(RevenueCase.id == case_id).first()
    if not case:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Revenue case not found"
        )
    if case.user_id is None:
        if not is_admin_user(current_user):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to access quarantined revenue case"
            )
        return case
    if case.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to access this revenue case"
        )
    return case


@router.post("/signup")
@router.post("/register")
def signup(payload: SignUpRequest, db: Session = Depends(get_db)):
    confirm = payload.confirmPassword if payload.confirmPassword is not None else payload.confirm_password
    if confirm is not None and confirm != payload.password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Passwords do not match"
        )

    existing_username = db.query(User).filter(User.username.ilike(payload.username)).first()
    if existing_username:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already exists"
        )

    existing_email = db.query(User).filter(User.email.ilike(payload.email)).first()
    if existing_email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )

    password_hash = hash_password(payload.password)

    new_user = User(
        username=payload.username,
        email=payload.email,
        password_hash=password_hash,
        role="merchant",
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    return {
        "success": True,
        "message": "Account created successfully",
        "user": {
            "id": new_user.id,
            "username": new_user.username,
            "email": new_user.email,
            "role": new_user.role,
        }
    }


@router.post("/login")
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    raw_ident = payload.username_or_email or payload.email or payload.username or ""
    identifier = raw_ident.strip().lower()
    client_host = request.client.host if request.client else "unknown"
    rate_key = f"{client_host}:{identifier or 'empty'}"

    _check_login_rate_limit(rate_key)

    generic_error = HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Invalid username/email or password"
    )

    if not identifier:
        _record_failed_login(rate_key)
        raise generic_error

    user = db.query(User).filter(
        (User.username.ilike(identifier)) | (User.email.ilike(identifier))
    ).first()

    if not user or not verify_password(payload.password, user.password_hash):
        _record_failed_login(rate_key)
        raise generic_error

    _clear_failed_logins(rate_key)
    role = getattr(user, "role", None) or "merchant"
    access_token = create_access_token(
        data={"sub": str(user.id), "username": user.username, "email": user.email, "role": role}
    )

    return {
        "success": True,
        "message": "Login successful",
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "role": role,
            "razorpay_account_id": getattr(user, "razorpay_account_id", None),
        }
    }


class RazorpayAccountLinkRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    razorpay_account_id: str
    user_id: Optional[int] = None

    @field_validator("razorpay_account_id")
    @classmethod
    def validate_razorpay_account_id(cls, v: str) -> str:
        account_id = (v or "").strip()
        if not re.match(r"^acc_[A-Za-z0-9]{6,60}$", account_id):
            raise ValueError("Invalid Razorpay account ID format. Expected format starting with 'acc_'.")
        return account_id


@router.put("/razorpay-account")
def link_razorpay_account(
    payload: RazorpayAccountLinkRequest,
    current_user: User = Depends(get_current_user_from_token),
    db: Session = Depends(get_db),
):
    if not is_admin_user(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "Self-service Razorpay account claiming is disabled because account ownership "
                "cannot be verified via single-tenant API keys. Ask an administrator to verify and bind your account ID."
            ),
        )

    target_user_id = payload.user_id if payload.user_id is not None else current_user.id
    target_user = db.query(User).filter(User.id == target_user_id).first()
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Target merchant user not found",
        )

    conflict = (
        db.query(User)
        .filter(
            User.razorpay_account_id == payload.razorpay_account_id,
            User.id != target_user.id,
        )
        .first()
    )
    if conflict:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Razorpay account ID is already linked to another merchant",
        )

    target_user.razorpay_account_id = payload.razorpay_account_id
    db.commit()
    db.refresh(target_user)
    return {
        "success": True,
        "user_id": target_user.id,
        "razorpay_account_id": target_user.razorpay_account_id,
        "verified_by_admin_id": current_user.id,
    }


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user_from_token)):
    return {
        "id": current_user.id,
        "username": current_user.username,
        "email": current_user.email,
        "role": getattr(current_user, "role", None) or "merchant",
        "razorpay_account_id": getattr(current_user, "razorpay_account_id", None),
        "created_at": current_user.created_at
    }
