import time
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core import database
from app.core.config import settings
from app.main import app
from app.services import meeting_service
from app.services.ws_manager import ws_manager


class ParticipantAwareTestClient(TestClient):
    """Attach issued participant tokens to test requests that model the app client."""

    def __init__(self, *args, **kwargs):
        self.participant_tokens: dict[str, str] = {}
        super().__init__(*args, **kwargs)

    def request(self, method, url, *args, **kwargs):
        headers = dict(kwargs.get("headers") or {})
        participant_id = headers.get("X-Participant-Id")
        if participant_id and "X-Participant-Token" not in headers:
            token = self.participant_tokens.get(participant_id)
            if token:
                headers["X-Participant-Token"] = token
        kwargs["headers"] = headers
        response = super().request(method, url, *args, **kwargs)
        if method.upper() == "POST" and url.rstrip("/").endswith("/join") and response.is_success:
            result = response.json()
            if result.get("participant_id") and result.get("participant_token"):
                self.participant_tokens[result["participant_id"]] = result["participant_token"]
        return response


@pytest.fixture()
def client(tmp_path, monkeypatch):
    """Provide a TestClient backed by an isolated temporary SQLite database."""
    db_file = tmp_path / "test_zoom.db"
    test_engine = create_engine(
        f"sqlite:///{db_file}", connect_args={"check_same_thread": False}
    )
    TestSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)

    monkeypatch.setattr(database, "engine", test_engine)
    monkeypatch.setattr(database, "SessionLocal", TestSessionLocal)
    ws_manager.rooms.clear()
    meeting_service._auto_end_timers.clear()

    def override_get_db():
        db = TestSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[database.get_db] = override_get_db
    with ParticipantAwareTestClient(app) as test_client:
        auth_res = test_client.post("/api/auth/default")
        assert auth_res.status_code == 200
        yield test_client

    for task in list(meeting_service._auto_end_timers.values()):
        task.cancel()
    meeting_service._auto_end_timers.clear()
    ws_manager.rooms.clear()
    app.dependency_overrides.clear()
    test_engine.dispose()


