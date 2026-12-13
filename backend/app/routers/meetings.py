import secrets
import uuid
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Body, Cookie, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.auth import COOKIE_NAME, get_current_identity, require_current_identity, require_current_user
from app.core.participant_auth import (
    create_participant_token,
    require_participant_token,
    verify_participant_token,
)
from app.models.chat_message import ChatMessage
from app.models.meeting import Meeting
from app.models.participant import Participant
from app.models.participant_report import ParticipantReport
from app.models.user import User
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
    ParticipantReportRequest,
)
from app.schemas.participant import ParticipantOut
from app.services import meeting_service
from app.services.chat_service import active_participant, serialize_message
from app.services.livekit_service import create_livekit_token
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api/meetings", tags=["meetings"])


def _sort_datetime(value: datetime | None) -> float:
    if value is None:
        return 0.0
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.timestamp()


def _get_meeting_or_404(db: Session, code: str) -> Meeting:
    meeting = db.query(Meeting).filter(Meeting.meeting_code == code).first()
    if meeting is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found")
    return meeting


def _require_meeting_owner_access(
    meeting: Meeting,
    db: Session,
    zoom_session: str | None,
    x_host_token: str | None,
) -> None:
    """Allow an authenticated session owner or a caller with a valid host token."""
    if zoom_session:
        identity = require_current_identity(zoom_session=zoom_session, db=db)
        if meeting.host_id != identity[0].id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Meeting owner required")
        return
    if x_host_token:
        if meeting.host_secret and secrets.compare_digest(x_host_token, meeting.host_secret):
            return
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Host access required")
    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")


def _participant_payload(participant: Participant) -> dict:
    return ParticipantOut.model_validate(participant).model_dump(mode="json")


def _meeting_settings_payload(meeting: Meeting) -> dict[str, bool]:
    return {
        "waiting_room": meeting.waiting_room,
        "is_locked": meeting.is_locked,
        "participants_can_unmute": meeting.participants_can_unmute,
        "participants_can_start_video": meeting.participants_can_start_video,
        "participants_can_chat": meeting.participants_can_chat,
        "participants_can_rename_self": meeting.participants_can_rename_self,
    }


def _meeting_id_is_expired(db: Session, meeting: Meeting, now: datetime) -> bool:
    if meeting.is_instant and meeting.status == "ended":
        return True
    expiry = meeting_service.get_restart_expiration(meeting)
    if expiry is None or now <= expiry:
        return False
    if meeting.status == "live":
        return not meeting_service.get_active_participants(db, meeting.id)
    return True


@router.get("", response_model=MeetingListResponse)
def list_meetings(db: Session = Depends(get_db), host: User = Depends(require_current_user)) -> MeetingListResponse:
    """Expand recurring series into calendar events that share one meeting ID."""
    now = datetime.now(timezone.utc)
    source_meetings = db.query(Meeting).filter(Meeting.host_id == host.id).all()
    upcoming: list[MeetingOut] = []
    recent: list[MeetingOut] = []

    for meeting in source_meetings:
        expiry = meeting_service.get_restart_expiration(meeting)
        expired = bool(expiry and now > expiry and meeting.status != "live")
        if meeting.status == "ended" or expired:
            recent.append(
                MeetingOut.model_validate(meeting).model_copy(
                    update={"status": "ended", "can_restart": meeting.can_restart}
                )
            )
            continue

        if meeting.recurrence != "never" and meeting.scheduled_at:
            occurrences = meeting_service.get_meeting_occurrences(meeting)
            future_occurrences = [occurrence for occurrence in occurrences if occurrence >= now]
            if not future_occurrences and meeting.status != "live":
                recent.append(
                    MeetingOut.model_validate(meeting).model_copy(
                        update={"status": "ended", "can_restart": meeting_service.can_restart_meeting(meeting, now)}
                    )
                )
                continue
            if meeting.status == "scheduled" and meeting.ended_at is not None:
                recent.append(
                    MeetingOut.model_validate(meeting).model_copy(
                        update={"status": "ended", "can_restart": meeting_service.can_restart_meeting(meeting, now)}
                    )
                )
            if meeting.status == "live":
                active_start = meeting.last_started_at or meeting.scheduled_at
                upcoming.append(
                    MeetingOut.model_validate(meeting).model_copy(
                        update={
                            "id": f"{meeting.id}:active",
                            "scheduled_at": active_start,
                            "status": "live",
                        }
                    )
                )
            for index, occurrence in enumerate(occurrences):
                if occurrence not in future_occurrences:
                    continue
                upcoming.append(
                    MeetingOut.model_validate(meeting).model_copy(
                        update={
                            "id": f"{meeting.id}:occurrence:{index}",
                            "scheduled_at": occurrence,
                            "status": "scheduled",
                        }
                    )
                )
        else:
            upcoming.append(MeetingOut.model_validate(meeting))

    upcoming.sort(key=lambda meeting: _sort_datetime(meeting.scheduled_at or meeting.created_at))
    recent.sort(key=lambda meeting: _sort_datetime(meeting.ended_at or meeting.created_at), reverse=True)
    return MeetingListResponse(upcoming=upcoming, recent=recent)


