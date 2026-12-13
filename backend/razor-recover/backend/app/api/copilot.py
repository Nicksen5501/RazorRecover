import logging
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.auth import get_current_user_from_token
from app.database.connection import get_db
from app.models.user import User
from app.services.copilot import ask_copilot

logger = logging.getLogger(__name__)


router = APIRouter(
    prefix="/api/copilot",
    tags=["AI Copilot"]
)


class CopilotRequest(BaseModel):
    message: str


@router.post("/ask")
def copilot(
    request: CopilotRequest,
    current_user: User = Depends(get_current_user_from_token),
    db: Session = Depends(get_db)
):
    try:
        if not request.message.strip():
            raise HTTPException(
                status_code=400,
                detail="Message cannot be empty"
            )

        return ask_copilot(
            db,
            request.message,
            current_user=current_user
        )
    except HTTPException:
        raise
    except Exception:
        logger.exception("Copilot request failed")
        raise HTTPException(
            status_code=500,
            detail="Copilot service failed to process the request"
        )