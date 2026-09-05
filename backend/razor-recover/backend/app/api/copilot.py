from fastapi import (
    APIRouter,
    HTTPException,
    Depends
)

from pydantic import BaseModel

from app.database.connection import SessionLocal

from app.services.copilot import (
    ask_copilot
)

from app.models.user import User
from app.api.auth import get_current_user_from_token


router = APIRouter(
    prefix="/api/copilot",
    tags=["AI Copilot"]
)


class CopilotRequest(BaseModel):

    message: str


@router.post("/ask")
def copilot(
    request: CopilotRequest,
    current_user: User = Depends(get_current_user_from_token)
):

    db = SessionLocal()

    try:

        if not request.message.strip():

            raise HTTPException(
                status_code=400,
                detail="Message cannot be empty"
            )

        result = ask_copilot(
            db,
            request.message
        )

        return result
    
    except HTTPException:
        raise

    except Exception as e:

        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:

        db.close()