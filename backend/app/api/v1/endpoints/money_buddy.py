from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.schemas.money_buddy import (
    ChatMessageOut,
    SendMessageRequest,
    SuggestedQuestionOut,
    MoneyBuddyFinancialContextOut,
)
from app.services.ai_service import AIService

router = APIRouter()


@router.get("/context", response_model=MoneyBuddyFinancialContextOut)
def get_financial_context(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return AIService.get_financial_context(db, current_user.id)


@router.get("/messages", response_model=List[ChatMessageOut])
def get_messages(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return AIService.get_messages(db, current_user.id)


@router.post("/chat", response_model=ChatMessageOut)
def chat_with_money_buddy(
    payload: SendMessageRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return AIService.process_chat(
        db=db,
        user_id=current_user.id,
        user_text=payload.message,
        context=payload.context
    )


@router.get("/suggested-questions", response_model=List[SuggestedQuestionOut])
def get_suggested_questions():
    return AIService.get_suggested_questions()


@router.delete("/history")
def clear_history(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    AIService.clear_history(db, current_user.id)
    return {"success": True}

