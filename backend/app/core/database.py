from collections.abc import Generator

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import settings

connect_args = {"check_same_thread": False} if settings.DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(settings.DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def ensure_schema_migrations(target_engine: Engine | None = None) -> None:
    """Safely add missing columns to existing SQLite tables without dropping data."""
    eng = target_engine or engine
    if eng.dialect.name != "sqlite":
        return
    with eng.begin() as conn:
        cols = [row[1] for row in conn.exec_driver_sql("PRAGMA table_info(meetings)").fetchall()]
        if cols and "host_secret" not in cols:
            conn.exec_driver_sql("ALTER TABLE meetings ADD COLUMN host_secret VARCHAR(64)")


def get_db() -> Generator[Session, None, None]:
    """Yield a database session per request and close it cleanly."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
