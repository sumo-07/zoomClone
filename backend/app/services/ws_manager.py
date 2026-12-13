import asyncio
from typing import Any

from fastapi import WebSocket


class ConnectionManager:
    """In-memory WebSocket room registry keyed by meeting_code."""

    def __init__(self) -> None:
        self.rooms: dict[str, dict[str, WebSocket]] = {}
        self.screen_sharers: dict[str, set[str]] = {}

    async def connect(
        self, meeting_code: str, participant_id: str, websocket: WebSocket,
        subprotocol: str | None = None,
    ) -> None:
        await websocket.accept(subprotocol=subprotocol)
        room = self.rooms.setdefault(meeting_code, {})
        room[participant_id] = websocket

    def disconnect(self, meeting_code: str, participant_id: str) -> None:
        sharers = self.screen_sharers.get(meeting_code)
        if sharers:
            sharers.discard(participant_id)
            if not sharers:
                self.screen_sharers.pop(meeting_code, None)

        room = self.rooms.get(meeting_code)
        if not room:
            return
        room.pop(participant_id, None)
        if not room:
            self.rooms.pop(meeting_code, None)

    def set_screen_sharing(self, meeting_code: str, participant_id: str, is_sharing: bool) -> None:
        if is_sharing:
            self.screen_sharers.setdefault(meeting_code, set()).add(participant_id)
            return
        sharers = self.screen_sharers.get(meeting_code)
        if not sharers:
            return
        sharers.discard(participant_id)
        if not sharers:
            self.screen_sharers.pop(meeting_code, None)

    def get_screen_sharers(self, meeting_code: str) -> list[str]:
        return list(self.screen_sharers.get(meeting_code, set()))

    def get_peer_ids(self, meeting_code: str, exclude_id: str | None = None) -> list[str]:
        room = self.rooms.get(meeting_code, {})
        return [pid for pid in room if pid != exclude_id]

    async def send_to_peer(self, meeting_code: str, target_id: str, message: dict[str, Any]) -> None:
        room = self.rooms.get(meeting_code)
        if not room:
            return
        ws = room.get(target_id)
        if ws is None:
            return
        try:
            await ws.send_json(message)
        except Exception:
            self.disconnect(meeting_code, target_id)

    async def broadcast(
        self, meeting_code: str, message: dict[str, Any], exclude_id: str | None = None
    ) -> None:
        room = self.rooms.get(meeting_code)
        if not room:
            return
        for pid, ws in list(room.items()):
            if pid == exclude_id:
                continue
            try:
                await ws.send_json(message)
            except Exception:
                self.disconnect(meeting_code, pid)

    async def keep_alive(self, websocket: WebSocket, interval_seconds: int = 25) -> None:
        """Send periodic ping frames so idle connections stay open behind proxies."""
        try:
            while True:
                await asyncio.sleep(interval_seconds)
                await websocket.send_json({"type": "ping"})
        except asyncio.CancelledError:
            raise
        except Exception:
            return


ws_manager = ConnectionManager()
