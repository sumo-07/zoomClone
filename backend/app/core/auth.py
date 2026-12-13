import hashlib
import hmac
import secrets
import threading
import time
from collections import defaultdict, deque

import jwt
from fastapi import Cookie, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.models.user import User
from app.services.meeting_service import get_or_create_default_host

COOKIE_NAME = "zoom_session"
SESSION_SECONDS = 7 * 24 * 60 * 60
PASSWORD_ITERATIONS = 600_000
_attempts: dict[tuple[str, str], deque[float]] = defaultdict(deque)
_attempt_lock = threading.Lock()


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, PASSWORD_ITERATIONS)
    return f"{salt.hex()}:{digest.hex()}"


def verify_password(password: str, encoded: str | None) -> bool:
    if not encoded or ":" not in encoded:
        return False
    try:
        salt_hex, digest_hex = encoded.split(":", 1)
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(digest_hex)
    except ValueError:
        return False
    actual = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, PASSWORD_ITERATIONS)
    return hmac.compare_digest(actual, expected)


def create_session(user_id: str, kind: str) -> str:
    now = int(time.time())
    return jwt.encode(
        {"sub": user_id, "iat": now, "exp": now + SESSION_SECONDS, "kind": kind},
        settings.AUTH_SECRET,
        algorithm="HS256",
    )


def set_session_cookie(response: Response, user_id: str, kind: str) -> None:
    response.set_cookie(
        COOKIE_NAME,
        create_session(user_id, kind),
        httponly=True,
        secure=settings.PRODUCTION,
        samesite="lax",
        max_age=SESSION_SECONDS,
        path="/",
    )


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(COOKIE_NAME, path="/", httponly=True, secure=settings.PRODUCTION, samesite="lax")


def allow_login_attempt(email: str, ip: str) -> bool:
    now = time.monotonic()
    key = (email.lower(), ip)
    with _attempt_lock:
        attempts = _attempts[key]
        while attempts and now - attempts[0] >= 900:
            attempts.popleft()
        return len(attempts) < 5


def record_login_failure(email: str, ip: str) -> None:
    with _attempt_lock:
        _attempts[(email.lower(), ip)].append(time.monotonic())


def clear_login_failures(email: str, ip: str) -> None:
    with _attempt_lock:
        _attempts.pop((email.lower(), ip), None)


def get_current_identity(
    db: Session = Depends(get_db), zoom_session: str | None = Cookie(default=None, alias=COOKIE_NAME)
) -> tuple[User, str]:
    if not zoom_session:
        # Compatibility: callers without a cookie continue as the shared default user.
        return get_or_create_default_host(db), "default"
    try:
        data = jwt.decode(zoom_session, settings.AUTH_SECRET, algorithms=["HS256"], options={"require": ["exp", "sub"]})
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Authentication required") from None
    kind = data.get("kind")
    if kind not in {"account", "default"} or not isinstance(data.get("sub"), str):
        raise HTTPException(status_code=401, detail="Authentication required")
    user = db.get(User, data["sub"])
    if user is None or (kind == "account" and not user.password_hash):
        raise HTTPException(status_code=401, detail="Authentication required")
    if kind == "default" and user.email.lower() != "alex.morgan@zoom.local":
        raise HTTPException(status_code=401, detail="Authentication required")
    return user, kind


def get_current_user(identity: tuple[User, str] = Depends(get_current_identity)) -> User:
    return identity[0]


def require_current_identity(
    zoom_session: str | None = Cookie(default=None, alias=COOKIE_NAME),
    db: Session = Depends(get_db),
) -> tuple[User, str]:
    if not zoom_session:
        raise HTTPException(status_code=401, detail="Authentication required")
    return get_current_identity(db=db, zoom_session=zoom_session)


def require_current_user(identity: tuple[User, str] = Depends(require_current_identity)) -> User:
    return identity[0]