@router.post("", response_model=MeetingCreateOut, status_code=status.HTTP_201_CREATED)
def create_meeting(payload: MeetingCreate, db: Session = Depends(get_db), host: User = Depends(require_current_user)) -> MeetingCreateOut:
    """Create a scheduled or instant meeting with a unique 10-digit code."""
    host_secret = secrets.token_urlsafe(24)
    try:
        meeting_timezone = ZoneInfo(payload.timezone_name)
    except ZoneInfoNotFoundError as exc:
        raise HTTPException(status_code=400, detail="Unknown meeting time zone") from exc

    series_id = str(uuid.uuid4()) if payload.recurrence != "never" else None
    count = payload.recurrence_count if series_id else 1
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
        timezone_name=payload.timezone_name,
        recurrence=payload.recurrence,
        recurrence_count=count,
        series_id=series_id,
        invitees=payload.invitees,
        passcode=payload.passcode or (
            str(secrets.randbelow(900000) + 100000) if not payload.is_instant else None
        ),
        waiting_room=payload.waiting_room,
        host_video=payload.host_video,
        participant_video=payload.participant_video,
        audio_type=payload.audio_type,
        join_before_host_minutes=payload.join_before_host_minutes,
        mute_on_entry=payload.mute_on_entry,
        record_locally=payload.record_locally,
        last_started_at=datetime.now(timezone.utc) if payload.is_instant else None,
    )
    db.add(meeting)
    db.commit()
    db.refresh(meeting)
    return MeetingCreateOut.model_validate(meeting).model_copy(update={"host_token": host_secret})


@router.get("/{code}", response_model=MeetingDetailResponse)
def get_meeting(code: str, db: Session = Depends(get_db)) -> MeetingDetailResponse:
    """Return meeting metadata and currently active participants."""
    meeting = _get_meeting_or_404(db, code)
    if _meeting_id_is_expired(db, meeting, datetime.now(timezone.utc)):
        raise HTTPException(status_code=status.HTTP_410_GONE, detail="This meeting ID has expired")
    participants = meeting_service.get_active_participants(db, meeting.id)
    return MeetingDetailResponse(meeting=meeting, participants=participants)


