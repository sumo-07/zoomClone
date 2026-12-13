import base64
import json
import time

import jwt
import pytest
from sqlalchemy.exc import IntegrityError

from app.core import database
from app.core.config import settings
from app.models.user import User
from app.services.seed_service import seed_database
from tests.test_meetings import client  # shared isolated database fixture


def signup(client, email="person@example.com", name="Pat Example", password="Safe-pass123!", confirm=None):
    return client.post("/api/auth/signup", json={
        "name": name,
        "email": email,
        "password": password,
        "password_confirm": confirm if confirm is not None else password,
    })


def test_signup_login_cookie_logout_and_token_not_in_body(client):
    response = signup(client)
    assert response.status_code == 201
    assert "token" not in response.text.lower()
    assert "password_hash" not in response.text
    cookie = response.headers["set-cookie"]
    assert "HttpOnly" in cookie and "SameSite=lax" in cookie and "Max-Age=604800" in cookie
    token = client.cookies.get("zoom_session")
    claims = jwt.decode(token, settings.AUTH_SECRET, algorithms=["HS256"], options={"require": ["sub", "iat", "exp"]})
    assert claims["kind"] == "account"
    assert claims["exp"] - claims["iat"] == 7 * 24 * 60 * 60
    logged_out = client.post("/api/auth/logout")
    assert "Max-Age=0" in logged_out.headers["set-cookie"]
    client.cookies.clear()
    login = client.post("/api/auth/login", json={"email": "PERSON@example.com", "password": "Safe-pass123!"})
    assert login.status_code == 200


def test_signup_normalizes_identity_and_stores_a_salted_hash(client):
    response = signup(client, email="  PERSON@EXAMPLE.COM  ", name="  Pat   Example  ")
    assert response.status_code == 201
    assert response.json()["name"] == "Pat Example"
    assert response.json()["email"] == "person@example.com"
    assert "Safe-pass123!" not in response.text and "password_hash" not in response.text
    db = database.SessionLocal()
    try:
        user = db.query(User).filter(User.email == "person@example.com").one()
        assert user.password_hash is not None
        assert user.password_hash != "Safe-pass123!"
        assert ":" in user.password_hash
    finally:
        db.close()


def test_migration_and_seed_are_idempotent(client):
    database.ensure_schema_migrations(database.engine)
    database.ensure_schema_migrations(database.engine)
    db = database.SessionLocal()
    try:
        original_count = db.query(User).count()
        seed_database(db)
        seed_database(db)
        assert db.query(User).count() == original_count
        assert db.query(User).filter(User.email == "alex.morgan@zoom.local").count() == 1
    finally:
        db.close()


def test_auth_rejects_oversized_and_malformed_payloads(client):
    oversized = client.post(
        "/api/auth/signup",
        content=b"{" + b" " * 65_536 + b"}",
        headers={"Content-Type": "application/json"},
    )
    assert oversized.status_code == 413
    malformed = client.post(
        "/api/auth/login",
        content="not-json",
        headers={"Content-Type": "application/json"},
    )
    assert malformed.status_code == 422
    assert isinstance(malformed.json().get("errors"), dict)


@pytest.mark.parametrize(("data", "field"), [
    ({"name": "P", "email": "person@example.com", "password": "Safe-pass123!", "password_confirm": "Safe-pass123!"}, "name"),
    ({"name": "Valid Name", "email": "bad", "password": "Safe-pass123!", "password_confirm": "Safe-pass123!"}, "email"),
    ({"name": "Valid Name", "email": "person@example.com", "password": "password123", "password_confirm": "password123"}, "password"),
    ({"name": "Valid Name", "email": "person@example.com", "password": "short1", "password_confirm": "short1"}, "password"),
    ({"name": "Valid Name", "email": "person@example.com", "password": "letters-only", "password_confirm": "letters-only"}, "password"),
    ({"name": "Valid Name", "email": "person@example.com", "password": "person@example.com1", "password_confirm": "person@example.com1"}, "password"),
    ({"name": "Valid Name", "email": "person@example.com", "password": "Safe-pass123!", "password_confirm": "Wrong-pass123!"}, "password_confirm"),
    ({"name": "Valid Name", "email": "person@example.com", "password": "safe-pass123!", "password_confirm": "safe-pass123!"}, "password"),
    ({"name": "Valid Name", "email": "person@example.com", "password": "SafePass123", "password_confirm": "SafePass123"}, "password"),
])
def test_signup_validation_shape(client, data, field):
    response = client.post("/api/auth/signup", json=data)
    assert response.status_code == 422
    assert field in response.json()["errors"]


def test_duplicate_case_and_reserved_email(client):
    assert signup(client).status_code == 201
    duplicate = signup(client, email="PERSON@EXAMPLE.COM")
    assert duplicate.status_code == 409
    assert duplicate.json()["detail"] == "An account with this email already exists"
    reserved = signup(client, email="Alex.Morgan@Zoom.Local")
    assert reserved.status_code == 422
    assert "email" in reserved.json()["errors"]