def test_health_check(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_seeded_meetings(client: TestClient):
    res = client.get("/api/meetings")
    assert res.status_code == 200
    data = res.json()
    assert len(data["upcoming"]) == 3
    assert len(data["recent"]) == 2
    assert all(m["status"] == "scheduled" for m in data["upcoming"])
    assert all(m["status"] == "ended" for m in data["recent"])
    for m in data["upcoming"] + data["recent"]:
        assert len(m["meeting_code"]) == 10
        assert m["meeting_code"].isdigit()


def test_default_profile_name_updates_for_all_meetings(client: TestClient):
    profile = client.get("/api/profile")
    assert profile.status_code == 200
    assert profile.json()["name"] == "Alex Morgan"

    updated = client.put("/api/profile", json={"name": "Jordan Lee"})
    assert updated.status_code == 200
    assert updated.json()["name"] == "Jordan Lee"

    meetings = client.get("/api/meetings").json()
    assert all(meeting["host_name"] == "Jordan Lee" for meeting in meetings["upcoming"])
    assert all(meeting["host_name"] == "Jordan Lee" for meeting in meetings["recent"])

    created = client.post(
        "/api/meetings", json={"title": "Profile Host", "is_instant": True}
    )
    assert created.status_code == 201
    assert created.json()["host_name"] == "Jordan Lee"

    blank = client.put("/api/profile", json={"name": "   "})
    assert blank.status_code == 422


def test_accounts_have_isolated_meeting_lists(client: TestClient):
    shared_code = client.post("/api/meetings", json={"title": "Shared default", "is_instant": True}).json()["meeting_code"]
    account = client.post("/api/auth/signup", json={"name": "Priya User", "email": "priya@example.com", "password": "Safe-Password123!", "password_confirm": "Safe-Password123!"})
    assert account.status_code == 201
    private = client.post("/api/meetings", json={"title": "Private account", "is_instant": True})
    assert private.status_code == 201
    assert {m["title"] for m in client.get("/api/meetings").json()["upcoming"]} == {"Private account"}
    client.post("/api/auth/default")
    default_titles = {m["title"] for m in client.get("/api/meetings").json()["upcoming"]}
    assert "Shared default" in default_titles
    assert "Private account" not in default_titles
    assert shared_code not in {m["meeting_code"] for m in client.get("/api/meetings").json()["upcoming"] if m["title"] == "Private account"}


def test_account_owner_controls_edit_delete_and_guests_stay_off_dashboard(client: TestClient):
    first = client.post("/api/auth/signup", json={"name": "Owner One", "email": "owner1@example.com", "password": "Secure-Pass123!", "password_confirm": "Secure-Pass123!"})
    assert first.status_code == 201
    meeting = client.post("/api/meetings", json={"title": "Owner meeting", "scheduled_at": (datetime.now(timezone.utc) + timedelta(minutes=1)).isoformat(), "duration_minutes": 30})
    code = meeting.json()["meeting_code"]
    host_token = meeting.json()["host_token"]
    passcode = meeting.json()["passcode"]

    client.post("/api/auth/logout")
    second = client.post("/api/auth/signup", json={"name": "Owner Two", "email": "owner2@example.com", "password": "Secure-Pass456!", "password_confirm": "Secure-Pass456!"})
    assert second.status_code == 201
    payload = {"title": "Attempted edit", "scheduled_at": "2030-01-02T12:00:00Z", "duration_minutes": 30}
    headers = {"X-Host-Token": host_token}
    assert client.put(f"/api/meetings/{code}", json=payload, headers=headers).status_code == 403
    assert client.delete(f"/api/meetings/{code}", headers=headers).status_code == 403
    assert all(item["meeting_code"] != code for item in client.get("/api/meetings").json()["upcoming"])

    client.cookies.clear()
    guest = client.post(f"/api/meetings/{code}/join", json={"display_name": "Guest", "passcode": passcode})
    assert guest.status_code == 200
    assert client.get("/api/meetings").status_code == 401
    assert client.post("/api/auth/default").status_code == 200
    assert all(item["meeting_code"] != code for item in client.get("/api/meetings").json()["upcoming"])


def test_create_instant_and_scheduled_meetings(client: TestClient):
    instant = client.post("/api/meetings", json={"title": "Quick Sync", "is_instant": True})
    assert instant.status_code == 201
    instant_data = instant.json()
    assert instant_data["status"] == "live"
    assert instant_data["is_instant"] is True
    assert len(instant_data["meeting_code"]) == 10
    assert instant_data["meeting_code"].isdigit()

    scheduled = client.post(
        "/api/meetings",
        json={"title": "Planning", "is_instant": False, "duration_minutes": 45},
    )
    assert scheduled.status_code == 201
    sched_data = scheduled.json()
    assert sched_data["status"] == "scheduled"
    assert sched_data["is_instant"] is False
    assert len(sched_data["meeting_code"]) == 10
    assert sched_data["meeting_code"].isdigit()
    assert len(sched_data["passcode"]) == 6
    assert sched_data["passcode"].isdigit()

    code = sched_data["meeting_code"]
    token = sched_data["host_token"]
    assert client.get(f"/api/meetings/{code}/passcode").json() == {"passcode": sched_data["passcode"]}
    assert client.get(
        f"/api/meetings/{code}/passcode", headers={"X-Host-Token": token}
    ).json() == {"passcode": sched_data["passcode"]}
    assert "passcode" not in client.get(f"/api/meetings/{code}").json()["meeting"]


def test_waiting_room_admit_and_deny_flow(client: TestClient):
    code = client.post(
        "/api/meetings",
        json={"title": "Waiting Room", "is_instant": True, "waiting_room": True},
    ).json()["meeting_code"]
    host = client.post(
        f"/api/meetings/{code}/join", json={"display_name": "Host", "is_host": True}
    ).json()
    host_id = host["participant_id"]

    guest = client.post(
        f"/api/meetings/{code}/join", json={"display_name": "Guest"}
    ).json()
    guest_id = guest["participant_id"]
    assert guest["participant"]["is_waiting"] is True
    assert guest["livekit_token"] is None
    assert [p["id"] for p in guest["participants"]] == [host_id]

    waiting = client.get(f"/api/meetings/{code}/waiting-room")
    assert waiting.status_code == 403
    waiting = client.get(
        f"/api/meetings/{code}/waiting-room", headers={"X-Participant-Id": host_id}
    )
    assert waiting.status_code == 200
    assert [p["id"] for p in waiting.json()] == [guest_id]

    admitted = client.patch(
        f"/api/meetings/{code}/controls",
        headers={"X-Participant-Id": host_id},
        json={"action": "admit", "target_participant_id": guest_id},
    )
    assert admitted.status_code == 200
    assert admitted.json()["status"] == "admitted"
    assert client.get(
        f"/api/meetings/{code}/waiting-room/status",
        headers={"X-Participant-Id": guest_id, "X-Participant-Token": guest["participant_token"]},
    ).json()["status"] == "admitted"

    resumed = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Guest", "participant_id": guest_id, "participant_token": guest["participant_token"]},
    )
    assert resumed.status_code == 200
    assert resumed.json()["participant_id"] == guest_id
    assert resumed.json()["participant"]["is_waiting"] is False
    assert len(resumed.json()["participants"]) == 2

    second_guest = client.post(
        f"/api/meetings/{code}/join", json={"display_name": "Second guest"}
    ).json()
    denied = client.patch(
        f"/api/meetings/{code}/controls",
        headers={"X-Participant-Id": host_id},
        json={"action": "deny", "target_participant_id": second_guest["participant_id"]},
    )
    assert denied.status_code == 200
    assert client.get(
        f"/api/meetings/{code}/waiting-room/status",
        headers={
            "X-Participant-Id": second_guest["participant_id"],
            "X-Participant-Token": second_guest["participant_token"],
        },
    ).json()["status"] == "denied"


