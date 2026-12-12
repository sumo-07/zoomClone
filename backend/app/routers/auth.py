import re
import unicodedata
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.auth import (
    COOKIE_NAME,
    allow_login_attempt,
    clear_login_failures,
    clear_session_cookie,
    get_current_identity,
    hash_password,
    record_login_failure,
    set_session_cookie,
    verify_password,
)
from app.core.database import get_db
from app.models.user import User
from app.services.meeting_service import get_or_create_default_host

router = APIRouter(prefix="/api/auth", tags=["auth"])
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
COMMON_PASSWORDS = {"password123", "12345678", "qwerty123"}
DEFAULT_EMAIL = "alex.morgan@zoom.local"


class AccountCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=100)
    email: str = Field(min_length=1, max_length=512)
    password: str = Field(min_length=1, max_length=256)
    password_confirm: str = Field(min_length=1, max_length=256)

    @model_validator(mode="before")
    @classmethod
    def check_fields(cls, raw: object) -> object:
        if not isinstance(raw, dict):
            return raw
        errors: dict[str, str] = {}
        name = raw.get("name")
        if not isinstance(name, str):
            errors["name"] = "Full name is required"
        else:
            name = " ".join(name.split())
            if not 2 <= len(name) <= 50:
                errors["name"] = "Name must be 2–50 characters"
            elif not all(ch.isalpha() or ch in " -'’" for ch in name):
                errors["name"] = "Use letters, spaces, hyphens, and apostrophes only"
        email = raw.get("email")
        if not isinstance(email, str) or not email.strip():
            errors["email"] = "Email is required"
        else:
            email = email.strip().lower()
            if len(email) > 254 or not EMAIL_RE.fullmatch(email):
                errors["email"] = "Enter a valid email address (maximum 254 characters)"
            elif email == DEFAULT_EMAIL:
                errors["email"] = "This email address is reserved"
        password = raw.get("password")
        confirmation = raw.get("password_confirm")
        if not isinstance(password, str) or not password:
            errors["password"] = "Password is required"
        else:
            if not 8 <= len(password) <= 64:
                errors["password"] = "Password must be 8–64 characters"
            elif password != password.strip():
                errors["password"] = "Password cannot start or end with spaces"
            elif not any(unicodedata.category(ch) == "Ll" for ch in password):
                errors["password"] = "Add a lowercase letter"
            elif not any(unicodedata.category(ch) == "Lu" for ch in password):
                errors["password"] = "Add an uppercase letter"
            elif not any(unicodedata.category(ch) == "Nd" for ch in password):
                errors["password"] = "Add a number"
            elif not any(unicodedata.category(ch)[0] in {"P", "S"} for ch in password):
                errors["password"] = "Add a special character"
            elif password.lower() in COMMON_PASSWORDS:
                errors["password"] = "Choose a less common password"
            elif isinstance(email, str) and email.partition("@")[0] in password.lower():
                errors["password"] = "Password cannot contain the email name"
        if not isinstance(confirmation, str) or confirmation != password:
            errors["password_confirm"] = "Passwords do not match"
        if errors:
            raise ValueError(errors)
        normalized = dict(raw)
        normalized["name"] = name
        normalized["email"] = email
        return normalized


class Credentials(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(min_length=1, max_length=512)
    password: str = Field(min_length=1, max_length=128)

    @model_validator(mode="before")
    @classmethod
    def validate_email(cls, raw: object) -> object:
        if isinstance(raw, dict):
            email = raw.get("email")
            if not isinstance(email, str) or not EMAIL_RE.fullmatch(email.strip()):
                raise ValueError({"email": "Enter a valid email address"})
            normalized = dict(raw)
            normalized["email"] = email.strip().lower()
            return normalized
        return raw


class AccountOut(BaseModel):
    id: str
    name: str
    email: str
    is_default: bool = False
    model_config = ConfigDict(from_attributes=True)


def _ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


@router.post("/signup", response_model=AccountOut, status_code=201)
def signup(payload: AccountCreate, response: Response, db: Session = Depends(get_db)) -> AccountOut:
    email = payload.email.lower()
    if email == DEFAULT_EMAIL or db.query(User).filter(func.lower(User.email) == email).first():
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    user = User(name=payload.name, email=email, password_hash=hash_password(payload.password))
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="An account with this email already exists") from None
    db.refresh(user)
    set_session_cookie(response, user.id, "account")
    return AccountOut.model_validate(user)


@router.post("/login", response_model=AccountOut)
def login(payload: Credentials, request: Request, response: Response, db: Session = Depends(get_db)) -> AccountOut:
    email, ip = payload.email, _ip(request)
    if not allow_login_attempt(email, ip):
        raise HTTPException(status_code=429, detail="Too many attempts. Try again later.")
    user = db.query(User).filter(func.lower(User.email) == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        record_login_failure(email, ip)
        raise HTTPException(status_code=401, detail="Invalid email or password")
    clear_login_failures(email, ip)
    set_session_cookie(response, user.id, "account")
    return AccountOut.model_validate(user)


@router.get("/me", response_model=AccountOut)
def current_account(
    identity: tuple[User, str] = Depends(get_current_identity),
    zoom_session: str | None = Cookie(default=None, alias=COOKIE_NAME),
) -> AccountOut:
    if not zoom_session:
        raise HTTPException(status_code=401, detail="Authentication required")
    user, kind = identity
    return AccountOut.model_validate(user).model_copy(update={"is_default": kind == "default"})


@router.post("/default", response_model=AccountOut)
def continue_as_default(response: Response, db: Session = Depends(get_db)) -> AccountOut:
    user = get_or_create_default_host(db)
    set_session_cookie(response, user.id, "default")
    return AccountOut.model_validate(user).model_copy(update={"is_default": True})


@router.post("/logout")
def logout(response: Response) -> dict[str, bool]:
    clear_session_cookie(response)
    return {"ok": True}
