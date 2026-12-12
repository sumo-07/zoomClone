from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from fastapi import WebSocketDisconnect
from sqlalchemy import create_engine, text

from app.core import database
from app.models.chat_message import ChatMessage
from app.services.chat_service import serialize_message
from tests.test_meetings import client

_participant_tokens: dict[str, str] = {}


def websocket_connect(client, url):
    participant_id = url.split("participant_id=", 1)[1].split("&", 1)[0]
    return client.websocket_connect(url, subprotocols=["zoom-participant", _participant_tokens[participant_id]])


def participant_headers(participant_id):
    return {
        "X-Participant-Id": participant_id,
        "X-Participant-Token": _participant_tokens[participant_id],
    }


def create_room(client, waiting_room=False):
    created = client.post("/api/meetings", json={"title": "Chat Room", "is_instant": True, "waiting_room": waiting_room})
    assert created.status_code == 201
    meeting = created.json()
    host = client.post(f"/api/meetings/{meeting['meeting_code']}/join", json={
        "display_name": "Host",
        "is_host": True,
        "host_token": meeting["host_token"],
    })
    assert host.status_code == 200
    _participant_tokens[host.json()["participant_id"]] = host.json()["participant_token"]
    return meeting, host.json()["participant_id"]


def join_guest(client, code, name):
    response = client.post(f"/api/meetings/{code}/join", json={"display_name": name})
    assert response.status_code == 200
    _participant_tokens[response.json()["participant_id"]] = response.json()["participant_token"]
    return response.json()["participant_id"]


def test_chat_serializer_marks_sqlite_naive_timestamps_as_utc():
    message = SimpleNamespace(
        id="message-id",
        meeting_id="meeting-id",
        sender_participant_id="participant-id",
        sender_name="Guest",
        recipient_participant_id=None,
        body="hello",
        created_at=datetime(2026, 12, 13, 2, 6, 0),
        attachments=[],
    )

    serialized = serialize_message(message)

    assert serialized["created_at"] == "2026-12-13T02:06:00+00:00"
    assert datetime.fromisoformat(serialized["created_at"]).utcoffset() == timezone.utc.utcoffset(None)


def test_group_and_private_chat_are_bound_to_socket_sender_and_private(client):
    meeting, host_id = create_room(client)
    guest_id = join_guest(client, meeting["meeting_code"], "Guest")
    third_id = join_guest(client, meeting["meeting_code"], "Third")
    url = f"/ws/meetings/{meeting['meeting_code']}?participant_id="

    with websocket_connect(client, url + host_id) as host_ws:
        with websocket_connect(client, url + guest_id) as guest_ws:
            with websocket_connect(client, url + third_id) as third_ws:
                for _ in range(3):
                    host_ws.receive_json()
                for _ in range(2):
                    guest_ws.receive_json()
                third_ws.receive_json()

                guest_ws.send_json({
                    "type": "chat-message",
                    "body": "  Hello room  ",
                    "sender_participant_id": host_id,
                })
                group_for_host = host_ws.receive_json()
                group_for_guest = guest_ws.receive_json()
                group_for_third = third_ws.receive_json()
                assert group_for_host == group_for_guest == group_for_third
                assert group_for_guest["type"] == "chat-message"
                assert group_for_guest["message"]["sender_participant_id"] == guest_id
                assert group_for_guest["message"]["body"] == "Hello room"
                live_created_at = datetime.fromisoformat(group_for_guest["message"]["created_at"])
                assert live_created_at.utcoffset() == timezone.utc.utcoffset(None)
                message_id = group_for_guest["message"]["id"]

                guest_ws.send_json({
                    "type": "chat-message",
                    "body": "Private note",
                    "recipient_participant_id": host_id,
                    "sender_participant_id": third_id,
                })
                private_for_guest = guest_ws.receive_json()
                private_for_host = host_ws.receive_json()
                assert private_for_guest == private_for_host
                assert private_for_guest["message"]["sender_participant_id"] == guest_id
                assert private_for_guest["message"]["recipient_participant_id"] == host_id

                guest_history = client.get(
                    f"/api/meetings/{meeting['meeting_code']}/chat",
                    headers=participant_headers(guest_id),
                ).json()["messages"]
                assert datetime.fromisoformat(guest_history[0]["created_at"]) == live_created_at
                third_history = client.get(
                    f"/api/meetings/{meeting['meeting_code']}/chat",
                    headers=participant_headers(third_id),
                ).json()["messages"]
                assert {message["id"] for message in guest_history} == {message_id, private_for_guest["message"]["id"]}
                assert {message["id"] for message in third_history} == {message_id}