def test_host_can_restart_ended_scheduled_meeting_with_same_id(client: TestClient):
    created = client.post(
        "/api/meetings",
        json={
            "title": "Restartable",
            "scheduled_at": (datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat(),
        },
    ).json()
    code = created["meeting_code"]
    host_token = created["host_token"]
    first_host = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Host", "host_token": host_token},
    ).json()
    first_host_id = first_host["participant_id"]

    ended = client.patch(
        f"/api/meetings/{code}/controls",
        headers={"X-Participant-Id": first_host_id},
        json={"action": "end"},
    )
    assert ended.status_code == 200
    guest = client.post(f"/api/meetings/{code}/join", json={"display_name": "Guest"})
    assert guest.status_code == 410

    restarted = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Host", "host_token": host_token},
    )
    assert restarted.status_code == 200
    assert restarted.json()["meeting"]["status"] == "live"
    assert restarted.json()["meeting"]["ended_at"] is None
    assert restarted.json()["meeting"]["meeting_code"] == code
    assert restarted.json()["participant_id"] != first_host_id
    assert restarted.json()["meeting"]["last_started_at"] is not None
    dashboard = client.get("/api/meetings").json()
    assert any(meeting["meeting_code"] == code for meeting in dashboard["upcoming"])
    assert all(meeting["meeting_code"] != code for meeting in dashboard["recent"])


def test_future_scheduled_meeting_moves_to_recent_after_ending(client: TestClient):
    created = client.post(
        "/api/meetings",
        json={
            "title": "Future One-Time",
            "scheduled_at": (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat(),
        },
    ).json()
    code = created["meeting_code"]
    host = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Host", "host_token": created["host_token"]},
    ).json()
    ended = client.patch(
        f"/api/meetings/{code}/controls",
        headers={"X-Participant-Id": host["participant_id"]},
        json={"action": "end"},
    )
    assert ended.status_code == 200

    dashboard = client.get("/api/meetings").json()
    assert all(meeting["meeting_code"] != code for meeting in dashboard["upcoming"])
    recent_matches = [meeting for meeting in dashboard["recent"] if meeting["meeting_code"] == code]
    assert len(recent_matches) == 1
    assert recent_matches[0]["status"] == "ended"
    assert recent_matches[0]["can_restart"] is True


def test_instant_meeting_cannot_be_restarted_after_ending(client: TestClient):
    created = client.post("/api/meetings", json={"title": "Instant", "is_instant": True}).json()
    code = created["meeting_code"]
    token = created["host_token"]
    host = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Host", "host_token": token},
    ).json()
    ended = client.patch(
        f"/api/meetings/{code}/controls",
        headers={"X-Participant-Id": host["participant_id"]},
        json={"action": "end"},
    )
    assert ended.status_code == 200
    restarted = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Host", "host_token": token},
    )
    assert restarted.status_code == 410


def test_scheduled_and_recurring_meeting_ids_expire_after_their_windows(client: TestClient):
    now = datetime.now(timezone.utc)
    expired_scheduled = client.post(
        "/api/meetings",
        json={
            "title": "Expired one-time",
            "scheduled_at": (now - timedelta(days=31)).isoformat(),
        },
    ).json()
    assert client.get(f"/api/meetings/{expired_scheduled['meeting_code']}").status_code == 410
    scheduled_attempt = client.post(
        f"/api/meetings/{expired_scheduled['meeting_code']}/join",
        json={"display_name": "Host", "host_token": expired_scheduled["host_token"]},
    )
    assert scheduled_attempt.status_code == 410

    expired_recurring = client.post(
        "/api/meetings",
        json={
            "title": "Expired series",
            "scheduled_at": (now - timedelta(days=366)).isoformat(),
            "recurrence": "weekly",
            "recurrence_count": 1,
        },
    ).json()
    assert client.get(f"/api/meetings/{expired_recurring['meeting_code']}").status_code == 410
    recurring_attempt = client.post(
        f"/api/meetings/{expired_recurring['meeting_code']}/join",
        json={"display_name": "Host", "host_token": expired_recurring["host_token"]},
    )
    assert recurring_attempt.status_code == 410


def test_recurring_meeting_uses_one_id_and_lists_each_occurrence(client: TestClient):
    first_start = datetime.now(timezone.utc) + timedelta(days=2)
    created = client.post(
        "/api/meetings",
        json={
            "title": "Weekly planning",
            "scheduled_at": first_start.isoformat(),
            "timezone_name": "UTC",
            "recurrence": "weekly",
            "recurrence_count": 4,
        },
    )
    assert created.status_code == 201
    series = created.json()
    dashboard = client.get("/api/meetings").json()
    occurrences = [
        meeting for meeting in dashboard["upcoming"]
        if meeting["meeting_code"] == series["meeting_code"]
    ]
    assert len(occurrences) == 4
    assert len({meeting["id"] for meeting in occurrences}) == 4
    assert {meeting["meeting_code"] for meeting in occurrences} == {series["meeting_code"]}