@router.put("/{code}", response_model=MeetingOut)
def update_meeting(
    code: str,
    payload: MeetingCreate,
    x_host_token: str | None = Header(default=None, alias="X-Host-Token"),
    zoom_session: str | None = Cookie(default=None, alias=COOKIE_NAME),
    db: Session = Depends(get_db),
) -> MeetingOut:
    """Update the schedule and settings for one meeting or its full series."""
    meeting = _get_meeting_or_404(db, code)
    _require_meeting_owner_access(meeting, db, zoom_session, x_host_token)
    if meeting.is_instant or meeting.status != "scheduled":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only scheduled meetings can be edited.",
        )
    if _meeting_id_is_expired(db, meeting, datetime.now(timezone.utc)):
        raise HTTPException(status_code=status.HTTP_410_GONE, detail="This meeting ID has expired")
    if payload.scheduled_at is None:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="A start date and time are required")
    try:
        ZoneInfo(payload.timezone_name)
    except ZoneInfoNotFoundError as exc:
        raise HTTPException(status_code=400, detail="Unknown meeting time zone") from exc

    meeting.title = payload.title.strip()
    meeting.description = payload.description
    meeting.scheduled_at = payload.scheduled_at
    meeting.duration_minutes = payload.duration_minutes
    meeting.timezone_name = payload.timezone_name
    meeting.recurrence = payload.recurrence
    meeting.recurrence_count = payload.recurrence_count if payload.recurrence != "never" else 1
    meeting.series_id = meeting.series_id or (str(uuid.uuid4()) if payload.recurrence != "never" else None)
    if payload.recurrence == "never":
        meeting.series_id = None
    meeting.invitees = payload.invitees
    meeting.passcode = payload.passcode if payload.passcode is not None else meeting.passcode
    meeting.waiting_room = payload.waiting_room
    meeting.host_video = payload.host_video
    meeting.participant_video = payload.participant_video
    meeting.audio_type = payload.audio_type
    meeting.join_before_host_minutes = payload.join_before_host_minutes
    meeting.mute_on_entry = payload.mute_on_entry
    meeting.record_locally = payload.record_locally
    db.commit()
    db.refresh(meeting)
    return MeetingOut.model_validate(meeting)


@router.get("/{code}/passcode")
def get_meeting_passcode(
    code: str,
    x_host_token: str | None = Header(default=None, alias="X-Host-Token"),
    zoom_session: str | None = Cookie(default=None, alias=COOKIE_NAME),
    db: Session = Depends(get_db),
) -> dict[str, str | None]:
    meeting = _get_meeting_or_404(db, code)
    _require_meeting_owner_access(meeting, db, zoom_session, x_host_token)
    return {"passcode": meeting.passcode}


@router.get("/{code}/waiting-room")
def get_waiting_room(
    code: str,
    x_participant_id: str | None = Header(default=None, alias="X-Participant-Id"),
    x_participant_token: str | None = Header(default=None, alias="X-Participant-Token"),
    db: Session = Depends(get_db),
) -> list[ParticipantOut]:
    meeting = _get_meeting_or_404(db, code)
    require_participant_token(x_participant_token, x_participant_id or "", meeting.id)
    host = db.query(Participant).filter(
        Participant.id == x_participant_id,
        Participant.meeting_id == meeting.id,
        Participant.role == "host",
        Participant.left_at.is_(None),
        Participant.is_removed.is_(False),
    ).first()
    if host is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Host privileges required")
    return db.query(Participant).filter(
        Participant.meeting_id == meeting.id,
        Participant.is_waiting.is_(True),
        Participant.left_at.is_(None),
        Participant.is_removed.is_(False),
    ).order_by(Participant.joined_at.asc()).all()


@router.get("/{code}/waiting-room/status")
def get_waiting_room_status(
    code: str,
    x_participant_id: str | None = Header(default=None, alias="X-Participant-Id"),
    x_participant_token: str | None = Header(default=None, alias="X-Participant-Token"),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    meeting = _get_meeting_or_404(db, code)
    if not x_participant_id or not verify_participant_token(x_participant_token, x_participant_id, meeting.id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="A valid meeting participant session is required.")
    participant = db.query(Participant).filter(
        Participant.id == x_participant_id,
        Participant.meeting_id == meeting.id,
        Participant.role != "host",
    ).first()
    if participant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Participant not found")
    if participant.is_removed:
        return {"status": "denied"}
    if meeting.status == "ended":
        return {"status": "ended"}
    if participant.left_at is not None:
        return {"status": "left"}
    return {"status": "waiting" if participant.is_waiting else "admitted"}


@router.delete("/{code}", status_code=status.HTTP_204_NO_CONTENT)
def delete_meeting(
    code: str,
    x_host_token: str | None = Header(default=None, alias="X-Host-Token"),
    zoom_session: str | None = Cookie(default=None, alias=COOKIE_NAME),
    db: Session = Depends(get_db),
) -> None:
    """Remove one scheduled or ended meeting after verifying its host token."""
    meeting = _get_meeting_or_404(db, code)
    _require_meeting_owner_access(meeting, db, zoom_session, x_host_token)
    if meeting.status == "live":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="End the meeting before removing it.",
        )
    meeting_service.cancel_auto_end_timer(code)
    db.delete(meeting)
    db.commit()


