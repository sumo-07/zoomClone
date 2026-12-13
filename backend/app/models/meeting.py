import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class Meeting(Base):
    """Meeting room with a unique 10-digit code and lifecycle status."""

    __tablename__ = "meetings"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    meeting_code: Mapped[str] = mapped_column(String(10), unique=True, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    host_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), nullable=False, index=True)
    host_secret: Mapped[str | None] = mapped_column(String(64), nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="scheduled")
    is_instant: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    scheduled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    duration_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    timezone_name: Mapped[str] = mapped_column(String(64), nullable=False, default="UTC")
    recurrence: Mapped[str] = mapped_column(String(16), nullable=False, default="never")
    recurrence_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    series_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    invitees: Mapped[str | None] = mapped_column(Text, nullable=True)
    passcode: Mapped[str | None] = mapped_column(String(32), nullable=True)
    waiting_room: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_locked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    participants_can_unmute: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    participants_can_start_video: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    participants_can_chat: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    participants_can_rename_self: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    host_video: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    participant_video: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    audio_type: Mapped[str] = mapped_column(String(24), nullable=False, default="computer")
    join_before_host_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    mute_on_entry: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    record_locally: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    chat_permission: Mapped[str] = mapped_column(
        String(40), nullable=False, default="everyone_publicly_and_privately"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    host = relationship("User", back_populates="hosted_meetings")
    participants = relationship("Participant", back_populates="meeting", cascade="all, delete-orphan")
    chat_messages = relationship("ChatMessage", back_populates="meeting", cascade="all, delete-orphan")

    @property
    def requires_passcode(self) -> bool:
        return bool(self.passcode)

    @property
    def host_name(self) -> str | None:
        return self.host.name if self.host else None

    @property
    def restart_expires_at(self) -> datetime | None:
        if self.is_instant:
            return None
        base = self.last_started_at or self.scheduled_at or self.created_at
        if base is None:
            return None
        if base.tzinfo is None:
            base = base.replace(tzinfo=timezone.utc)
        lifetime = 365 if self.recurrence != "never" else 30
        return base + timedelta(days=lifetime)

    @property
    def can_restart(self) -> bool:
        expiry = self.restart_expires_at
        return bool(
            self.status in {"scheduled", "ended"}
            and not self.is_instant
            and expiry is not None
            and datetime.now(timezone.utc) <= expiry
        )