def test_host_can_edit_full_settings_for_the_same_recurring_series(client: TestClient):
    created = client.post(
        "/api/meetings",
        json={
            "title": "Planning",
            "scheduled_at": (datetime.now(timezone.utc) + timedelta(days=2)).isoformat(),
            "timezone_name": "UTC",
            "recurrence": "weekly",
            "recurrence_count": 3,
        },
    ).json()
    code = created["meeting_code"]
    token = created["host_token"]
    changes = {
        "title": "Updated planning",
        "description": "Updated agenda",
        "scheduled_at": (datetime.now(timezone.utc) + timedelta(days=3)).isoformat(),
        "duration_minutes": 60,
        "timezone_name": "UTC",
        "recurrence": "weekly",
        "recurrence_count": 5,
        "invitees": "Alex, Guest",
        "passcode": "123456",
        "waiting_room": True,
        "host_video": False,
        "participant_video": False,
        "audio_type": "computer",
        "join_before_host_minutes": 10,
        "mute_on_entry": True,
        "record_locally": True,
    }
    updated = client.put(f"/api/meetings/{code}", json=changes)
    assert updated.status_code == 200
    data = updated.json()
    assert data["meeting_code"] == code
    assert data["title"] == "Updated planning"
    assert data["description"] == "Updated agenda"
    assert data["recurrence_count"] == 5
    assert data["waiting_room"] is True
    assert data["host_video"] is False
    assert data["participant_video"] is False
    assert data["join_before_host_minutes"] == 10
    assert data["mute_on_entry"] is True
    assert data["record_locally"] is True
    dashboard = client.get("/api/meetings").json()
    occurrences = [meeting for meeting in dashboard["upcoming"] if meeting["meeting_code"] == code]
    assert len(occurrences) == 5


def test_signed_up_account_meeting_rejects_cookie_less_edit_while_default_user_can_edit_seeded(
    client: TestClient,
):
    signup = client.post(
        "/api/auth/signup",
        json={
            "name": "Signed Up Host",
            "email": "signedup.host@example.com",
            "password": "Safe-Password123!",
            "password_confirm": "Safe-Password123!",
        },
    )
    assert signup.status_code == 201
    created = client.post(
        "/api/meetings",
        json={"title": "Private Host Meeting", "is_instant": False, "duration_minutes": 30},
    )
    assert created.status_code == 201
    private_code = created.json()["meeting_code"]

    client.cookies.clear()
    unauthenticated = client.put(
        f"/api/meetings/{private_code}",
        json={"title": "Unauthorized Edit"},
    )
    assert unauthenticated.status_code == 401

    assert client.post("/api/auth/default").status_code == 200
    forbidden = client.put(
        f"/api/meetings/{private_code}",
        json={"title": "Unauthorized Edit"},
    )
    assert forbidden.status_code == 403

    dashboard = client.get("/api/meetings").json()
    seeded_code = dashboard["upcoming"][0]["meeting_code"]
    default_edit = client.put(
        f"/api/meetings/{seeded_code}",
        json={
            "title": "Default User Edited Seeded",
            "scheduled_at": (datetime.now(timezone.utc) + timedelta(days=2)).isoformat(),
        },
    )
    assert default_edit.status_code == 200
    assert default_edit.json()["title"] == "Default User Edited Seeded"


def test_session_owner_can_edit_scheduled_meeting_without_host_token(client: TestClient):
    auth = client.post("/api/auth/default")
    assert auth.status_code == 200

    meetings = client.get("/api/meetings").json()
    seeded_code = meetings["upcoming"][0]["meeting_code"]

    passcode_res = client.get(f"/api/meetings/{seeded_code}/passcode")
    assert passcode_res.status_code == 200

    new_start = (datetime.now(timezone.utc) + timedelta(days=4)).replace(microsecond=0)
    updated = client.put(
        f"/api/meetings/{seeded_code}",
        json={
            "title": "Edited Scheduled Sync",
            "description": "Updated agenda and timing",
            "scheduled_at": new_start.isoformat(),
            "duration_minutes": 45,
        },
    )
    assert updated.status_code == 200
    body = updated.json()
    assert body["title"] == "Edited Scheduled Sync"
    assert body["description"] == "Updated agenda and timing"
    assert body["duration_minutes"] == 45

    fetched = client.get(f"/api/meetings/{seeded_code}")
    assert fetched.status_code == 200
    persisted = fetched.json()["meeting"]
    assert persisted["title"] == "Edited Scheduled Sync"
    assert persisted["description"] == "Updated agenda and timing"
    assert persisted["duration_minutes"] == 45
    assert datetime.fromisoformat(persisted["scheduled_at"]) == new_start


def test_join_validation_and_host_starts_scheduled_meeting(client: TestClient):
    missing = client.post("/api/meetings/0000000000/join", json={"display_name": "Guest"})
    assert missing.status_code == 404
    assert missing.json() == {"detail": "Meeting not found or ended"}

    meetings = client.get("/api/meetings").json()
    ended_code = meetings["recent"][0]["meeting_code"]
    ended = client.post(f"/api/meetings/{ended_code}/join", json={"display_name": "Guest"})
    assert ended.status_code == 410
    assert ended.json() == {"detail": "Meeting not found or ended"}

    sched_code = meetings["upcoming"][0]["meeting_code"]
    joined = client.post(
        f"/api/meetings/{sched_code}/join",
        json={"display_name": "Alex Morgan", "is_host": True},
    )
    assert joined.status_code == 200
    body = joined.json()
    assert body["role"] == "host"
    assert body["meeting"]["status"] == "live"
    assert len(body["participants"]) == 1


def test_random_meeting_url_does_not_create_a_meeting(client: TestClient):
    code = "random-meeting-text"
    assert client.get(f"/api/meetings/{code}").status_code == 404
    joined = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Guest"},
    )
    assert joined.status_code == 404
    meetings = client.get("/api/meetings").json()
    assert all(meeting["meeting_code"] != code for meeting in meetings["upcoming"] + meetings["recent"])


