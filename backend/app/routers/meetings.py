import secrets
from datetime import datetime, timezone

from fastapi import APIRouter, Body, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.models.meeting import Meeting
from app.models.participant import Participant
from app.schemas.meeting import (
    ControlRequest,
    JoinMeetingRequest,
    JoinMeetingResponse,
    LeaveMeetingRequest,
    MeetingCreate,
    MeetingCreateOut,
    MeetingDetailResponse,
    MeetingListResponse,
    MeetingOut,
)
from app.schemas.participant import ParticipantOut
from app.services import meeting_service
from app.services.livekit_service import create_livekit_token
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api/meetings", tags=["meetings"])


def _get_meeting_or_404(db: Session, code: str) -> Meeting:
    meeting = db.query(Meeting).filter(Meeting.meeting_code == code).first()
    if meeting is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found")
    return meeting


def _participant_payload(participant: Participant) -> dict:
    return ParticipantOut.model_validate(participant).model_dump(mode="json")


@router.get("", response_model=MeetingListResponse)
def list_meetings(db: Session = Depends(get_db)) -> MeetingListResponse:
    """List upcoming/live meetings and recent ended meetings."""
    upcoming = (
        db.query(Meeting)
        .filter(Meeting.status.in_(["scheduled", "live"]))
        .order_by(Meeting.scheduled_at.asc().nulls_last(), Meeting.created_at.desc())
        .all()
    )
    recent = (
        db.query(Meeting)
        .filter(Meeting.status == "ended")
        .order_by(Meeting.ended_at.desc().nulls_last(), Meeting.created_at.desc())
        .all()
    )
    return MeetingListResponse(upcoming=upcoming, recent=recent)


@router.post("", response_model=MeetingCreateOut, status_code=status.HTTP_201_CREATED)
def create_meeting(payload: MeetingCreate, db: Session = Depends(get_db)) -> MeetingCreateOut:
    """Create a scheduled or instant meeting with a unique 10-digit code."""
    host = meeting_service.get_or_create_default_host(db)
    host_secret = secrets.token_urlsafe(24)
    meeting = Meeting(
        meeting_code=meeting_service.generate_meeting_code(db),
        title=payload.title.strip(),
        description=payload.description,
        host_id=host.id,
        host_secret=host_secret,
        status="live" if payload.is_instant else "scheduled",
        is_instant=payload.is_instant,
        scheduled_at=payload.scheduled_at,
        duration_minutes=payload.duration_minutes,
    )
    db.add(meeting)
    db.commit()
    db.refresh(meeting)
    return MeetingCreateOut.model_validate(meeting).model_copy(update={"host_token": host_secret})


@router.get("/{code}", response_model=MeetingDetailResponse)
def get_meeting(code: str, db: Session = Depends(get_db)) -> MeetingDetailResponse:
    """Return meeting metadata and currently active participants."""
    meeting = _get_meeting_or_404(db, code)
    participants = meeting_service.get_active_participants(db, meeting.id)
    return MeetingDetailResponse(meeting=meeting, participants=participants)


@router.post("/{code}/join", response_model=JoinMeetingResponse)
def join_meeting(
    code: str, payload: JoinMeetingRequest, db: Session = Depends(get_db)
) -> JoinMeetingResponse:
    """Join an active or scheduled meeting as host or participant."""
    meeting = db.query(Meeting).filter(Meeting.meeting_code == code).first()
    if meeting is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found or ended"
        )
    if meeting.status == "ended":
        raise HTTPException(
            status_code=status.HTTP_410_GONE, detail="Meeting not found or ended"
        )

    has_valid_host_token = bool(
        payload.host_token
        and meeting.host_secret
        and secrets.compare_digest(payload.host_token, meeting.host_secret)
    )
    existing_host = (
        db.query(Participant)
        .filter(Participant.meeting_id == meeting.id, Participant.role == "host")
        .first()
    )
    is_host = has_valid_host_token or (payload.is_host and existing_host is None)
    role = "host" if is_host else "participant"

    if meeting.status == "scheduled" and is_host:
        meeting.status = "live"

    meeting_service.cancel_auto_end_timer(code)

    participant = Participant(
        meeting_id=meeting.id,
        display_name=payload.display_name.strip(),
        role=role,
        is_muted=payload.is_muted,
        is_video_on=payload.is_video_on,
    )
    db.add(participant)
    db.commit()
    db.refresh(meeting)
    db.refresh(participant)

    participants = meeting_service.get_active_participants(db, meeting.id)
    livekit_token = create_livekit_token(
        meeting_code=code,
        participant_id=participant.id,
        display_name=participant.display_name,
        is_host=is_host,
    )
    livekit_url = settings.LIVEKIT_URL if livekit_token else None
    return JoinMeetingResponse(
        participant_id=participant.id,
        role=role,
        meeting=meeting,
        participants=participants,
        livekit_url=livekit_url,
        livekit_token=livekit_token,
    )


