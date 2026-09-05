from fastapi import APIRouter
from app.database.connection import SessionLocal
from app.models.webhook_event import WebhookEvent
from app.config import settings

router = APIRouter(
    prefix="/api/webhooks",
    tags=["Webhooks"]
)

@router.get("")
def get_webhooks():
    db = SessionLocal()
    try:
        events = (
            db.query(WebhookEvent)
            .order_by(WebhookEvent.received_at.desc())
            .all()
        )

        event_list = []
        for event in events:
            event_list.append({
                "id": event.id,
                "eventId": event.razorpay_event_id,
                "eventType": event.event_type,
                "status": "PROCESSED" if event.processed else "PENDING",
                "receivedAt": event.received_at.isoformat() if event.received_at else None,
                "processedAt": event.received_at.isoformat() if (event.processed and event.received_at) else None,
                "payload": event.payload
            })

        has_webhook_secret = bool(settings.WEBHOOK_SECRET)
        last_event = events[0].received_at.isoformat() if (events and events[0].received_at) else None
        
        last_successful = None
        for event in events:
            if event.processed and event.received_at:
                last_successful = event.received_at.isoformat()
                break
        
        return {
            "events": event_list,
            "health": {
                "connected": has_webhook_secret,
                "lastEvent": last_event,
                "lastSuccessfulEvent": last_successful,
                "failedEvents": 0,
                "processingStatus": f"{len(events)} live events recorded" if events else "No live events"
            }
        }
    finally:
        db.close()
