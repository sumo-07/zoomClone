from livekit import api

from app.core.config import settings


def create_livekit_token(
    meeting_code: str,
    participant_id: str,
    display_name: str,
    is_host: bool,
) -> str | None:
    """Generate a LiveKit JWT access token for a meeting participant, or None if unconfigured."""
    if not (
        settings.LIVEKIT_URL
        and settings.LIVEKIT_API_KEY
        and settings.LIVEKIT_API_SECRET
    ):
        return None

    grants = api.VideoGrants(
        room_join=True,
        room=meeting_code,
        room_admin=is_host,
    )
    token = (
        api.AccessToken(settings.LIVEKIT_API_KEY, settings.LIVEKIT_API_SECRET)
        .with_identity(participant_id)
        .with_name(display_name)
        .with_grants(grants)
    )
    return token.to_jwt()
