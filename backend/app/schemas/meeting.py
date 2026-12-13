from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_serializer

from app.schemas.participant import ParticipantOut

ControlAction = Literal[
    "toggle_mute",
    "toggle_video",
    "mute_all",
    "remove",
    "end",
    "ask_start_video",
    "admit",
    "deny",
    "rename",
    "make_host",
    "put_in_waiting_room",
    "allow_multi_pin",
    "set_chat_permission",
    "set_waiting_room",
    "set_meeting_lock",
    "set_participant_permission",
]

ParticipantPermission = Literal["unmute_self", "start_video", "chat", "rename_self"]

ChatPermission = Literal[
    "no_one",
    "host_only",
    "everyone_publicly",
    "everyone_publicly_and_privately",
]


class MeetingCreate(BaseModel):
    """Payload to schedule or start an instant meeting."""

    title: str = Field(..., min_length=1, max_length=200)
    description: str | None = None
    is_instant: bool = False
    scheduled_at: datetime | None = None
    duration_minutes: int | None = Field(default=30, ge=5, le=1440)
    timezone_name: str = Field(default="UTC", max_length=64)
    recurrence: Literal["never", "daily", "weekly", "monthly"] = "never"
    recurrence_count: int = Field(default=1, ge=1, le=52)
    invitees: str | None = Field(default=None, max_length=4000)
    passcode: str | None = Field(default=None, min_length=6, max_length=6, pattern=r"^\d{6}$")
    waiting_room: bool = False
    is_locked: bool = False
    participants_can_unmute: bool = True
    participants_can_start_video: bool = True
    participants_can_chat: bool = True
    participants_can_rename_self: bool = True
    host_video: bool = True
    participant_video: bool = True
    audio_type: Literal["computer", "telephone", "both"] = "computer"
    join_before_host_minutes: int = Field(default=5, ge=0, le=15)
    mute_on_entry: bool = False
    record_locally: bool = False


class MeetingOut(BaseModel):
    """Serialized meeting metadata."""

    id: str
    meeting_code: str
    title: str
    description: str | None = None
    host_id: str
    host_name: str | None = None
    status: str
    is_instant: bool
    scheduled_at: datetime | None = None
    duration_minutes: int | None = None
    timezone_name: str = "UTC"
    recurrence: str = "never"
    recurrence_count: int = 1
    series_id: str | None = None
    invitees: str | None = None
    waiting_room: bool = False
    is_locked: bool = False
    participants_can_unmute: bool = True
    participants_can_start_video: bool = True
    participants_can_chat: bool = True
    participants_can_rename_self: bool = True
    host_video: bool = True
    participant_video: bool = True
    audio_type: str = "computer"
    join_before_host_minutes: int = 5
    mute_on_entry: bool = False
    record_locally: bool = False
    chat_permission: ChatPermission = "everyone_publicly_and_privately"
    requires_passcode: bool = False
    last_started_at: datetime | None = None
    restart_expires_at: datetime | None = None
    can_restart: bool = False
    created_at: datetime
    ended_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)

    @field_serializer("scheduled_at", "created_at", "ended_at", "last_started_at", "restart_expires_at", when_used="json")
    def serialize_utc_datetime(self, value: datetime | None) -> datetime | None:
        if value is not None and value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value


class MeetingCreateOut(MeetingOut):
    """Serialized meeting metadata including the one-time host token on creation."""

    host_token: str | None = None
    invitees: str | None = None
    passcode: str | None = None


class MeetingListResponse(BaseModel):
    """Dashboard listing split into upcoming/live and recent ended meetings."""

    upcoming: list[MeetingOut]
    recent: list[MeetingOut]


class MeetingDetailResponse(BaseModel):
    """Meeting details along with active participants."""

    meeting: MeetingOut
    participants: list[ParticipantOut]


class JoinMeetingRequest(BaseModel):
    """Payload to join a meeting room."""

    display_name: str = Field(..., min_length=1, max_length=120)
    is_host: bool = False
    host_token: str | None = None
    participant_id: str | None = None
    participant_token: str | None = None
    occurrence_at: datetime | None = None
    passcode: str | None = None
    is_muted: bool = False
    is_video_on: bool = True


class JoinMeetingResponse(BaseModel):
    """Response after joining a meeting room."""

    participant_id: str
    participant_token: str
    role: str
    host_token: str | None = None
    participant: ParticipantOut
    meeting: MeetingOut
    participants: list[ParticipantOut]
    livekit_url: str | None = None
    livekit_token: str | None = None


class ControlRequest(BaseModel):
    """In-meeting control action payload."""

    action: ControlAction
    target_participant_id: str | None = None
    display_name: str | None = Field(default=None, min_length=1, max_length=120)
    chat_permission: ChatPermission | None = None
    enabled: bool | None = None
    permission_key: ParticipantPermission | None = None


class ParticipantReportRequest(BaseModel):
    target_participant_id: str = Field(..., min_length=1, max_length=36)
    reason: Literal["disruptive", "inappropriate", "spam", "other"]
    details: str | None = Field(default=None, max_length=1000)


class LeaveMeetingRequest(BaseModel):
    """Optional body when leaving a meeting."""

    participant_id: str | None = None
