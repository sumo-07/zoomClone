import asyncio
import secrets
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.core import database
from app.core.config import settings
from app.models.meeting import Meeting
from app.models.participant import Participant
from app.models.user import User
from app.services.ws_manager import ws_manager

_auto_end_timers: dict[str, asyncio.Task[None]] = {}


def generate_meeting_code(db: Session) -> str:
    """Generate a unique 10-digit numeric meeting code."""
    while True:
        code = str(secrets.randbelow(9_000_000_000) + 1_000_000_000)
        exists = db.query(Meeting.id).filter(Meeting.meeting_code == code).first()
        if not exists:
            return code


def get_or_create_default_host(db: Session) -> User:
    """Return the primary host user, creating a default one if none exists."""
    host = db.query(User).first()
    if host is not None:
        return host
    host = User(name="Alex Morgan", email="alex.morgan@zoom.local", avatar_color="#2D8CFF")
    db.add(host)
    db.commit()
    db.refresh(host)
    return host


def get_active_participants(db: Session, meeting_id: str) -> list[Participant]:
    """Return participants currently in the meeting (not left or removed)."""
    return (
        db.query(Participant)
        .filter(
            Participant.meeting_id == meeting_id,
            Participant.left_at.is_(None),
            Participant.is_removed.is_(False),
            Participant.is_waiting.is_(False),
        )
        .order_by(Participant.joined_at.asc())
        .all()
    )


def cancel_auto_end_timer(meeting_code: str) -> None:
    """Cancel any pending empty-room auto-end grace timer for a meeting."""
    task = _auto_end_timers.pop(meeting_code, None)
    if task is not None and not task.done():
        task.cancel()


async def _auto_end_after_grace(meeting_code: str, delay_seconds: int) -> None:
    try:
        await asyncio.sleep(delay_seconds)
        db = database.SessionLocal()
        try:
            meeting = db.query(Meeting).filter(Meeting.meeting_code == meeting_code).first()
            if not meeting or meeting.status != "live":
                return
            if get_active_participants(db, meeting.id):
                return
            meeting.status = "ended"
            meeting.ended_at = datetime.now(timezone.utc)
            db.commit()
        finally:
            db.close()

        await ws_manager.broadcast(
            meeting_code,
            {"type": "meeting-ended", "meeting_code": meeting_code},
        )
    except asyncio.CancelledError:
        return
    finally:
        current = asyncio.current_task()
        if _auto_end_timers.get(meeting_code) is current:
            _auto_end_timers.pop(meeting_code, None)


def schedule_auto_end_if_empty(
    db: Session, meeting: Meeting, delay_seconds: int | None = None
) -> None:
    """Start the 45s grace timer to end a live meeting when no active participants remain."""
    if meeting.status != "live":
        return
    if get_active_participants(db, meeting.id):
        return
    cancel_auto_end_timer(meeting.meeting_code)
    delay = settings.AUTO_END_GRACE_SECONDS if delay_seconds is None else delay_seconds
    _auto_end_timers[meeting.meeting_code] = asyncio.create_task(
        _auto_end_after_grace(meeting.meeting_code, delay)
    )


async def mark_participant_left(
    db: Session, meeting: Meeting, participant: Participant
) -> None:
    """Mark a participant as having left, notify peers, and arm auto-end if room is empty."""
    if participant.left_at is None:
        participant.left_at = datetime.now(timezone.utc)
        db.commit()

    ws_manager.disconnect(meeting.meeting_code, participant.id)
    await ws_manager.broadcast(
        meeting.meeting_code,
        {"type": "peer-left", "participant_id": participant.id},
        exclude_id=participant.id,
    )
    schedule_auto_end_if_empty(db, meeting)