def test_chat_history_rejects_a_forged_participant_id(client):
    meeting, _host_id = create_room(client)
    first_id = join_guest(client, meeting["meeting_code"], "First")
    second_id = join_guest(client, meeting["meeting_code"], "Second")
    response = client.get(
        f"/api/meetings/{meeting['meeting_code']}/chat",
        headers={
            "X-Participant-Id": first_id,
            "X-Participant-Token": _participant_tokens[second_id],
        },
    )
    assert response.status_code == 403
    missing_token = client.get(
        f"/api/meetings/{meeting['meeting_code']}/chat",
        headers={"X-Participant-Id": first_id, "X-Participant-Token": ""},
    )
    assert missing_token.status_code == 403


def test_websocket_rejects_a_participant_id_without_its_signed_token(client):
    meeting, participant_id = create_room(client)
    url = f"/ws/meetings/{meeting['meeting_code']}?participant_id={participant_id}"
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(url):
            pass


def test_controls_reject_a_forged_host_participant_id(client):
    meeting, host_id = create_room(client)
    join_guest(client, meeting["meeting_code"], "Guest")
    response = client.patch(
        f"/api/meetings/{meeting['meeting_code']}/controls",
        headers={"X-Participant-Id": host_id, "X-Participant-Token": ""},
        json={"action": "set_chat_permission", "chat_permission": "no_one"},
    )
    assert response.status_code == 403
    assert client.get(f"/api/meetings/{meeting['meeting_code']}").json()["meeting"]["chat_permission"] == "everyone_publicly_and_privately"


def test_departed_host_cannot_use_a_valid_token_to_control_the_meeting(client):
    meeting, host_id = create_room(client)
    headers = participant_headers(host_id)
    left = client.post(f"/api/meetings/{meeting['meeting_code']}/leave", headers=headers)
    assert left.status_code == 200
    ended = client.patch(
        f"/api/meetings/{meeting['meeting_code']}/controls",
        headers=headers,
        json={"action": "end"},
    )
    assert ended.status_code == 403
    assert client.get(f"/api/meetings/{meeting['meeting_code']}").status_code == 200


def test_waiting_room_leave_and_report_routes_require_the_matching_token(client):
    meeting, host_id = create_room(client)
    guest_id = join_guest(client, meeting["meeting_code"], "Guest")
    host_token = _participant_tokens[host_id]
    code = meeting["meeting_code"]

    waiting_list = client.get(
        f"/api/meetings/{code}/waiting-room",
        headers={"X-Participant-Id": host_id, "X-Participant-Token": _participant_tokens[guest_id]},
    )
    assert waiting_list.status_code == 403
    leave = client.post(
        f"/api/meetings/{code}/leave",
        headers={"X-Participant-Id": guest_id, "X-Participant-Token": host_token},
    )
    assert leave.status_code == 403
    report = client.post(
        f"/api/meetings/{code}/reports",
        headers={"X-Participant-Id": guest_id, "X-Participant-Token": host_token},
        json={"target_participant_id": host_id, "reason": "spam"},
    )
    assert report.status_code == 403


@pytest.mark.parametrize(
    ("permission", "recipient", "expected_code"),
    [
        ("no_one", None, "permission_denied"),
        ("host_only", None, "permission_denied"),
        ("host_only", "host", "allowed"),
        ("everyone_publicly", None, "allowed"),
        ("everyone_publicly", "host", "permission_denied"),
        ("everyone_publicly_and_privately", None, "allowed"),
        ("everyone_publicly_and_privately", "host", "allowed"),
    ],
)
def test_chat_permission_enforced_for_raw_websocket_events(client, permission, recipient, expected_code):
    meeting, host_id = create_room(client)
    guest_id = join_guest(client, meeting["meeting_code"], "Guest")
    host_set = client.patch(
        f"/api/meetings/{meeting['meeting_code']}/controls",
        json={"action": "set_chat_permission", "chat_permission": permission},
        headers={"X-Participant-Id": host_id},
    )
    assert host_set.status_code == 200
    recipient_id = host_id if recipient == "host" else None

    with websocket_connect(client, f"/ws/meetings/{meeting['meeting_code']}?participant_id={guest_id}") as guest_ws:
        guest_ws.receive_json()
        guest_ws.send_json({
            "type": "chat-message",
            "body": "permission check",
            "recipient_participant_id": recipient_id,
        })
        if expected_code == "permission_denied":
            error = guest_ws.receive_json()
            assert error["type"] == "chat-error"
            assert error["code"] == expected_code
        else:
            assert guest_ws.receive_json()["type"] == "chat-message"


