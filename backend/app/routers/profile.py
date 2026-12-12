from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.user import User
from app.services.meeting_service import get_or_create_default_host

router = APIRouter(prefix="/api/profile", tags=["profile"])


class ProfileUpdate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)

    @field_validator("name")
    @classmethod
    def trim_name(cls, value: str) -> str:
        name = value.strip()
        if not name:
            raise ValueError("Name cannot be blank")
        return name


class ProfileOut(BaseModel):
    name: str
    email: str

    model_config = ConfigDict(from_attributes=True)


@router.get("", response_model=ProfileOut)
def get_profile(db: Session = Depends(get_db)) -> User:
    return get_or_create_default_host(db)


@router.put("", response_model=ProfileOut)
def update_profile(payload: ProfileUpdate, db: Session = Depends(get_db)) -> User:
    host = get_or_create_default_host(db)
    host.name = payload.name
    try:
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail="Unable to update profile name") from exc
    db.refresh(host)
    return host