def test_host_can_toggle_participant_mic_and_video(client: TestClient):
    code = client.post("/api/meetings", json={"title": "Room", "is_instant": True}).json()[
        "meeting_code"
    ]
    host_id = client.post(
        f"/api/meetings/{code}/join", json={"display_name": "Host", "is_host": True}
    ).json()["participant_id"]
    guest_id = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Guest", "is_host": False, "is_muted": False},
    ).json()["participant_id"]

    res = client.patch(
        f"/api/meetings/{code}/controls",
        headers={"X-Participant-Id": host_id},
        json={"action": "toggle_mute", "target_participant_id": guest_id},
    )
    assert res.status_code == 200
    assert res.json()["participant"]["is_muted"] is True

    # Host can toggle the participant's mic back on.
    res2 = client.patch(
        f"/api/meetings/{code}/controls",
        headers={"X-Participant-Id": host_id},
        json={"action": "toggle_mute", "target_participant_id": guest_id},
    )
    assert res2.status_code == 200
    assert res2.json()["participant"]["is_muted"] is False

    video_off = client.patch(
        f"/api/meetings/{code}/controls",
        headers={"X-Participant-Id": host_id},
        json={"action": "toggle_video", "target_participant_id": guest_id},
    )
    assert video_off.status_code == 200
    assert video_off.json()["participant"]["is_video_on"] is False

    video_on = client.patch(
        f"/api/meetings/{code}/controls",
        headers={"X-Participant-Id": host_id},
        json={"action": "toggle_video", "target_participant_id": guest_id},
    )
    assert video_on.status_code == 200
    assert video_on.json()["participant"]["is_video_on"] is True


def test_non_host_forbidden_controls_and_self_controls(client: TestClient):
    code = client.post("/api/meetings", json={"title": "Room", "is_instant": True}).json()[
        "meeting_code"
    ]
    host_id = client.post(
        f"/api/meetings/{code}/join", json={"display_name": "Host", "is_host": True}
    ).json()["participant_id"]
    guest_id = client.post(
        f"/api/meetings/{code}/join", json={"display_name": "Guest", "is_host": False}
    ).json()["participant_id"]

    for payload in [
        {"action": "toggle_mute", "target_participant_id": host_id},
        {"action": "mute_all"},
        {"action": "remove", "target_participant_id": host_id},
        {"action": "end"},
        {"action": "toggle_video", "target_participant_id": host_id},
    ]:
        res = client.patch(
            f"/api/meetings/{code}/controls",
            headers={"X-Participant-Id": guest_id},
            json=payload,
        )
        assert res.status_code == 403

    removed_ask_to_unmute = client.patch(
        f"/api/meetings/{code}/controls",
        headers={"X-Participant-Id": host_id},
        json={"action": "ask_unmute", "target_participant_id": guest_id},
    )
    assert removed_ask_to_unmute.status_code == 422

    # Self toggle_mute and toggle_video succeed for non-host
    mute_self = client.patch(
        f"/api/meetings/{code}/controls",
        headers={"X-Participant-Id": guest_id},
        json={"action": "toggle_mute"},
    )
    assert mute_self.status_code == 200
    assert mute_self.json()["participant"]["is_muted"] is True

    video_self = client.patch(
        f"/api/meetings/{code}/controls",
        headers={"X-Participant-Id": guest_id},
        json={"action": "toggle_video"},
    )
    assert video_self.status_code == 200
    assert video_self.json()["participant"]["is_video_on"] is False


def test_missing_participant_returns_404(client: TestClient):
    code = client.post("/api/meetings", json={"title": "Room", "is_instant": True}).json()[
        "meeting_code"
    ]
    no_header = client.patch(
        f"/api/meetings/{code}/controls", json={"action": "toggle_mute"}
    )
    assert no_header.status_code == 404

    unknown = client.patch(
        f"/api/meetings/{code}/controls",
        headers={"X-Participant-Id": "nonexistent-id"},
        json={"action": "toggle_mute"},
    )
    assert unknown.status_code == 404


def test_mute_all_and_remove_and_end(client: TestClient):
    code = client.post("/api/meetings", json={"title": "Room", "is_instant": True}).json()[
        "meeting_code"
    ]
    host_id = client.post(
        f"/api/meetings/{code}/join", json={"display_name": "Host", "is_host": True}
    ).json()["participant_id"]
    g1 = client.post(
        f"/api/meetings/{code}/join", json={"display_name": "G1", "is_muted": False}
    ).json()["participant_id"]
    g2 = client.post(
        f"/api/meetings/{code}/join", json={"display_name": "G2", "is_muted": False}
    ).json()["participant_id"]

    mute_all = client.patch(
        f"/api/meetings/{code}/controls",
        headers={"X-Participant-Id": host_id},
        json={"action": "mute_all"},
    )
    assert mute_all.status_code == 200
    assert mute_all.json()["muted_count"] == 2

    detail = client.get(f"/api/meetings/{code}").json()
    by_id = {p["id"]: p for p in detail["participants"]}
    assert by_id[host_id]["is_muted"] is False
    assert by_id[g1]["is_muted"] is True
    assert by_id[g2]["is_muted"] is True

    removed = client.patch(
        f"/api/meetings/{code}/controls",
        headers={"X-Participant-Id": host_id},
        json={"action": "remove", "target_participant_id": g1},
    )
    assert removed.status_code == 200
    detail_after_remove = client.get(f"/api/meetings/{code}").json()
    assert [p["id"] for p in detail_after_remove["participants"]] == [host_id, g2]

    ended = client.patch(
        f"/api/meetings/{code}/controls",
        headers={"X-Participant-Id": host_id},
        json={"action": "end"},
    )
    assert ended.status_code == 200
    assert client.get(f"/api/meetings/{code}").status_code == 410


