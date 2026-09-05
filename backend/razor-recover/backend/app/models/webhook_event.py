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

    received_at = Column(
        DateTime,
        default=datetime.utcnow
    )