from datetime import timezone

from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.auth import COOKIE_NAME, get_current_identity, require_current_identity
from app.core.database import get_db
from app.core.participant_auth import require_participant_token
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


class ChatConversationOut(BaseModel):
    meeting_code: str
    meeting_title: str
    meeting_status: str
    participant_id: str | None = None
    last_message: dict




@router.get("/{code}/chat", response_model=ChatHistoryOut)
def get_chat_history(
    code: str,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    x_participant_id: str | None = Header(default=None, alias="X-Participant-Id"),
    x_participant_token: str | None = Header(default=None, alias="X-Participant-Token"),
    zoom_session: str | None = Cookie(default=None, alias=COOKIE_NAME),
    db: Session = Depends(get_db),
) -> ChatHistoryOut:
    meeting = db.query(Meeting).filter(Meeting.meeting_code == code).first()
    if meeting is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found")
    identity: tuple[User, str] | None = None
    participant = None
    if x_participant_id or x_participant_token:
        require_participant_token(x_participant_token, x_participant_id or "", meeting.id)
        participant = db.query(Participant).filter(
            Participant.id == x_participant_id,
            Participant.meeting_id == meeting.id,
            Participant.left_at.is_(None),
            Participant.is_removed.is_(False),
        ).first()
        if participant is None:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Chat history is unavailable")
    else:
        identity = require_current_identity(zoom_session=zoom_session, db=db)
        participant = db.query(Participant).filter(
            Participant.meeting_id == meeting.id,
            Participant.user_id == identity[0].id,
        ).order_by(Participant.joined_at.desc()).first()
        if participant is None and meeting.host_id == identity[0].id:
            participant = db.query(Participant).filter(
                Participant.meeting_id == meeting.id, Participant.role == "host"
            ).order_by(Participant.joined_at.desc()).first()
    if participant is not None and participant.is_removed:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Chat history is unavailable")

    active = (
        participant is not None
        and participant.left_at is None
        and not participant.is_waiting
        and meeting.status != "ended"
    )
    authenticated_owner = bool(
        identity is not None and (
            meeting.host_id == identity[0].id
            or (participant is not None and participant.user_id == identity[0].id)
        )
    )
    if not active and not authenticated_owner:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Chat history is unavailable")
    query = db.query(ChatMessage).filter(ChatMessage.meeting_id == meeting.id)
    if participant is not None:
        query = query.filter(or_(
            ChatMessage.recipient_participant_id.is_(None),
            ChatMessage.sender_participant_id == participant.id,
            ChatMessage.recipient_participant_id == participant.id,
        ))
    else:
        query = query.filter(ChatMessage.recipient_participant_id.is_(None))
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


@router.get("/chat/conversations", response_model=list[ChatConversationOut])
def list_chat_conversations(
    zoom_session: str | None = Cookie(default=None, alias=COOKIE_NAME),
    identity: tuple[User, str] = Depends(get_current_identity),
    db: Session = Depends(get_db),
) -> list[ChatConversationOut]:
    if not zoom_session:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sign in to view meeting chat history")

    participant_rows = db.query(Participant).filter(Participant.user_id == identity[0].id).all()
    participant_by_meeting: dict[str, Participant] = {}
    for row in participant_rows:
        existing = participant_by_meeting.get(row.meeting_id)
        if existing is None or row.joined_at >= existing.joined_at:
            participant_by_meeting[row.meeting_id] = row

    meetings = db.query(Meeting).filter(
        (Meeting.host_id == identity[0].id)
        | (Meeting.id.in_(list(participant_by_meeting.keys()) or ["__none__"]))
    ).all()
    if not meetings:
        return []

    missing_host_meeting_ids = [
        m.id for m in meetings
        if m.id not in participant_by_meeting and m.host_id == identity[0].id
    ]
    if missing_host_meeting_ids:
        host_parts = (
            db.query(Participant)
            .filter(
                Participant.meeting_id.in_(missing_host_meeting_ids),
                Participant.role == "host",
            )
            .order_by(Participant.joined_at.desc())
            .all()
        )
        for hp in host_parts:
            participant_by_meeting.setdefault(hp.meeting_id, hp)

    meeting_ids = [m.id for m in meetings]
    participant_ids = [p.id for p in participant_by_meeting.values()]
    visibility_filter = (
        or_(
            ChatMessage.recipient_participant_id.is_(None),
            ChatMessage.sender_participant_id.in_(participant_ids),
            ChatMessage.recipient_participant_id.in_(participant_ids),
        )
        if participant_ids
        else ChatMessage.recipient_participant_id.is_(None)
    )
    ranked = (
        db.query(
            ChatMessage.id.label("msg_id"),
            func.row_number()
            .over(
                partition_by=ChatMessage.meeting_id,
                order_by=(ChatMessage.created_at.desc(), ChatMessage.id.desc()),
            )
            .label("rn"),
        )
        .filter(ChatMessage.meeting_id.in_(meeting_ids), visibility_filter)
        .subquery()
    )
    last_messages = (
        db.query(ChatMessage)
        .join(ranked, ChatMessage.id == ranked.c.msg_id)
        .filter(ranked.c.rn == 1)
        .all()
    )
    last_message_by_meeting = {msg.meeting_id: msg for msg in last_messages}

    conversations: list[ChatConversationOut] = []
    for meeting in meetings:
        last_message = last_message_by_meeting.get(meeting.id)
        if last_message is None:
            continue
        participant = participant_by_meeting.get(meeting.id)
        conversations.append(ChatConversationOut(
            meeting_code=meeting.meeting_code,
            meeting_title=meeting.title,
            meeting_status=meeting.status,
            participant_id=participant.id if participant else None,
            last_message=serialize_message(last_message),
        ))
    conversations.sort(key=lambda item: item.last_message.get("created_at", ""), reverse=True)
    return conversations