def test_leave_and_auto_end_grace_timer(client: TestClient, monkeypatch):
    monkeypatch.setattr(settings, "AUTO_END_GRACE_SECONDS", 0.05)

    code = client.post("/api/meetings", json={"title": "Grace Room", "is_instant": True}).json()[
        "meeting_code"
    ]
    host_id = client.post(
        f"/api/meetings/{code}/join", json={"display_name": "Host", "is_host": True}
    ).json()["participant_id"]

    leave_res = client.post(
        f"/api/meetings/{code}/leave", headers={"X-Participant-Id": host_id}
    )
    assert leave_res.status_code == 200
    assert client.get(f"/api/meetings/{code}").json()["participants"] == []

    # Wait briefly for the 0.05s grace timer to fire inside the ASGI event loop
    time.sleep(0.15)
    assert client.get(f"/api/meetings/{code}").status_code == 410


def test_websocket_signaling_and_disconnect(client: TestClient):
    code = client.post("/api/meetings", json={"title": "WS Room", "is_instant": True}).json()[
        "meeting_code"
    ]
    p1_response = client.post(
        f"/api/meetings/{code}/join", json={"display_name": "Peer 1", "is_host": True}
    ).json()
    p2_response = client.post(
        f"/api/meetings/{code}/join", json={"display_name": "Peer 2"}
    ).json()
    p1 = p1_response["participant_id"]
    p2 = p2_response["participant_id"]

    with client.websocket_connect(
        f"/ws/meetings/{code}?participant_id={p1}",
        subprotocols=["zoom-participant", p1_response["participant_token"]],
    ) as ws1:
        assert ws1.receive_json() == {"type": "peers", "peers": []}

        with client.websocket_connect(
            f"/ws/meetings/{code}?participant_id={p2}",
            subprotocols=["zoom-participant", p2_response["participant_token"]],
        ) as ws2:
            assert ws2.receive_json() == {"type": "peers", "peers": [p1]}
            joined_msg = ws1.receive_json()
            assert joined_msg["type"] == "peer-joined"
            assert joined_msg["participant_id"] == p2

            ws1.send_json({"type": "offer", "target_id": p2, "sdp": "fake-sdp"})
            routed = ws2.receive_json()
            assert routed == {
                "type": "offer",
                "target_id": p2,
                "sdp": "fake-sdp",
                "from_id": p1,
            }

            muted = client.patch(
                f"/api/meetings/{code}/controls",
                headers={"X-Participant-Id": p1},
                json={"action": "toggle_mute", "target_participant_id": p2},
            )
            assert muted.status_code == 200
            assert ws2.receive_json() == {"type": "force-mute", "participant_id": p2}
            assert ws2.receive_json()["type"] == "participant-updated"

            unmuted = client.patch(
                f"/api/meetings/{code}/controls",
                headers={"X-Participant-Id": p1},
                json={"action": "toggle_mute", "target_participant_id": p2},
            )
            assert unmuted.status_code == 200
            assert ws2.receive_json() == {"type": "force-unmute", "participant_id": p2}
            assert ws2.receive_json()["type"] == "participant-updated"

            camera_off = client.patch(
                f"/api/meetings/{code}/controls",
                headers={"X-Participant-Id": p1},
                json={"action": "toggle_video", "target_participant_id": p2},
            )
            assert camera_off.status_code == 200
            assert ws2.receive_json() == {
                "type": "force-video-state",
                "participant_id": p2,
                "is_video_on": False,
            }
            assert ws2.receive_json()["type"] == "participant-updated"

            for _ in range(3):
                assert ws1.receive_json()["type"] == "participant-updated"

        # ws2 disconnected without /leave -> ws1 should receive peer-left
        left_msg = ws1.receive_json()
        while left_msg.get("type") == "ping":
            left_msg = ws1.receive_json()
        assert left_msg == {"type": "peer-left", "participant_id": p2, "display_name": "Peer 2"}