def test_login_errors_are_generic_and_rate_limited(client):
    signup(client, email="known@example.com")
    client.post("/api/auth/logout")
    wrong = client.post("/api/auth/login", json={"email": "known@example.com", "password": "wrong"})
    unknown = client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "wrong"})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json() == {"detail": "Invalid email or password"}
    for _ in range(4):
        client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "wrong"})
    limited = client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "wrong"})
    assert limited.status_code == 429
    assert limited.json()["detail"] == "Too many attempts. Try again later."


@pytest.mark.parametrize("token", [
    "broken.token.value",
    jwt.encode({"sub": "x", "iat": int(time.time()), "exp": int(time.time()) - 1, "kind": "account"}, settings.AUTH_SECRET, algorithm="HS256"),
    jwt.encode({"sub": "x", "iat": int(time.time()), "exp": int(time.time()) + 60, "kind": "account"}, "wrong-secret" * 4, algorithm="HS256"),
    jwt.encode({"sub": "x", "iat": int(time.time()), "exp": int(time.time()) + 60, "kind": "account"}, "", algorithm="none"),
    jwt.encode({"sub": "x", "kind": "account"}, settings.AUTH_SECRET, algorithm="HS256"),
    jwt.encode({"iat": int(time.time()), "exp": int(time.time()) + 60, "kind": "account"}, settings.AUTH_SECRET, algorithm="HS256"),
])
def test_invalid_jwt_is_unauthenticated(client, token):
    client.cookies.set("zoom_session", token)
    assert client.get("/api/auth/me").status_code == 401


def test_default_identity_uses_seven_day_jwt(client):
    result = client.post("/api/auth/default")
    assert result.status_code == 200 and result.json()["is_default"] is True
    token = client.cookies.get("zoom_session")
    claims = jwt.decode(token, settings.AUTH_SECRET, algorithms=["HS256"])
    assert claims["kind"] == "default"


def test_current_account_requires_a_session_cookie(client):
    client.cookies.clear()
    assert client.get("/api/auth/me").status_code == 401
    client.post("/api/auth/default")
    current = client.get("/api/auth/me")
    assert current.status_code == 200
    assert current.json()["is_default"] is True


def test_protected_routes_require_session_cookie_when_unauthenticated(client):
    created = client.post("/api/meetings", json={"title": "Cookie Check", "scheduled_at": "2030-01-01T12:00:00Z"})
    assert created.status_code == 201
    code = created.json()["meeting_code"]
    host_token = created.json()["host_token"]

    client.cookies.clear()
    assert client.get("/api/meetings").status_code == 401
    assert client.post("/api/meetings", json={"title": "No Auth", "is_instant": True}).status_code == 401
    assert client.get("/api/profile").status_code == 401
    assert client.put("/api/profile", json={"name": "No Auth"}).status_code == 401
    assert client.put(f"/api/meetings/{code}", json={"title": "No Auth", "scheduled_at": "2030-01-02T12:00:00Z"}).status_code == 401
    assert client.get(f"/api/meetings/{code}/passcode").status_code == 401
    assert client.delete(f"/api/meetings/{code}").status_code == 401
    assert client.get(f"/api/meetings/{code}/chat").status_code == 401

    headers = {"X-Host-Token": host_token}
    assert client.get(f"/api/meetings/{code}/passcode", headers=headers).status_code == 200
    assert client.put(
        f"/api/meetings/{code}",
        json={"title": "Host Token Edit", "scheduled_at": "2030-01-02T12:00:00Z"},
        headers=headers,
    ).status_code == 200
    assert client.delete(f"/api/meetings/{code}", headers=headers).status_code == 204


def test_database_enforces_case_insensitive_email_uniqueness(client):
    assert signup(client).status_code == 201
    db = database.SessionLocal()
    try:
        db.add(User(name="Case Variant", email="PERSON@EXAMPLE.COM", password_hash="hash"))
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
    finally:
        db.close()


def test_deleted_account_token_does_not_fall_back_to_default(client):
    result = signup(client)
    assert result.status_code == 201
    db = database.SessionLocal()
    try:
        user = db.query(User).filter(User.email == "person@example.com").one()
        db.delete(user)
        db.commit()
    finally:
        db.close()
    assert client.get("/api/auth/me").status_code == 401


def test_account_can_edit_and_delete_own_scheduled_meeting(client):
    assert signup(client).status_code == 201
    meeting = client.post("/api/meetings", json={"title": "My event", "scheduled_at": "2030-01-01T12:00:00Z"}).json()
    code = meeting["meeting_code"]
    headers = {"X-Host-Token": meeting["host_token"]}
    updated = client.put(f"/api/meetings/{code}", json={"title": "Edited event", "scheduled_at": "2030-01-02T12:00:00Z"}, headers=headers)
    assert updated.status_code == 200
    deleted = client.delete(f"/api/meetings/{code}", headers=headers)
    assert deleted.status_code == 204


def test_secure_cookie_is_enabled_in_production(client, monkeypatch):
    monkeypatch.setattr(settings, "PRODUCTION", True)
    response = signup(client)
    assert response.status_code == 201
    assert "Secure" in response.headers["set-cookie"]


def test_auth_secret_must_be_private_and_long_in_production(monkeypatch):
    monkeypatch.setattr(settings, "PRODUCTION", True)
    monkeypatch.setattr(settings, "AUTH_SECRET", "short")
    with pytest.raises(RuntimeError):
        settings.validate_auth_config()
