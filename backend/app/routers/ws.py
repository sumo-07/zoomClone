import asyncio
import contextlib

from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect

from app.core import database
from app.models.meeting import Meeting
from app.models.participant import Participant
from app.schemas.participant import ParticipantOut
from app.services import meeting_service
from app.services.ws_manager import ws_manager

router = APIRouter(tags=["websocket"])

_SIGNALING_TYPES = {"offer", "answer", "ice-candidate"}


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
        if not meeting or meeting.status == "ended" or participant is None:
            await websocket.close(code=4004)
            return

        participant_payload = ParticipantOut.model_validate(participant).model_dump(mode="json")
    finally:
        db.close()

    meeting_service.cancel_auto_end_timer(code)
    await ws_manager.connect(code, participant_id, websocket)

    await websocket.send_json(
        {"type": "peers", "peers": ws_manager.get_peer_ids(code, exclude_id=participant_id)}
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