@router.post("/{code}/join", response_model=JoinMeetingResponse)
def join_meeting(
    code: str,
    payload: JoinMeetingRequest,
    zoom_session: str | None = Cookie(default=None, alias=COOKIE_NAME),
    db: Session = Depends(get_db),
) -> JoinMeetingResponse:
    """Join an active or scheduled meeting as host or participant."""
    meeting = db.query(Meeting).filter(Meeting.meeting_code == code).first()
    if meeting is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found or ended"
        )
    session_user_id = None
    if zoom_session:
        try:
            session_user_id = get_current_identity(db=db, zoom_session=zoom_session)[0].id
        except HTTPException:
            # Invalid or expired cookies behave as a signed-out guest for meeting join.
            session_user_id = None
    has_valid_host_token = bool(
        payload.host_token
        and meeting.host_secret
        and secrets.compare_digest(payload.host_token, meeting.host_secret)
    )
    active_host = (
        db.query(Participant)
        .filter(
            Participant.meeting_id == meeting.id,
            Participant.role == "host",
            Participant.left_at.is_(None),
            Participant.is_removed.is_(False),
        )
        .first()
    )
    has_prior_host = (
        db.query(Participant.id)
        .filter(
            Participant.meeting_id == meeting.id,
            Participant.role == "host",
        )
        .first()
        is not None
    )
    was_already_live = meeting.status == "live" and has_prior_host
    is_host = has_valid_host_token or (
        payload.is_host and active_host is None and not was_already_live
    )
    existing_participant = None
    if payload.participant_id:
        existing_participant = db.query(Participant).filter(
            Participant.id == payload.participant_id,
            Participant.meeting_id == meeting.id,
        ).first()
        if existing_participant is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Participant not found")
        if existing_participant.is_removed or existing_participant.left_at is not None:
            raise HTTPException(status_code=status.HTTP_410_GONE, detail="This meeting request is no longer active")
        if existing_participant.role == "host" and not has_valid_host_token:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Host access required")
        if existing_participant.role != "host" and not verify_participant_token(
            payload.participant_token, existing_participant.id, meeting.id
        ):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="A valid meeting participant session is required.")
        is_host = existing_participant.role == "host"
    if meeting.is_locked and not is_host and existing_participant is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="The host locked this meeting. New participants cannot join.",
        )
    now = datetime.now(timezone.utc)
    if _meeting_id_is_expired(db, meeting, now):
        raise HTTPException(status_code=status.HTTP_410_GONE, detail="This meeting ID has expired")
    can_restart_as_host = (
        is_host
        and not meeting.is_instant
        and meeting_service.can_restart_meeting(meeting, now)
        and (
            has_valid_host_token
            or meeting.host_id == meeting_service.get_or_create_default_host(db).id
        )
    )
    if meeting.status == "ended" and not can_restart_as_host:
        raise HTTPException(
            status_code=status.HTTP_410_GONE, detail="Meeting not found or ended"
        )
    if meeting.passcode and not is_host and not secrets.compare_digest(
        payload.passcode or "", meeting.passcode
    ):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Passcode is incorrect")
    occurrence_start = meeting.scheduled_at
    if meeting.recurrence != "never":
        occurrences = meeting_service.get_meeting_occurrences(meeting)
        if payload.occurrence_at is not None:
            requested_start = payload.occurrence_at
            if requested_start.tzinfo is None:
                requested_start = requested_start.replace(tzinfo=timezone.utc)
            occurrence_start = next(
                (item for item in occurrences if abs((item - requested_start).total_seconds()) < 1),
                None,
            )
            if occurrence_start is None:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid meeting occurrence")
        else:
            occurrence_start = next((item for item in occurrences if item >= now), meeting.scheduled_at)
    if meeting.status == "scheduled" and not is_host and occurrence_start:
        starts_at = occurrence_start
        if starts_at.tzinfo is None:
            starts_at = starts_at.replace(tzinfo=timezone.utc)
        join_opens_at = starts_at - timedelta(minutes=meeting.join_before_host_minutes)
        if now < join_opens_at:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="The host has not started this meeting yet")
    role = "host" if is_host else "participant"

    if meeting.status == "ended" and is_host:
        restarted_at = now
        stale_waiting_participants = db.query(Participant).filter(
            Participant.meeting_id == meeting.id,
            Participant.is_waiting.is_(True),
            Participant.left_at.is_(None),
        ).all()
        for waiting_participant in stale_waiting_participants:
            waiting_participant.is_waiting = False
            waiting_participant.is_removed = True
            waiting_participant.left_at = restarted_at
        meeting.status = "live"
        meeting.ended_at = None
        meeting.last_started_at = restarted_at
    elif meeting.status == "scheduled" and is_host:
        meeting.status = "live"
        meeting.last_started_at = now

    if is_host and not meeting.host_secret:
        meeting.host_secret = secrets.token_urlsafe(24)

    if existing_participant is None:
        participant = Participant(
            meeting_id=meeting.id,
            user_id=session_user_id or (meeting.host_id if is_host else None),
            display_name=payload.display_name.strip(),
            role=role,
            is_muted=payload.is_muted or (meeting.mute_on_entry and not is_host),
            is_video_on=payload.is_video_on and (meeting.host_video if is_host else meeting.participant_video),
            is_waiting=meeting.waiting_room and not is_host,
        )
        db.add(participant)
        db.commit()
    else:
        participant = existing_participant
        needs_commit = False
        if participant.user_id is None and session_user_id:
            participant.user_id = session_user_id
            needs_commit = True
        if db.is_modified(meeting):
            needs_commit = True
        if needs_commit:
            db.commit()
    db.refresh(meeting)
    db.refresh(participant)
    participant_token = create_participant_token(participant.id, meeting.id)

    participants = meeting_service.get_active_participants(db, meeting.id)
    if participant.is_waiting:
        return JoinMeetingResponse(
            participant_id=participant.id,
            participant_token=participant_token,
            role=role,
            participant=participant,
            meeting=meeting,
            participants=participants,
        )
    meeting_service.cancel_auto_end_timer(code)
    livekit_token = create_livekit_token(
        meeting_code=code,
        participant_id=participant.id,
        display_name=participant.display_name,
        is_host=is_host,
    )
    livekit_url = settings.LIVEKIT_URL if livekit_token else None
    return JoinMeetingResponse(
        participant_id=participant.id,
        participant_token=participant_token,
        role=role,
        host_token=meeting.host_secret if role == "host" else None,
        participant=participant,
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
    x_participant_token: str | None = Header(default=None, alias="X-Participant-Token"),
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
    require_participant_token(x_participant_token, x_participant_id, meeting.id)
    if caller.left_at is not None or caller.is_removed or caller.is_waiting:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Active meeting participant required")

    action = payload.action
    target_id = payload.target_participant_id
    is_other_target = target_id is not None and target_id != caller.id
    is_self_rename = action == "rename" and (target_id is None or target_id == caller.id)
    requires_host = action in {
        "mute_all", "remove", "end", "ask_start_video", "admit", "deny",
        "make_host", "put_in_waiting_room", "allow_multi_pin", "set_chat_permission",
        "set_waiting_room", "set_meeting_lock", "set_participant_permission",
    } or (
        action == "toggle_mute" and is_other_target
    ) or (
        action == "toggle_video" and is_other_target
    ) or (
        action == "rename" and not is_self_rename
    )
    if requires_host and caller.role != "host":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Host privileges required"
        )

    if action == "set_waiting_room":
        if payload.enabled is None:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Enabled state is required")
        meeting.waiting_room = payload.enabled
        if not payload.enabled:
            db.query(Participant).filter(
                Participant.meeting_id == meeting.id,
                Participant.is_waiting.is_(True),
                Participant.left_at.is_(None),
                Participant.is_removed.is_(False),
            ).update({Participant.is_waiting: False}, synchronize_session=False)
        db.commit()
        await ws_manager.broadcast(code, {"type": "meeting-settings-updated", **_meeting_settings_payload(meeting)})
        return {"status": "ok", "waiting_room": meeting.waiting_room}

    if action == "set_meeting_lock":
        if payload.enabled is None:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Enabled state is required")
        meeting.is_locked = payload.enabled
        db.commit()
        await ws_manager.broadcast(code, {"type": "meeting-settings-updated", **_meeting_settings_payload(meeting)})
        return {"status": "ok", "is_locked": meeting.is_locked}

    if action == "set_participant_permission":
        if payload.permission_key is None or payload.enabled is None:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Permission and enabled state are required")
        permission_attribute = {
            "unmute_self": "participants_can_unmute",
            "start_video": "participants_can_start_video",
            "chat": "participants_can_chat",
            "rename_self": "participants_can_rename_self",
        }[payload.permission_key]
        setattr(meeting, permission_attribute, payload.enabled)
        db.commit()
        await ws_manager.broadcast(code, {"type": "meeting-settings-updated", **_meeting_settings_payload(meeting)})
        return {"status": "ok", permission_attribute: payload.enabled}

    if action == "set_chat_permission":
        if caller.left_at is not None or caller.is_removed or caller.is_waiting:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Active host access required")
        permission = payload.chat_permission
        if permission is None:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Chat permission is required")
        previous = meeting.chat_permission
        meeting.chat_permission = permission
        system_message = None
        if previous != permission:
            system_message = ChatMessage(
                meeting_id=meeting.id,
                sender_participant_id=None,
                sender_name="Zoom",
                recipient_participant_id=None,
                body=f"The host changed chat permissions to {permission.replace('_', ' ')}.",
            )
            db.add(system_message)
        db.commit()
        if system_message:
            db.refresh(system_message)
            await ws_manager.broadcast(code, {
                "type": "chat-message",
                "message": serialize_message(system_message),
            })
        await ws_manager.broadcast(code, {
            "type": "chat-settings-updated",
            "chat_permission": permission,
            "updated_by_name": caller.display_name,
        })
        return {"status": "ok", "chat_permission": permission}

    if action == "toggle_mute" and not is_other_target:
        if caller.role != "host" and caller.is_muted and not meeting.participants_can_unmute:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="The host has disabled unmuting for participants")
        caller.is_muted = not caller.is_muted
        db.commit()
        db.refresh(caller)
        await ws_manager.broadcast(
            code, {"type": "participant-updated", "participant": _participant_payload(caller)}
        )
        return {"status": "ok", "participant": _participant_payload(caller)}

    if action == "toggle_video" and not is_other_target:
        if caller.role != "host" and not caller.is_video_on and not meeting.participants_can_start_video:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="The host has disabled video for participants")
        caller.is_video_on = not caller.is_video_on
        db.commit()
        db.refresh(caller)
        await ws_manager.broadcast(
            code, {"type": "participant-updated", "participant": _participant_payload(caller)}
        )
        return {"status": "ok", "participant": _participant_payload(caller)}

    if action in {"toggle_mute", "toggle_video"} and is_other_target:
        target = (
            db.query(Participant)
            .filter(
                Participant.id == target_id,
                Participant.meeting_id == meeting.id,
                Participant.left_at.is_(None),
                Participant.is_removed.is_(False),
                Participant.is_waiting.is_(False),
            )
            .first()
        )
        if target is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target not found")
        if action == "toggle_mute":
            target.is_muted = not target.is_muted
        else:
            target.is_video_on = not target.is_video_on
        db.commit()
        db.refresh(target)
        if action == "toggle_mute":
            await ws_manager.send_to_peer(
                code,
                target.id,
                {"type": "force-mute" if target.is_muted else "force-unmute", "participant_id": target.id},
            )
        else:
            await ws_manager.send_to_peer(
                code,
                target.id,
                {"type": "force-video-state", "participant_id": target.id, "is_video_on": target.is_video_on},
            )
        await ws_manager.broadcast(
            code, {"type": "participant-updated", "participant": _participant_payload(target)}
        )
        return {"status": "ok", "participant": _participant_payload(target)}

    if action == "ask_start_video":
        if not target_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Target required")
        target = db.query(Participant).filter(
            Participant.id == target_id,
            Participant.meeting_id == meeting.id,
            Participant.left_at.is_(None),
            Participant.is_removed.is_(False),
            Participant.is_waiting.is_(False),
        ).first()
        if target is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target not found")
        await ws_manager.send_to_peer(
            code, target.id, {"type": "ask-start-video", "participant_id": target.id, "from_id": caller.id}
        )
        return {"status": "ok"}

    if action == "rename":
        target = caller if is_self_rename else db.query(Participant).filter(
            Participant.id == target_id,
            Participant.meeting_id == meeting.id,
            Participant.left_at.is_(None),
            Participant.is_removed.is_(False),
            Participant.is_waiting.is_(False),
        ).first()
        if target is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target not found")
        if is_self_rename and caller.role != "host" and not meeting.participants_can_rename_self:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="The host has disabled renaming for participants")
        new_name = (payload.display_name or "").strip()
        if not new_name:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Name required")
        target.display_name = new_name
        db.commit()
        db.refresh(target)
        await ws_manager.broadcast(code, {"type": "participant-updated", "participant": _participant_payload(target)})
        return {"status": "renamed", "participant": _participant_payload(target)}

    if action in {"make_host", "put_in_waiting_room", "allow_multi_pin"}:
        if not target_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Target required")
        target = db.query(Participant).filter(
            Participant.id == target_id,
            Participant.meeting_id == meeting.id,
            Participant.left_at.is_(None),
            Participant.is_removed.is_(False),
            Participant.is_waiting.is_(False),
        ).first()
        if target is None or target.id == caller.id:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target not found")

        if action == "allow_multi_pin":
            target.allow_multi_pin = not target.allow_multi_pin
            db.commit()
            db.refresh(target)
            await ws_manager.broadcast(
                code, {"type": "participant-updated", "participant": _participant_payload(target)}
            )
            return {"status": "updated", "participant": _participant_payload(target)}

        if action == "make_host":
            caller.role = "participant"
            target.role = "host"
            meeting.host_secret = secrets.token_urlsafe(32)
            new_host_token = meeting.host_secret
            db.commit()
            db.refresh(caller)
            db.refresh(target)
            await ws_manager.send_to_peer(
                code, target.id, {"type": "host-changed", "role": "host", "host_token": new_host_token}
            )
            await ws_manager.send_to_peer(
                code, caller.id, {"type": "host-changed", "role": "participant"}
            )
            await ws_manager.broadcast(
                code, {"type": "participant-updated", "participant": _participant_payload(caller)}
            )
            await ws_manager.broadcast(
                code, {"type": "participant-updated", "participant": _participant_payload(target)}
            )
            return {"status": "host_changed", "participant": _participant_payload(target)}

        target.is_waiting = True
        waiting_room_enabled = False
        if not meeting.waiting_room:
            meeting.waiting_room = True
            waiting_room_enabled = True
        db.commit()
        if waiting_room_enabled:
            await ws_manager.broadcast(
                code, {"type": "meeting-settings-updated", **_meeting_settings_payload(meeting)}
            )
        await ws_manager.send_to_peer(code, target.id, {"type": "moved-to-waiting-room"})
        await ws_manager.broadcast(code, {"type": "peer-left", "participant_id": target.id}, exclude_id=target.id)
        return {"status": "waiting", "participant_id": target.id}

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
        refreshed_others = (
            db.query(Participant)
            .filter(Participant.id.in_([p.id for p in active_others]))
            .all()
            if active_others
            else []
        )
        for p in refreshed_others:
            await ws_manager.send_to_peer(
                code, p.id, {"type": "force-mute", "participant_id": p.id}
            )
            await ws_manager.broadcast(
                code, {"type": "participant-updated", "participant": _participant_payload(p)}
            )
        return {"status": "ok", "muted_count": len(refreshed_others)}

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

    if action in {"admit", "deny"}:
        if not target_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Target required")
        target = db.query(Participant).filter(
            Participant.id == target_id,
            Participant.meeting_id == meeting.id,
            Participant.is_waiting.is_(True),
            Participant.left_at.is_(None),
            Participant.is_removed.is_(False),
        ).first()
        if target is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Waiting participant not found")
        if action == "admit":
            target.is_waiting = False
            db.commit()
            db.refresh(target)
            return {"status": "admitted", "participant": _participant_payload(target)}

        target.is_removed = True
        target.left_at = datetime.now(timezone.utc)
        db.commit()
        await ws_manager.send_to_peer(
            code, target.id, {"type": "removed", "participant_id": target.id}
        )
        ws_manager.disconnect(code, target.id)
        return {"status": "denied", "participant_id": target.id}

    # action == "end"
    now = datetime.now(timezone.utc)
    meeting_service.cancel_auto_end_timer(code)
    meeting.status = "scheduled" if meeting_service.has_future_occurrences(meeting, now) else "ended"
    meeting.ended_at = now
    for p in meeting_service.get_active_participants(db, meeting.id):
        p.left_at = now
    meeting_service.close_waiting_participants(db, meeting, now)
    db.commit()
    await ws_manager.broadcast(code, {"type": "meeting-ended", "meeting_code": code})
    return {"status": "ended", "meeting_code": code}


