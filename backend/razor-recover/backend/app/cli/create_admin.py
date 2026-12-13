import argparse
import getpass
import os
import re
import sys

from app.api.auth import BCRYPT_MAX_BYTES, hash_password
from app.database.connection import Base, SessionLocal, engine
from app.models.user import User


def validate_admin_password(password: str) -> None:
    if len(password) < 8:
        raise ValueError("Password must be at least 8 characters.")
    if len(password.encode("utf-8")) > BCRYPT_MAX_BYTES:
        raise ValueError("Password must not exceed 72 bytes.")
    if not re.search(r"[A-Z]", password) or not re.search(r"[a-z]", password) or not re.search(r"[0-9]", password):
        raise ValueError("Password must contain uppercase, lowercase, and numeric characters.")


def provision_admin(
    db,
    *,
    username: str,
    email: str,
    password: str | None = None,
    promote_existing: bool = False,
) -> tuple[User, str]:
    """
    Create a first admin user or explicitly promote an existing user from trusted CLI access.
    Never reachable via public HTTP routes.
    """
    clean_username = username.strip()
    clean_email = email.strip().lower()
    if len(clean_username) < 3 or len(clean_username) > 50 or not re.match(r"^[a-zA-Z0-9_.-]+$", clean_username):
        raise ValueError("Invalid username format.")
    if not re.match(r"^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$", clean_email):
        raise ValueError("Invalid email format.")

    existing = (
        db.query(User)
        .filter((User.username.ilike(clean_username)) | (User.email.ilike(clean_email)))
        .first()
    )
    if existing:
        if not promote_existing:
            raise ValueError(
                f"User '{existing.username}' already exists. Pass --promote-existing to grant admin role explicitly."
            )
        existing.role = "admin"
        db.commit()
        db.refresh(existing)
        return existing, "promoted"

    if not password:
        raise ValueError("Password is required when creating a new admin account.")
    validate_admin_password(password)

    user = User(
        username=clean_username,
        email=clean_email,
        password_hash=hash_password(password),
        role="admin",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user, "created"


def assign_verified_razorpay_account(
    db,
    *,
    username_or_email: str,
    razorpay_account_id: str,
) -> User:
    """Bind a verified Razorpay account ID to a specific merchant/admin user from trusted CLI access."""
    ident = (username_or_email or "").strip()
    account_id = (razorpay_account_id or "").strip()
    if not re.match(r"^acc_[A-Za-z0-9]{6,60}$", account_id):
        raise ValueError("Invalid Razorpay account ID format. Expected 'acc_...'.")

    user = (
        db.query(User)
        .filter((User.username.ilike(ident)) | (User.email.ilike(ident)))
        .first()
    )
    if not user:
        raise ValueError(f"User '{ident}' not found.")

    conflict = (
        db.query(User)
        .filter(User.razorpay_account_id == account_id, User.id != user.id)
        .first()
    )
    if conflict:
        raise ValueError(f"Razorpay account ID '{account_id}' is already linked to user id={conflict.id}.")

    user.razorpay_account_id = account_id
    db.commit()
    db.refresh(user)
    return user


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Provision or promote a RazorRecover admin account, or link a verified Razorpay account ID via trusted CLI access."
    )
    parser.add_argument("--username", required=True, help="Target username")
    parser.add_argument("--email", required=False, default="", help="Email address (required when creating new admin)")
    parser.add_argument(
        "--password-env",
        default=None,
        help="Name of environment variable containing the initial password (never pass raw passwords on CLI)",
    )
    parser.add_argument(
        "--promote-existing",
        action="store_true",
        help="Explicitly promote an existing user matching username/email to role=admin",
    )
    parser.add_argument(
        "--link-razorpay-account",
        default=None,
        help="Assign a verified Razorpay account ID (acc_...) to an existing user without altering their role",
    )
    args = parser.parse_args(argv)

    Base.metadata.create_all(bind=engine)

    if args.link_razorpay_account:
        db = SessionLocal()
        try:
            user = assign_verified_razorpay_account(
                db,
                username_or_email=args.username or args.email,
                razorpay_account_id=args.link_razorpay_account,
            )
            print(f"Razorpay account linked: user_id={user.id}, username={user.username}, account_id={user.razorpay_account_id}")
            return 0
        except Exception as exc:
            db.rollback()
            print(f"Error: {exc}", file=sys.stderr)
            return 1
        finally:
            db.close()

    if not args.email:
        print("Error: --email is required when provisioning or promoting an admin.", file=sys.stderr)
        return 1

    password: str | None = None
    if not args.promote_existing:
        if args.password_env:
            password = os.environ.get(args.password_env)
            if not password:
                print(f"Error: environment variable {args.password_env} is empty or unset.", file=sys.stderr)
                return 1
        else:
            pw1 = getpass.getpass("Admin password: ")
            pw2 = getpass.getpass("Confirm admin password: ")
            if pw1 != pw2:
                print("Error: passwords do not match.", file=sys.stderr)
                return 1
            password = pw1

    db = SessionLocal()
    try:
        user, action = provision_admin(
            db,
            username=args.username,
            email=args.email,
            password=password,
            promote_existing=args.promote_existing,
        )
        print(f"Admin account {action}: id={user.id}, username={user.username}, role={user.role}")
        return 0
    except Exception as exc:
        db.rollback()
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
