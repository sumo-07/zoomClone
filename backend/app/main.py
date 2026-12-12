from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import app.models  # noqa: F401 - ensure SQLAlchemy models are registered before create_all
from app.core import database
from app.core.config import settings
from app.routers import health, meetings, profile, ws
from app.services.seed_service import seed_database


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    """Create tables and seed initial demo data on startup."""
    database.Base.metadata.create_all(bind=database.engine)
    database.ensure_schema_migrations(database.engine)
    db = database.SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield


app = FastAPI(title="Zoom Clone API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(meetings.router)
app.include_router(profile.router)
app.include_router(ws.router)
