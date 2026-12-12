from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.participant import ParticipantOut

ControlAction = Literal[
    "toggle_mute",
    "toggle_video",
    "mute_all",
    "remove",
    "end",
    "ask_unmute",
]


class MeetingCreate(BaseModel):
    """Payload to schedule or start an instant meeting."""

    title: str = Field(..., min_length=1, max_length=200)
    description: str | None = None
    is_instant: bool = False
    scheduled_at: datetime | None = None
    duration_minutes: int | None = Field(default=30, ge=5, le=1440)


class MeetingOut(BaseModel):
    """Serialized meeting metadata."""

    id: str
    meeting_code: str
    title: str
    description: str | None = None
    host_id: str
    status: str
    is_instant: bool
    scheduled_at: datetime | None = None
    duration_minutes: int | None = None
    created_at: datetime
    ended_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)


class MeetingCreateOut(MeetingOut):
    """Serialized meeting metadata including the one-time host token on creation."""

    host_token: str | None = None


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
    is_muted: bool = False
    is_video_on: bool = True


class JoinMeetingResponse(BaseModel):
    """Response after joining a meeting room."""

    participant_id: str
    role: str
    meeting: MeetingOut
    participants: list[ParticipantOut]
    livekit_url: str | None = None
    livekit_token: str | None = None


class ControlRequest(BaseModel):
    """In-meeting control action payload."""

    action: ControlAction
    target_participant_id: str | None = None


class LeaveMeetingRequest(BaseModel):
    """Optional body when leaving a meeting."""

    participant_id: str | None = None
