import ast
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

import app.models  # noqa: F401 - ensure SQLAlchemy models are registered before create_all
from app.core import database
from app.core.config import settings
from app.routers import auth, chat, health, meetings, profile, ws
from app.services.seed_service import seed_database


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    """Create tables and seed initial demo data on startup."""
    settings.validate_auth_config()
    database.Base.metadata.create_all(bind=database.engine)
    database.ensure_schema_migrations(database.engine)
    db = database.SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield


app = FastAPI(title="Zoom Clone API", version="1.0.0", lifespan=lifespan, max_body_size=65_536)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    errors: dict[str, str] = {}
    for error in exc.errors():
        field = str(error["loc"][-1])
        message = str(error["msg"]).removeprefix("Value error, ")
        if field in {"body", "__root__"} and "{" in message:
            try:
                parsed = ast.literal_eval(message)
                if isinstance(parsed, dict):
                    errors.update({str(key): str(value) for key, value in parsed.items()})
                    continue
            except (ValueError, SyntaxError):
                pass
        errors.setdefault(field, message)
    return JSONResponse(status_code=422, content={"errors": errors})

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(meetings.router)
app.include_router(chat.router)
app.include_router(profile.router)
app.include_router(ws.router)
