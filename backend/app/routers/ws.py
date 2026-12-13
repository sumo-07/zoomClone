import asyncio
import contextlib
import uuid

from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect

from app.core import database
from app.core.participant_auth import verify_participant_token
from app.models.meeting import Meeting
from app.models.participant import Participant
from app.schemas.participant import ParticipantOut
from app.services.chat_service import (
    REACTION_EMOJI,
    active_participant,
    chat_permission_error,
    consume_rate_limit,
    create_chat_message,
    serialize_message,
    message_rate_limits,
    reaction_rate_limits,
)
from app.services import meeting_service
from app.services.ws_manager import ws_manager

router = APIRouter(tags=["websocket"])

_SIGNALING_TYPES = {"offer", "answer", "ice-candidate"}


async def _send_chat_error(websocket: WebSocket, code: str, message: str) -> None:
    await websocket.send_json({"type": "chat-error", "code": code, "message": message})


@router.websocket("/ws/meetings/{code}")
async def meeting_websocket(
    websocket: WebSocket,
    code: str,
    participant_id: str = Query(...),
) -> None:
    """WebRTC signaling and live room event channel for a joined participant."""
    db = database.SessionLocal()
    try:
        meeting = db.query(Meeting).filter(Meeting.meeting_code == code).first()
        offered_protocols = websocket.scope.get("subprotocols", [])
        participant_token = next(
            (value for value in offered_protocols if value != "zoom-participant"), None
        )
        participant = (
            db.query(Participant)
            .filter(
                Participant.id == participant_id,
                Participant.meeting_id == meeting.id if meeting else False,
                Participant.left_at.is_(None),
                Participant.is_removed.is_(False),
                Participant.is_waiting.is_(False),
            )
            .first()
            if meeting
            else None
        )
        if (
            not meeting
            or meeting.status == "ended"
            or participant is None
            or not verify_participant_token(participant_token, participant_id, meeting.id)
        ):
            await websocket.close(code=4004)
            return

        participant_payload = ParticipantOut.model_validate(participant).model_dump(mode="json")
    finally:
        db.close()

    meeting_service.cancel_auto_end_timer(code)
    await ws_manager.connect(code, participant_id, websocket, subprotocol="zoom-participant")

    await websocket.send_json(
        {"type": "peers", "peers": ws_manager.get_peer_ids(code, exclude_id=participant_id)}
    )
    for sharer_id in ws_manager.get_screen_sharers(code):
        if sharer_id != participant_id:
            await websocket.send_json(
                {
                    "type": "screen-share",
                    "participant_id": sharer_id,
                    "is_screen_sharing": True,
                }
            )
    await ws_manager.broadcast(
        code,
        {
            "type": "peer-joined",
            "participant_id": participant_id,
            "participant": participant_payload,
        },
        exclude_id=participant_id,
    )

    ping_task = asyncio.create_task(ws_manager.keep_alive(websocket, interval_seconds=25))
    try:
        while True:
            data = await websocket.receive_json()
            msg_type = data.get("type")
            target_id = data.get("target_id")
            if msg_type == "chat-message":
                db = database.SessionLocal()
                try:
                    meeting = db.query(Meeting).filter(Meeting.meeting_code == code).first()
                    sender = active_participant(db, meeting, participant_id) if meeting else None
                    if meeting is None or sender is None:
                        await _send_chat_error(websocket, "not_active", "You are no longer an active meeting participant.")
                        continue

                    raw_body = data.get("body")
                    body = raw_body.strip() if isinstance(raw_body, str) else ""
                    if not body or len(body) > 2000:
                        await _send_chat_error(websocket, "invalid_message", "Messages must be 1–2000 characters.")
                        continue

                    raw_recipient = data.get("recipient_participant_id")
                    recipient_id = raw_recipient.strip() if isinstance(raw_recipient, str) and raw_recipient.strip() else None
                    recipient = None
                    if recipient_id:
                        recipient = active_participant(db, meeting, recipient_id)
                        if recipient is None or recipient.id == sender.id:
                            await _send_chat_error(websocket, "invalid_recipient", "Choose an active meeting participant.")
                            continue

                    permission_error = chat_permission_error(meeting, sender, recipient_id)
                    if permission_error:
                        await _send_chat_error(websocket, "permission_denied", permission_error)
                        continue
                    if not consume_rate_limit(message_rate_limits, meeting.id, sender.id, 10, 10):
                        await _send_chat_error(websocket, "rate_limit", "You are sending messages too quickly. Try again shortly.")
                        continue

                    saved = create_chat_message(db, meeting, sender, recipient_id, body)
                    event = {"type": "chat-message", "message": serialize_message(saved)}
                    if recipient_id:
                        await ws_manager.send_to_peer(code, sender.id, event)
                        await ws_manager.send_to_peer(code, recipient_id, event)
                    else:
                        await ws_manager.broadcast(code, event)
                finally:
                    db.close()
                continue

            if msg_type == "reaction":
                db = database.SessionLocal()
                try:
                    meeting = db.query(Meeting).filter(Meeting.meeting_code == code).first()
                    sender = active_participant(db, meeting, participant_id) if meeting else None
                    emoji = data.get("emoji")
                    if meeting is None or sender is None:
                        await _send_chat_error(websocket, "not_active", "You are no longer an active meeting participant.")
                        continue
                    if emoji not in REACTION_EMOJI:
                        await _send_chat_error(websocket, "invalid_reaction", "Choose a supported meeting reaction.")
                        continue
                    if not consume_rate_limit(reaction_rate_limits, meeting.id, sender.id, 5, 5):
                        await _send_chat_error(websocket, "rate_limit", "You are sending reactions too quickly. Try again shortly.")
                        continue
                    await ws_manager.broadcast(code, {
                        "type": "reaction",
                        "id": str(uuid.uuid4()),
                        "emoji": emoji,
                        "sender_participant_id": sender.id,
                        "sender_name": sender.display_name,
                    })
                finally:
                    db.close()
                continue

            if msg_type == "screen-share":
                is_sharing = bool(data.get("is_screen_sharing"))
                ws_manager.set_screen_sharing(code, participant_id, is_sharing)
                await ws_manager.broadcast(
                    code,
                    {
                        "type": "screen-share",
                        "participant_id": participant_id,
                        "is_screen_sharing": is_sharing,
                    },
                    exclude_id=participant_id,
                )
                continue

            if msg_type in _SIGNALING_TYPES and target_id:
                await ws_manager.send_to_peer(
                    code,
                    target_id,
                    {**data, "from_id": participant_id},
                )
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        ping_task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await ping_task

        if participant_id in ws_manager.get_screen_sharers(code):
            ws_manager.set_screen_sharing(code, participant_id, False)
            await ws_manager.broadcast(
                code,
                {
                    "type": "screen-share",
                    "participant_id": participant_id,
                    "is_screen_sharing": False,
                },
                exclude_id=participant_id,
            )

        db = database.SessionLocal()
        try:
            meeting = db.query(Meeting).filter(Meeting.meeting_code == code).first()
            participant = (
                db.query(Participant)
                .filter(Participant.id == participant_id, Participant.meeting_id == meeting.id)
                .first()
                if meeting
                else None
            )
            if meeting and participant:
                await meeting_service.mark_participant_left(db, meeting, participant)
            else:
                ws_manager.disconnect(code, participant_id)
        finally:
            db.close()