@router.post("/{code}/reports", status_code=status.HTTP_201_CREATED)
async def report_participant(
    code: str,
    payload: ParticipantReportRequest,
    x_participant_id: str | None = Header(default=None, alias="X-Participant-Id"),
    x_participant_token: str | None = Header(default=None, alias="X-Participant-Token"),
    db: Session = Depends(get_db),
) -> dict:
    """Persist a participant report submitted by an active meeting attendee."""
    meeting = _get_meeting_or_404(db, code)
    if not x_participant_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Participant not found")
    require_participant_token(x_participant_token, x_participant_id, meeting.id)
    reporter = db.query(Participant).filter(
        Participant.id == x_participant_id,
        Participant.meeting_id == meeting.id,
        Participant.left_at.is_(None),
        Participant.is_removed.is_(False),
        Participant.is_waiting.is_(False),
    ).first()
    target = db.query(Participant).filter(
        Participant.id == payload.target_participant_id,
        Participant.meeting_id == meeting.id,
    ).first()
    if reporter is None or target is None or reporter.id == target.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Participant not found")
    report = ParticipantReport(
        meeting_id=meeting.id,
        reporter_id=reporter.id,
        target_id=target.id,
        reason=payload.reason,
        details=payload.details.strip() if payload.details else None,
    )
    db.add(report)
    db.commit()
    return {"status": "reported", "report_id": report.id}


@router.post("/{code}/leave")
async def leave_meeting(
    code: str,
    payload: LeaveMeetingRequest | None = Body(default=None),
    x_participant_id: str | None = Header(default=None, alias="X-Participant-Id"),
    x_participant_token: str | None = Header(default=None, alias="X-Participant-Token"),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """Leave a meeting, notify peers, and start auto-end grace timer if empty."""
    meeting = _get_meeting_or_404(db, code)
    participant_id = x_participant_id or (payload.participant_id if payload else None)
    if not participant_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Participant not found")
    require_participant_token(x_participant_token, participant_id, meeting.id)

    participant = (
        db.query(Participant)
        .filter(Participant.id == participant_id, Participant.meeting_id == meeting.id)
        .first()
    )
    if participant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Participant not found")

    await meeting_service.mark_participant_left(db, meeting, participant)
    return {"status": "left", "participant_id": participant.id}