def test_join_returns_livekit_token_when_configured(client: TestClient, monkeypatch):
    import jwt

    test_url = "wss://example.livekit.cloud"
    test_key = "APIexampleKey123456"
    test_secret = "super-secret-livekit-key-at-least-32-bytes"
    monkeypatch.setattr(settings, "LIVEKIT_URL", test_url)
    monkeypatch.setattr(settings, "LIVEKIT_API_KEY", test_key)
    monkeypatch.setattr(settings, "LIVEKIT_API_SECRET", test_secret)

    code = client.post("/api/meetings", json={"title": "LiveKit Room", "is_instant": True}).json()[
        "meeting_code"
    ]
    res = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Alice Host", "is_host": True},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["livekit_url"] == test_url
    assert isinstance(body["livekit_token"], str)
    assert len(body["livekit_token"].split(".")) == 3

    claims = jwt.decode(body["livekit_token"], test_secret, algorithms=["HS256"])
    assert claims["iss"] == test_key
    assert claims["sub"] == body["participant_id"]
    assert claims["name"] == "Alice Host"
    assert claims["video"]["roomJoin"] is True
    assert claims["video"]["room"] == code
    assert claims["video"]["roomAdmin"] is True


def test_create_meeting_returns_host_token_and_grants_host_role(client: TestClient):
    created = client.post("/api/meetings", json={"title": "Token Room", "is_instant": True})
    assert created.status_code == 201
    created_data = created.json()
    code = created_data["meeting_code"]
    host_token = created_data.get("host_token")
    assert isinstance(host_token, str) and len(host_token) >= 20
    assert "host_secret" not in created_data

    # GET endpoints must never expose host_secret or host_token
    listed = client.get("/api/meetings").json()
    for m in listed["upcoming"] + listed["recent"]:
        assert "host_secret" not in m
        assert "host_token" not in m
    detail = client.get(f"/api/meetings/{code}").json()
    assert "host_secret" not in detail["meeting"]
    assert "host_token" not in detail["meeting"]

    # Joining with valid host_token grants host role even without is_host=True
    joined = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Creator", "host_token": host_token},
    )
    assert joined.status_code == 200
    assert joined.json()["role"] == "host"


def test_second_user_claiming_is_host_without_valid_token_is_downgraded(client: TestClient):
    created = client.post("/api/meetings", json={"title": "Protected Room", "is_instant": True}).json()
    code = created["meeting_code"]
    host_token = created["host_token"]

    first = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Real Host", "host_token": host_token},
    )
    assert first.status_code == 200
    assert first.json()["role"] == "host"

    # Second user spoofs is_host=True without a valid host_token -> downgraded to participant
    spoofed = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Spoofer", "is_host": True},
    )
    assert spoofed.status_code == 200
    assert spoofed.json()["role"] == "participant"

    # Second user with wrong host_token + is_host=True -> downgraded to participant
    wrong_token = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Wrong Token", "is_host": True, "host_token": "invalid-token"},
    )
    assert wrong_token.status_code == 200
    assert wrong_token.json()["role"] == "participant"


def test_participant_menu_controls_and_report_flow(client: TestClient):
    created = client.post(
        "/api/meetings", json={"title": "Participant controls", "is_instant": True}
    ).json()
    code = created["meeting_code"]
    host = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Host", "host_token": created["host_token"]},
    ).json()
    guest = client.post(
        f"/api/meetings/{code}/join", json={"display_name": "Guest"}
    ).json()
    host_id = host["participant_id"]
    guest_id = guest["participant_id"]
    headers = {"X-Participant-Id": host_id}

    renamed = client.patch(
        f"/api/meetings/{code}/controls",
        headers=headers,
        json={"action": "rename", "target_participant_id": guest_id, "display_name": "Renamed guest"},
    )
    assert renamed.status_code == 200
    assert renamed.json()["participant"]["display_name"] == "Renamed guest"

    multi_pin = client.patch(
        f"/api/meetings/{code}/controls",
        headers=headers,
        json={"action": "allow_multi_pin", "target_participant_id": guest_id},
    )
    assert multi_pin.status_code == 200
    assert multi_pin.json()["participant"]["allow_multi_pin"] is True

    report = client.post(
        f"/api/meetings/{code}/reports",
        headers=headers,
        json={"target_participant_id": guest_id, "reason": "other", "details": "Please review"},
    )
    assert report.status_code == 201
    assert report.json()["status"] == "reported"

    moved = client.patch(
        f"/api/meetings/{code}/controls",
        headers=headers,
        json={"action": "put_in_waiting_room", "target_participant_id": guest_id},
    )
    assert moved.status_code == 200
    waiting = client.get(f"/api/meetings/{code}/waiting-room", headers=headers).json()
    assert [participant["id"] for participant in waiting] == [guest_id]

    admitted = client.patch(
        f"/api/meetings/{code}/controls",
        headers=headers,
        json={"action": "admit", "target_participant_id": guest_id},
    )
    assert admitted.status_code == 200

    transferred = client.patch(
        f"/api/meetings/{code}/controls",
        headers=headers,
        json={"action": "make_host", "target_participant_id": guest_id},
    )
    assert transferred.status_code == 200
    old_host_action = client.patch(
        f"/api/meetings/{code}/controls", headers=headers, json={"action": "mute_all"}
    )
    assert old_host_action.status_code == 403
    new_host_waiting_room = client.get(
        f"/api/meetings/{code}/waiting-room",
        headers={"X-Participant-Id": guest_id},
    )
    assert new_host_waiting_room.status_code == 200


