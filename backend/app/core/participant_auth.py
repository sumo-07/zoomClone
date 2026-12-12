"""Short-lived credentials binding a browser session to a meeting participant."""

import time

import jwt
from fastapi import HTTPException, status

from app.core.config import settings

PARTICIPANT_TOKEN_SECONDS = 7 * 24 * 60 * 60
PARTICIPANT_TOKEN_KIND = "meeting_participant"


def create_participant_token(participant_id: str, meeting_id: str) -> str:
    now = int(time.time())
    return jwt.encode(
        {
            "sub": participant_id,
            "meeting_id": meeting_id,
            "kind": PARTICIPANT_TOKEN_KIND,
            "iat": now,
            "exp": now + PARTICIPANT_TOKEN_SECONDS,
        },
        settings.AUTH_SECRET,
        algorithm="HS256",
    )


def verify_participant_token(
    token: str | None, participant_id: str, meeting_id: str
) -> bool:
    if not token:
        return False
    try:
        claims = jwt.decode(
            token,
            settings.AUTH_SECRET,
            algorithms=["HS256"],
            options={"require": ["exp", "sub", "meeting_id", "kind"]},
        )
    except jwt.InvalidTokenError:
        return False
    return (
        claims.get("kind") == PARTICIPANT_TOKEN_KIND
        and claims.get("sub") == participant_id
        and claims.get("meeting_id") == meeting_id
    )


def require_participant_token(token: str | None, participant_id: str, meeting_id: str) -> None:
    if not verify_participant_token(token, participant_id, meeting_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="A valid meeting participant session is required.",
        )
