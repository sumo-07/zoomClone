from datetime import datetime, timezone

from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.auth import COOKIE_NAME, get_current_identity
from app.core.database import get_db
from app.models.chat_message import ChatMessage
from app.models.meeting import Meeting
from app.models.participant import Participant
from app.models.user import User
from app.services.chat_service import serialize_message

router = APIRouter(prefix="/api/meetings", tags=["meeting-chat"])


class ChatHistoryOut(BaseModel):
    messages: list[dict]
    limit: int
    offset: int
    has_more: bool


@router.get("/{code}/chat", response_model=ChatHistoryOut)
def get_chat_history(
    code: str,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    x_participant_id: str | None = Header(default=None, alias="X-Participant-Id"),
    zoom_session: str | None = Cookie(default=None, alias=COOKIE_NAME),
    identity: tuple[User, str] = Depends(get_current_identity),
    db: Session = Depends(get_db),
) -> ChatHistoryOut:
    meeting = db.query(Meeting).filter(Meeting.meeting_code == code).first()
    if meeting is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found")
    if not x_participant_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Participant not found")

    participant = (
        db.query(Participant)
        .filter(Participant.id == x_participant_id, Participant.meeting_id == meeting.id)
        .first()
    )
    if participant is None or participant.is_removed:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Chat history is unavailable")

    active = (
        participant.left_at is None
        and not participant.is_waiting
        and meeting.status != "ended"
    )
    authenticated_owner = bool(
        zoom_session
        and (meeting.host_id == identity[0].id or participant.user_id == identity[0].id)
    )
    if not active and not authenticated_owner:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Chat history is unavailable")

    visible = or_(
        ChatMessage.recipient_participant_id.is_(None),
        ChatMessage.sender_participant_id == participant.id,
        ChatMessage.recipient_participant_id == participant.id,
    )
    query = db.query(ChatMessage).filter(ChatMessage.meeting_id == meeting.id, visible)
    rows = (
        query.order_by(ChatMessage.created_at.desc(), ChatMessage.id.desc())
        .offset(offset)
        .limit(limit + 1)
        .all()
    )
    has_more = len(rows) > limit
    page = list(reversed(rows[:limit]))
    for message in page:
        if message.created_at.tzinfo is None:
            message.created_at = message.created_at.replace(tzinfo=timezone.utc)
    return ChatHistoryOut(
        messages=[serialize_message(message) for message in page],
        limit=limit,
        offset=offset,
        has_more=has_more,
    )