def test_chat_settings_are_host_only_and_saved_as_system_messages(client):
    meeting, host_id = create_room(client)
    guest_id = join_guest(client, meeting["meeting_code"], "Guest")
    guest_response = client.patch(
        f"/api/meetings/{meeting['meeting_code']}/controls",
        json={"action": "set_chat_permission", "chat_permission": "host_only"},
        headers={"X-Participant-Id": guest_id},
    )
    assert guest_response.status_code == 403

    changed = client.patch(
        f"/api/meetings/{meeting['meeting_code']}/controls",
        json={"action": "set_chat_permission", "chat_permission": "no_one"},
        headers={"X-Participant-Id": host_id},
    )
    assert changed.status_code == 200
    history = client.get(
        f"/api/meetings/{meeting['meeting_code']}/chat",
        headers=participant_headers(guest_id),
    ).json()["messages"]
    assert history[-1]["sender_name"] == "Zoom"
    assert "no one" in history[-1]["body"]


def test_chat_setting_updates_broadcast_system_message_and_permission(client):
    meeting, host_id = create_room(client)
    guest_id = join_guest(client, meeting["meeting_code"], "Guest")
    url = f"/ws/meetings/{meeting['meeting_code']}?participant_id={guest_id}"
    with websocket_connect(client, url) as guest_ws:
        guest_ws.receive_json()
        changed = client.patch(
            f"/api/meetings/{meeting['meeting_code']}/controls",
            json={"action": "set_chat_permission", "chat_permission": "host_only"},
            headers={"X-Participant-Id": host_id},
        )
        assert changed.status_code == 200
        system_message = guest_ws.receive_json()
        settings_changed = guest_ws.receive_json()
        assert system_message["type"] == "chat-message"
        assert system_message["message"]["sender_name"] == "Zoom"
        assert settings_changed == {
            "type": "chat-settings-updated",
            "chat_permission": "host_only",
            "updated_by_name": "Host",
        }


def test_reactions_are_broadcast_and_not_persisted(client):
    meeting, host_id = create_room(client)
    guest_id = join_guest(client, meeting["meeting_code"], "Guest")
    db = database.SessionLocal()
    try:
        before = db.query(ChatMessage).count()
    finally:
        db.close()

    url = f"/ws/meetings/{meeting['meeting_code']}?participant_id="
    with websocket_connect(client, url + host_id) as host_ws:
        with websocket_connect(client, url + guest_id) as guest_ws:
            host_ws.receive_json()
            host_ws.receive_json()
            guest_ws.receive_json()
            guest_ws.send_json({"type": "reaction", "emoji": "👏", "sender_participant_id": host_id})
            host_reaction = host_ws.receive_json()
            guest_reaction = guest_ws.receive_json()
            assert host_reaction == guest_reaction
            assert guest_reaction["type"] == "reaction"
            assert guest_reaction["sender_participant_id"] == guest_id
            assert guest_reaction["emoji"] == "👏"

            for emoji in ["✅", "❌", "⏪", "⏩"]:
                guest_ws.send_json({"type": "reaction", "emoji": emoji})
                assert host_ws.receive_json()["emoji"] == emoji
                assert guest_ws.receive_json()["emoji"] == emoji

            guest_ws.send_json({"type": "reaction", "emoji": "🧨"})
            invalid = guest_ws.receive_json()
            assert invalid["type"] == "chat-error"
            assert invalid["code"] == "invalid_reaction"

    db = database.SessionLocal()
    try:
        assert db.query(ChatMessage).count() == before
    finally:
        db.close()


