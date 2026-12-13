from datetime import datetime

from sqlalchemy import Column, Integer, String, Text, Boolean, DateTime

from app.database.connection import Base


class WebhookEvent(Base):

    __tablename__ = "webhook_events"

    id = Column(Integer, primary_key=True)

    razorpay_event_id = Column(
        String,
        unique=True,
        index=True,
        nullable=False
    )

    event_type = Column(String, nullable=False)

    payload = Column(Text, nullable=False)

    processed = Column(
        Boolean,
        default=False
    )

    status = Column(
        String(32),
        default="RECEIVED",
        nullable=False,
        index=True
    )

    retry_count = Column(
        Integer,
        default=0,
        nullable=False
    )

    last_error = Column(
        Text,
        nullable=True
    )

    received_at = Column(
        DateTime,
        default=datetime.utcnow
    )

    processing_started_at = Column(
        DateTime,
        nullable=True,
        index=True
    )

    processed_at = Column(
        DateTime,
        nullable=True
    )