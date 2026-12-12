import threading
import time
import uuid
from collections import defaultdict, deque
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models.chat_message import ChatMessage
from app.models.meeting import Meeting
from app.models.participant import Participant

CHAT_PERMISSIONS = {
    "no_one",
    "host_only",
    "everyone_publicly",
    "everyone_publicly_and_privately",
}
REACTION_EMOJI = {"👏", "👍", "❤️", "😂", "😮", "🎉", "✅", "❌", "⏪", "⏩"}
message_rate_limits: dict[tuple[str, str], deque[float]] = defaultdict(deque)
reaction_rate_limits: dict[tuple[str, str], deque[float]] = defaultdict(deque)
_rate_lock = threading.Lock()


def active_participant(db: Session, meeting: Meeting, participant_id: str) -> Participant | None:
    return (
        db.query(Participant)
        .filter(
            Participant.id == participant_id,
            Participant.meeting_id == meeting.id,
            Participant.left_at.is_(None),
            Participant.is_removed.is_(False),
            Participant.is_waiting.is_(False),
        )
        .first()
    )


def chat_permission_error(meeting: Meeting, sender: Participant, recipient_id: str | None) -> str | None:
    if sender.role == "host":
        return None
    if not meeting.participants_can_chat:
        return "The host has turned off participant chat."
    if meeting.chat_permission == "no_one":
        return "The host has turned off participant chat."
    if meeting.chat_permission == "host_only":
        if recipient_id != _host_participant_id(meeting):
            return "The host only allows messages to the host."
    elif meeting.chat_permission == "everyone_publicly" and recipient_id is not None:
        return "The host only allows messages to Meeting Group Chat."
    return None


def _host_participant_id(meeting: Meeting) -> str | None:
    return next((participant.id for participant in meeting.participants if participant.role == "host"), None)


def consume_rate_limit(
    bucket: dict[tuple[str, str], deque[float]], meeting_id: str, participant_id: str, limit: int, window: float
) -> bool:
    now = time.monotonic()
    key = (meeting_id, participant_id)
    with _rate_lock:
        events = bucket[key]
        while events and now - events[0] >= window:
            events.popleft()
        if len(events) >= limit:
            return False
        events.append(now)
        return True


def create_chat_message(
    db: Session,
    meeting: Meeting,
    sender: Participant | None,
    recipient_id: str | None,
    body: str,
) -> ChatMessage:
    message = ChatMessage(
        id=str(uuid.uuid4()),
        meeting_id=meeting.id,
        sender_participant_id=sender.id if sender else None,
        sender_name=sender.display_name if sender else "Zoom",
        recipient_participant_id=recipient_id,
        body=body,
        created_at=datetime.now(timezone.utc),
    )
    db.add(message)
    db.commit()
    db.refresh(message)
    return message


def serialize_message(message: ChatMessage) -> dict:
    created_at = message.created_at
    if created_at.tzinfo is None:
        created_at = created_at.replace(tzinfo=timezone.utc)
    else:
        created_at = created_at.astimezone(timezone.utc)

    return {
        "id": message.id,
        "meeting_id": message.meeting_id,
        "sender_participant_id": message.sender_participant_id,
        "sender_name": message.sender_name,
        "recipient_participant_id": message.recipient_participant_id,
        "body": message.body,
        "created_at": created_at.isoformat(),
        "attachments": [
            {
                "id": attachment.id,
                "filename": attachment.filename,
                "content_type": attachment.content_type,
                "size_bytes": attachment.size_bytes,
            }
            for attachment in message.attachments
        ],
    }