def test_removed_or_unknown_participants_cannot_read_or_send_chat(client):
    meeting, host_id = create_room(client)
    guest_id = join_guest(client, meeting["meeting_code"], "Guest")
    assert client.get(
        f"/api/meetings/{meeting['meeting_code']}/chat",
        headers={"X-Participant-Id": "missing-participant"},
    ).status_code == 403
    removed = client.patch(
        f"/api/meetings/{meeting['meeting_code']}/controls",
        json={"action": "remove", "target_participant_id": guest_id},
        headers={"X-Participant-Id": host_id},
    )
    assert removed.status_code == 200
    assert client.get(
        f"/api/meetings/{meeting['meeting_code']}/chat",
        headers=participant_headers(guest_id),
    ).status_code == 403
    with pytest.raises(WebSocketDisconnect):
        with websocket_connect(client, f"/ws/meetings/{meeting['meeting_code']}?participant_id={guest_id}"):
            pass


def test_chat_history_is_paginated_and_empty_messages_are_rejected(client):
    meeting, host_id = create_room(client)
    url = f"/ws/meetings/{meeting['meeting_code']}?participant_id={host_id}"
    with websocket_connect(client, url) as host_ws:
        host_ws.receive_json()
        host_ws.send_json({"type": "chat-message", "body": "   "})
        invalid = host_ws.receive_json()
        assert invalid["type"] == "chat-error" and invalid["code"] == "invalid_message"
        host_ws.send_json({"type": "chat-message", "body": "x" * 2001})
        oversized = host_ws.receive_json()
        assert oversized["type"] == "chat-error" and oversized["code"] == "invalid_message"
        for index in range(3):
            host_ws.send_json({"type": "chat-message", "body": f"Message {index}"})
            assert host_ws.receive_json()["type"] == "chat-message"

        first_page = client.get(
            f"/api/meetings/{meeting['meeting_code']}/chat?limit=2&offset=0",
            headers=participant_headers(host_id),
        ).json()
        second_page = client.get(
            f"/api/meetings/{meeting['meeting_code']}/chat?limit=2&offset=2",
            headers=participant_headers(host_id),
        ).json()
        assert len(first_page["messages"]) == 2
        assert first_page["has_more"] is True
        assert len(second_page["messages"]) == 1
        assert second_page["has_more"] is False


def test_chat_permission_column_migrates_idempotently(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'old_zoom.db'}")
    with engine.begin() as conn:
        conn.exec_driver_sql("CREATE TABLE meetings (id VARCHAR(36) PRIMARY KEY)")
        conn.exec_driver_sql("INSERT INTO meetings (id) VALUES ('existing-meeting')")

    database.ensure_schema_migrations(engine)
    database.ensure_schema_migrations(engine)

    with engine.connect() as conn:
        value = conn.execute(text("SELECT chat_permission FROM meetings WHERE id='existing-meeting'")).scalar_one()
        columns = {row[1] for row in conn.exec_driver_sql("PRAGMA table_info(meetings)")}
    assert value == "everyone_publicly_and_privately"
    assert "chat_permission" in columns
    engine.dispose()


def test_reaction_rate_limit_is_enforced(client):
    meeting, host_id = create_room(client)
    url = f"/ws/meetings/{meeting['meeting_code']}?participant_id={host_id}"
    with websocket_connect(client, url) as host_ws:
        host_ws.receive_json()
        responses = []
        for _ in range(6):
            host_ws.send_json({"type": "reaction", "emoji": "👍"})
            responses.append(host_ws.receive_json())
    assert all(event["type"] == "reaction" for event in responses[:5])
    assert responses[5]["type"] == "chat-error"
    assert responses[5]["code"] == "rate_limit"


def test_message_rate_limit_and_signed_in_host_history_after_meeting(client):
    client.post("/api/auth/default")
    meeting, host_id = create_room(client)
    url = f"/ws/meetings/{meeting['meeting_code']}?participant_id={host_id}"
    with websocket_connect(client, url) as host_ws:
        host_ws.receive_json()
        for index in range(11):
            host_ws.send_json({"type": "chat-message", "body": f"Message {index}"})
        events = [host_ws.receive_json() for _ in range(11)]
        assert sum(event["type"] == "chat-message" for event in events) == 10
        assert events[-1]["type"] == "chat-error"
        assert events[-1]["code"] == "rate_limit"
        ended = client.patch(
            f"/api/meetings/{meeting['meeting_code']}/controls",
            json={"action": "end"},
            headers=participant_headers(host_id),
        )
        assert ended.status_code == 200
        assert host_ws.receive_json()["type"] == "meeting-ended"
    history_url = f"/api/meetings/{meeting['meeting_code']}/chat"
    assert client.get(history_url).status_code == 200
    client.post("/api/auth/logout")
    assert client.get(history_url).status_code == 403
