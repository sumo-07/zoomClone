import asyncio
import calendar
import secrets
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core import database
from app.core.config import settings
from app.models.meeting import Meeting
from app.models.participant import Participant
from app.models.user import User
from app.services.ws_manager import ws_manager

_auto_end_timers: dict[str, asyncio.Task[None]] = {}


def get_meeting_occurrences(meeting: Meeting) -> list[datetime]:
    """Expand a recurring meeting into occurrence times while keeping one meeting ID."""
    start = meeting.scheduled_at
    if start is None:
        return []
    if start.tzinfo is None:
        start = start.replace(tzinfo=timezone.utc)
    count = meeting.recurrence_count if meeting.recurrence != "never" else 1
    try:
        local_zone = ZoneInfo(meeting.timezone_name or "UTC")
    except ZoneInfoNotFoundError:
        local_zone = timezone.utc
    first_local = start.astimezone(local_zone)
    occurrences: list[datetime] = []
    for index in range(count):
        local_start = first_local
        if index:
            if meeting.recurrence == "daily":
                local_start += timedelta(days=index)
            elif meeting.recurrence == "weekly":
                local_start += timedelta(weeks=index)
            elif meeting.recurrence == "monthly":
                month_index = first_local.month - 1 + index
                year = first_local.year + month_index // 12
                month = month_index % 12 + 1
                day = min(first_local.day, calendar.monthrange(year, month)[1])
                local_start = first_local.replace(year=year, month=month, day=day)
        occurrences.append(local_start.astimezone(timezone.utc))
    return occurrences


def get_restart_expiration(meeting: Meeting) -> datetime | None:
    if meeting.is_instant:
        return None
    base = meeting.last_started_at or meeting.scheduled_at or meeting.created_at
    if base is None:
        return None
    if base.tzinfo is None:
        base = base.replace(tzinfo=timezone.utc)
    days = 365 if meeting.recurrence != "never" else 30
    return base + timedelta(days=days)


def can_restart_meeting(meeting: Meeting, now: datetime | None = None) -> bool:
    expiration = get_restart_expiration(meeting)
    current = now or datetime.now(timezone.utc)
    if current.tzinfo is None:
        current = current.replace(tzinfo=timezone.utc)
    return bool(
        meeting.status in {"scheduled", "ended"}
        and not meeting.is_instant
        and expiration is not None
        and current <= expiration
    )


def has_future_occurrences(meeting: Meeting, now: datetime | None = None) -> bool:
    if meeting.recurrence == "never":
        return False
    current = now or datetime.now(timezone.utc)
    if current.tzinfo is None:
        current = current.replace(tzinfo=timezone.utc)
    return any(occurrence > current for occurrence in get_meeting_occurrences(meeting))


def close_waiting_participants(db: Session, meeting: Meeting, ended_at: datetime) -> None:
    waiting = db.query(Participant).filter(
        Participant.meeting_id == meeting.id,
        Participant.is_waiting.is_(True),
        Participant.left_at.is_(None),
        Participant.is_removed.is_(False),
    ).all()
    for participant in waiting:
        participant.is_waiting = False
        participant.is_removed = True
        participant.left_at = ended_at


def generate_meeting_code(db: Session) -> str:
    """Generate a unique 10-digit numeric meeting code."""
    while True:
        code = str(secrets.randbelow(9_000_000_000) + 1_000_000_000)
        exists = db.query(Meeting.id).filter(Meeting.meeting_code == code).first()
        if not exists:
            return code


def get_or_create_default_host(db: Session) -> User:
    """Return the primary default host user, creating it if it does not exist."""
    host = db.query(User).filter(func.lower(User.email) == "alex.morgan@zoom.local").first()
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
            ended_at = datetime.now(timezone.utc)
            meeting.status = "scheduled" if has_future_occurrences(meeting, ended_at) else "ended"
            meeting.ended_at = ended_at
            close_waiting_participants(db, meeting, ended_at)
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
    if participant.is_waiting and not participant.is_removed:
        ws_manager.disconnect(meeting.meeting_code, participant.id)
        await ws_manager.broadcast(
            meeting.meeting_code,
            {
                "type": "peer-left",
                "participant_id": participant.id,
                "display_name": participant.display_name,
            },
            exclude_id=participant.id,
        )
        return
    if participant.left_at is None:
        participant.left_at = datetime.now(timezone.utc)
        db.commit()

    ws_manager.disconnect(meeting.meeting_code, participant.id)
    await ws_manager.broadcast(
        meeting.meeting_code,
        {
            "type": "peer-left",
            "participant_id": participant.id,
            "display_name": participant.display_name,
        },
        exclude_id=participant.id,
    )
    schedule_auto_end_if_empty(db, meeting)