@router.patch("/{code}/controls")
async def update_controls(
    code: str,
    payload: ControlRequest,
    x_participant_id: str | None = Header(default=None, alias="X-Participant-Id"),
    db: Session = Depends(get_db),
) -> dict:
    """Handle self media toggles and host-only moderation controls."""
    meeting = _get_meeting_or_404(db, code)
    if not x_participant_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Participant not found")

    caller = (
        db.query(Participant)
        .filter(
            Participant.id == x_participant_id,
            Participant.meeting_id == meeting.id,
        )
        .first()
    )
    if caller is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Participant not found")

    action = payload.action
    target_id = payload.target_participant_id
    is_other_target = target_id is not None and target_id != caller.id
    requires_host = action in {"mute_all", "remove", "end", "ask_unmute"} or (
        action == "toggle_mute" and is_other_target
    )
    if requires_host and caller.role != "host":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Host privileges required"
        )

    if action == "toggle_mute" and not is_other_target:
        caller.is_muted = not caller.is_muted
        db.commit()
        db.refresh(caller)
        await ws_manager.broadcast(
            code, {"type": "participant-updated", "participant": _participant_payload(caller)}
        )
        return {"status": "ok", "participant": _participant_payload(caller)}

    if action == "toggle_video":
        caller.is_video_on = not caller.is_video_on
        db.commit()
        db.refresh(caller)
        await ws_manager.broadcast(
            code, {"type": "participant-updated", "participant": _participant_payload(caller)}
        )
        return {"status": "ok", "participant": _participant_payload(caller)}

    if action == "toggle_mute" and is_other_target:
        target = (
            db.query(Participant)
            .filter(
                Participant.id == target_id,
                Participant.meeting_id == meeting.id,
                Participant.left_at.is_(None),
                Participant.is_removed.is_(False),
            )
            .first()
        )
        if target is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target not found")
        target.is_muted = True
        db.commit()
        db.refresh(target)
        await ws_manager.send_to_peer(
            code, target.id, {"type": "force-mute", "participant_id": target.id}
        )
        await ws_manager.broadcast(
            code, {"type": "participant-updated", "participant": _participant_payload(target)}
        )
        return {"status": "ok", "participant": _participant_payload(target)}

    if action == "ask_unmute":
        if not target_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Target required")
        target = (
            db.query(Participant)
            .filter(Participant.id == target_id, Participant.meeting_id == meeting.id)
            .first()
        )
        if target is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target not found")
        await ws_manager.send_to_peer(
            code,
            target.id,
            {"type": "ask-unmute", "participant_id": target.id, "from_id": caller.id},
        )
        return {"status": "ok"}

    if action == "mute_all":
        active_others = (
            db.query(Participant)
            .filter(
                Participant.meeting_id == meeting.id,
                Participant.role != "host",
                Participant.left_at.is_(None),
                Participant.is_removed.is_(False),
            )
            .all()
        )
        for p in active_others:
            p.is_muted = True
        db.commit()
        for p in active_others:
            db.refresh(p)
            await ws_manager.send_to_peer(
                code, p.id, {"type": "force-mute", "participant_id": p.id}
            )
            await ws_manager.broadcast(
                code, {"type": "participant-updated", "participant": _participant_payload(p)}
            )
        return {"status": "ok", "muted_count": len(active_others)}

    if action == "remove":
        if not target_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Target required")
        target = (
            db.query(Participant)
            .filter(Participant.id == target_id, Participant.meeting_id == meeting.id)
            .first()
        )
        if target is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target not found")
        target.is_removed = True
        target.left_at = datetime.now(timezone.utc)
        db.commit()
        await ws_manager.send_to_peer(
            code, target.id, {"type": "removed", "participant_id": target.id}
        )
        ws_manager.disconnect(code, target.id)
        await ws_manager.broadcast(
            code, {"type": "peer-left", "participant_id": target.id}
        )
        return {"status": "ok", "removed_id": target.id}

    # action == "end"
    now = datetime.now(timezone.utc)
    meeting_service.cancel_auto_end_timer(code)
    meeting.status = "ended"
    meeting.ended_at = now
    for p in meeting_service.get_active_participants(db, meeting.id):
        p.left_at = now
    db.commit()
    await ws_manager.broadcast(code, {"type": "meeting-ended", "meeting_code": code})
    return {"status": "ended", "meeting_code": code}


@router.post("/{code}/leave")
async def leave_meeting(
    code: str,
    payload: LeaveMeetingRequest | None = Body(default=None),
    x_participant_id: str | None = Header(default=None, alias="X-Participant-Id"),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """Leave a meeting, notify peers, and start auto-end grace timer if empty."""
    meeting = _get_meeting_or_404(db, code)
    participant_id = x_participant_id or (payload.participant_id if payload else None)
    if not participant_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Participant not found")

    participant = (
        db.query(Participant)
        .filter(Participant.id == participant_id, Participant.meeting_id == meeting.id)
        .first()
    )
    if participant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Participant not found")

    await meeting_service.mark_participant_left(db, meeting, participant)
    return {"status": "left", "participant_id": participant.id}