def test_default_user_host_assignment_and_restart_on_seeded_meeting(client: TestClient):
    seeded = client.get("/api/meetings").json()["upcoming"][0]
    code = seeded["meeting_code"]

    # Default user #1 starts the seeded scheduled meeting -> gets host role and meeting goes live
    first_host = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Default User 1", "is_host": True},
    )
    assert first_host.status_code == 200
    first_data = first_host.json()
    assert first_data["role"] == "host"
    assert first_data["meeting"]["status"] == "live"
    first_host_id = first_data["participant_id"]

    # Default user #2 joins the running meeting with is_host=True and no host_token -> downgraded to participant
    second_user = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Default User 2", "is_host": True},
    )
    assert second_user.status_code == 200
    assert second_user.json()["role"] == "participant"

    # Once Default user #1 ends the meeting, a default user can restart it and become host
    ended = client.patch(
        f"/api/meetings/{code}/controls",
        headers={"X-Participant-Id": first_host_id},
        json={"action": "end"},
    )
    assert ended.status_code == 200

    restarted = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Default User 1 Again", "is_host": True},
    )
    assert restarted.status_code == 200
    restarted_data = restarted.json()
    assert restarted_data["role"] == "host"
    assert restarted_data["meeting"]["status"] == "live"
    restarted_host_id = restarted_data["participant_id"]

    # Once the active host leaves without ending, another default user without host_token cannot claim host
    left = client.post(
        f"/api/meetings/{code}/leave",
        headers={"X-Participant-Id": restarted_host_id},
        json={"participant_id": restarted_host_id},
    )
    assert left.status_code == 200

    next_user = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Default User 3", "is_host": True},
    )
    assert next_user.status_code == 200
    assert next_user.json()["role"] == "participant"
    assert next_user.json()["host_token"] is None


def test_host_rejoins_live_meeting_after_leaving_while_participant_remains(client: TestClient):
    seeded = client.get("/api/meetings").json()["upcoming"][0]
    code = seeded["meeting_code"]

    # 1. Default user #1 starts a seeded scheduled meeting -> gets role == "host" and host_token
    first_host = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Host User 1", "is_host": True},
    )
    assert first_host.status_code == 200
    host_data = first_host.json()
    assert host_data["role"] == "host"
    assert host_data["host_token"]
    assert host_data["meeting"]["status"] == "live"
    host_id = host_data["participant_id"]
    host_token = host_data["host_token"]

    # 2. Default user #2 joins -> gets role == "participant" and host_token is None
    second_user = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Participant User 2", "is_host": True},
    )
    assert second_user.status_code == 200
    second_data = second_user.json()
    assert second_data["role"] == "participant"
    assert second_data["host_token"] is None

    # 3. Host #1 leaves via POST /leave while Default user #2 stays (meeting.status == "live")
    left = client.post(
        f"/api/meetings/{code}/leave",
        headers={"X-Participant-Id": host_id},
        json={"participant_id": host_id},
    )
    assert left.status_code == 200
    meeting_state = client.get(f"/api/meetings/{code}")
    assert meeting_state.status_code == 200
    assert meeting_state.json()["meeting"]["status"] == "live"

    # 4. Default user #3 trying to join with is_host=True (without host_token) while Host #1 is away gets participant
    third_user = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Opportunist User 3", "is_host": True},
    )
    assert third_user.status_code == 200
    third_data = third_user.json()
    assert third_data["role"] == "participant"
    assert third_data["host_token"] is None

    # 5. Host #1 rejoins with host_token -> gets role == "host" again
    rejoined_host = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Host User 1", "is_host": True, "host_token": host_token},
    )
    assert rejoined_host.status_code == 200
    rejoined_data = rejoined_host.json()
    assert rejoined_data["role"] == "host"
    assert rejoined_data["host_token"] == host_token


def test_put_in_waiting_room_enables_waiting_room_and_broadcasts_settings(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
):
    created = client.post(
        "/api/meetings",
        json={"title": "Auto Waiting Room", "is_instant": True, "waiting_room": False},
    ).json()
    code = created["meeting_code"]
    assert created["waiting_room"] is False

    host = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Host", "host_token": created["host_token"]},
    ).json()
    guest = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Guest"},
    ).json()

    broadcasts: list[tuple[str, dict, str | None]] = []
    original_broadcast = ws_manager.broadcast

    async def spy_broadcast(room_code: str, message: dict, exclude_id: str | None = None):
        broadcasts.append((room_code, message, exclude_id))
        await original_broadcast(room_code, message, exclude_id=exclude_id)

    monkeypatch.setattr(ws_manager, "broadcast", spy_broadcast)

    moved = client.patch(
        f"/api/meetings/{code}/controls",
        headers={"X-Participant-Id": host["participant_id"]},
        json={"action": "put_in_waiting_room", "target_participant_id": guest["participant_id"]},
    )
    assert moved.status_code == 200
    assert moved.json() == {"status": "waiting", "participant_id": guest["participant_id"]}

    meeting_state = client.get(f"/api/meetings/{code}")
    assert meeting_state.status_code == 200
    assert meeting_state.json()["meeting"]["waiting_room"] is True

    settings_updates = [
        msg
        for room_code, msg, _ in broadcasts
        if room_code == code and msg.get("type") == "meeting-settings-updated"
    ]
    assert len(settings_updates) == 1
    assert settings_updates[0]["waiting_room"] is True
