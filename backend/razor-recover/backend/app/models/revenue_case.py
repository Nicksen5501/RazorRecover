from datetime import datetime

from sqlalchemy import (
    Column,
    Integer,
    String,
    Float,
    DateTime,
    Text,
    ForeignKey
)

from app.database.connection import Base


class RevenueCase(Base):

    __tablename__ = "revenue_cases"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=True,
        index=True
    )

    customer_id = Column(
        String,
        nullable=True,
        index=True
    )

    order_id = Column(
        String,
        nullable=True
    )

    payment_id = Column(
        String,
        nullable=True,
        index=True
    )

    original_payment_id = Column(
        String,
        nullable=True
    )

    recovery_payment_id = Column(
        String,
        nullable=True
    )

    recovery_link_id = Column(
        String,
        nullable=True,
        index=True
    )

    recovery_link_url = Column(
        String,
        nullable=True
    )

    recovered_amount = Column(
        Float,
        default=0
    )

    case_type = Column(
        String,
        nullable=False
    )

    amount = Column(
        Float,
        nullable=False
    )

    failure_reason = Column(
        Text,
        nullable=True
    )

    recovery_probability = Column(
        Float,
        nullable=True
    )

    expected_recovery = Column(
        Float,
        nullable=True
    )

    recommended_action = Column(
        String,
        nullable=True
    )

    status = Column(
        String,
        default="DETECTED",
        index=True
    )

    attempt_count = Column(
        Integer,
        default=0
    )

    last_action_at = Column(
        DateTime,
        nullable=True
    )

    next_action_at = Column(
        DateTime,
        nullable=True
    )

    stop_reason = Column(
        Text,
        nullable=True
    )

    created_at = Column(
        DateTime,
        default=datetime.utcnow
    )

    updated_at = Column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow
    )

    recovery_strategy = Column(
        String,
        nullable=True
    )

    max_attempts = Column(
        Integer,
        default=3
    )

    last_action_type = Column(
        String,
        nullable=True
    )