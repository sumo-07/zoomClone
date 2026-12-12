from datetime import datetime

from pydantic import BaseModel, ConfigDict


class ParticipantOut(BaseModel):
    """Serialized participant state returned by API and WebSocket events."""

    id: str
    meeting_id: str
    user_id: str | None = None
    display_name: str
    role: str
    is_muted: bool
    is_video_on: bool
    is_waiting: bool = False
    allow_multi_pin: bool = False
    is_removed: bool
    joined_at: datetime
    left_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)
