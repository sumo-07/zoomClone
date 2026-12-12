import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.models.meeting import Meeting
from app.models.user import User


def seed_database(db: Session) -> None:
    """Populate initial host user and sample meetings when the database is empty."""
    if db.query(User).first() is not None:
        return

    now = datetime.now(timezone.utc)
    host = User(
        name="Alex Morgan",
        email="alex.morgan@zoom.local",
        avatar_color="#2D8CFF",
    )
    db.add(host)
    db.flush()

    upcoming_meetings = [
        Meeting(
            meeting_code="8142930411",
            title="Product Design Sync",
            description="Weekly review of Q3 roadmap and interactive prototypes.",
            host_id=host.id,
            host_secret=secrets.token_urlsafe(24),
            status="scheduled",
            is_instant=False,
            scheduled_at=now + timedelta(hours=2),
            duration_minutes=45,
        ),
        Meeting(
            meeting_code="7391048256",
            title="Frontend Architecture Standup",
            description="WebRTC mesh signaling check-in and state updates.",
            host_id=host.id,
            host_secret=secrets.token_urlsafe(24),
            status="scheduled",
            is_instant=False,
            scheduled_at=now + timedelta(days=1),
            duration_minutes=30,
        ),
        Meeting(
            meeting_code="9520184732",
            title="Customer Onboarding Walkthrough",
            description="Live demo and Q&A with enterprise pilot team.",
            host_id=host.id,
            host_secret=secrets.token_urlsafe(24),
            status="scheduled",
            is_instant=False,
            scheduled_at=now + timedelta(days=2, hours=3),
            duration_minutes=60,
        ),
    ]

    recent_meetings = [
        Meeting(
            meeting_code="4829103847",
            title="Sprint Retrospective",
            description="Velocity review and action items from Sprint 14.",
            host_id=host.id,
            host_secret=secrets.token_urlsafe(24),
            status="ended",
            is_instant=False,
            scheduled_at=now - timedelta(days=1, hours=2),
            duration_minutes=45,
            ended_at=now - timedelta(days=1, hours=1, minutes=15),
        ),
        Meeting(
            meeting_code="6039481725",
            title="Incident Postmortem",
            description="Latency spike root cause and mitigation follow-ups.",
            host_id=host.id,
            host_secret=secrets.token_urlsafe(24),
            status="ended",
            is_instant=False,
            scheduled_at=now - timedelta(days=3),
            duration_minutes=30,
            ended_at=now - timedelta(days=3) + timedelta(minutes=30),
        ),
    ]

    db.add_all(upcoming_meetings + recent_meetings)
    db.commit()
