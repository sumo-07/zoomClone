import argparse
import json
import secrets
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from sqlalchemy import func
from sqlalchemy.orm import Session

import app.models  # noqa: F401 - register all SQLAlchemy models
from app.core import database
from app.models import (
    ChatAttachment,
    ChatMessage,
    Meeting,
    Participant,
    ParticipantReport,
    User,
)
from app.services import meeting_service
from app.services.seed_service import seed_database

DEFAULT_USER_EMAIL = "alex.morgan@zoom.local"
DEFAULT_SEED_PATH = Path(__file__).resolve().parent / "default_seed.json"

MEETING_SCALAR_FIELDS = (
    "meeting_code",
    "title",
    "description",
    "status",
    "is_instant",
    "duration_minutes",
    "timezone_name",
    "recurrence",
    "recurrence_count",
    "series_id",
    "invitees",
    "passcode",
    "waiting_room",
    "is_locked",
    "participants_can_unmute",
    "participants_can_start_video",
    "participants_can_chat",
    "participants_can_rename_self",
    "host_video",
    "participant_video",
    "audio_type",
    "join_before_host_minutes",
    "mute_on_entry",
    "record_locally",
    "chat_permission",
)

MEETING_DATETIME_FIELDS = (
    "scheduled_at",
    "created_at",
    "ended_at",
    "last_started_at",
)


def _to_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _serialize_meeting(meeting: Meeting, now: datetime) -> dict[str, Any]:
    data: dict[str, Any] = {field: getattr(meeting, field) for field in MEETING_SCALAR_FIELDS}
    for dt_field in MEETING_DATETIME_FIELDS:
        dt_val = _to_utc(getattr(meeting, dt_field))
        offset_key = f"{dt_field}_offset_seconds"
        data[offset_key] = round((dt_val - now).total_seconds()) if dt_val is not None else None
    return data


def _resolve_datetime(entry: dict[str, Any], field: str, now: datetime) -> datetime | None:
    offset_key = f"{field}_offset_seconds"
    offset = entry.get(offset_key)
    if offset is not None:
        return now + timedelta(seconds=float(offset))
    iso_val = entry.get(field)
    if isinstance(iso_val, str) and iso_val:
        return _to_utc(datetime.fromisoformat(iso_val))
    return None


def save_default_seed(db: Session, seed_path: Path = DEFAULT_SEED_PATH) -> int:
    """Export the default user and all their meetings to a JSON snapshot."""
    user = db.query(User).filter(func.lower(User.email) == DEFAULT_USER_EMAIL).first()
    if user is None:
        raise RuntimeError(f"Default user '{DEFAULT_USER_EMAIL}' not found in database.")

    meetings = (
        db.query(Meeting)
        .filter(Meeting.host_id == user.id)
        .order_by(Meeting.created_at.asc(), Meeting.meeting_code.asc())
        .all()
    )

    now = datetime.now(timezone.utc)
    payload = {
        "user": {
            "name": user.name,
            "email": user.email,
            "avatar_color": user.avatar_color,
        },
        "meetings": [_serialize_meeting(m, now) for m in meetings],
    }

    seed_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    return len(meetings)


def reset_and_seed(db: Session, seed_path: Path = DEFAULT_SEED_PATH) -> tuple[int, str]:
    """Wipe all tables and re-seed from default_seed.json (or seed_database fallback)."""
    for code in list(meeting_service._auto_end_timers):
        meeting_service.cancel_auto_end_timer(code)

    for model in (ChatAttachment, ChatMessage, ParticipantReport, Participant, Meeting, User):
        db.query(model).delete()
    db.commit()

    if not seed_path.exists():
        seed_database(db)
        count = db.query(Meeting).count()
        return count, "seed_database"

    payload = json.loads(seed_path.read_text(encoding="utf-8"))
    user_data = payload["user"]
    now = datetime.now(timezone.utc)

    host = User(
        name=user_data["name"],
        email=user_data["email"],
        avatar_color=user_data.get("avatar_color", "#2D8CFF"),
    )
    db.add(host)
    db.flush()

    meetings: list[Meeting] = []
    for entry in payload.get("meetings", []):
        kwargs: dict[str, Any] = {
            field: entry[field] for field in MEETING_SCALAR_FIELDS if field in entry
        }
        for dt_field in MEETING_DATETIME_FIELDS:
            resolved = _resolve_datetime(entry, dt_field, now)
            if resolved is not None or dt_field != "created_at":
                kwargs[dt_field] = resolved

        meetings.append(
            Meeting(
                host_id=host.id,
                host_secret=secrets.token_urlsafe(24),
                **kwargs,
            )
        )

    db.add_all(meetings)
    db.commit()
    return len(meetings), seed_path.name


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Snapshot or reset & re-seed zoom.db.")
    parser.add_argument(
        "--save",
        action="store_true",
        help="Save current default user and their meetings to default_seed.json.",
    )
    args = parser.parse_args(argv)

    database.Base.metadata.create_all(bind=database.engine)
    database.ensure_schema_migrations(database.engine)

    db = database.SessionLocal()
    try:
        if args.save:
            count = save_default_seed(db)
            print(f"Saved default user and {count} meetings to {DEFAULT_SEED_PATH}")
        else:
            count, source = reset_and_seed(db)
            print(f"Database reset and seeded {count} meetings from {source}")
    except RuntimeError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    finally:
        db.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
