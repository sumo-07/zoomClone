from collections.abc import Generator

from sqlalchemy import Engine, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import settings

is_sqlite = settings.DATABASE_URL.startswith("sqlite") and "libsql" not in settings.DATABASE_URL.lower()
connect_args = {"check_same_thread": False} if is_sqlite else {}

engine = create_engine(settings.DATABASE_URL, connect_args=connect_args)

if is_sqlite:
    @event.listens_for(engine, "connect")
    def _configure_sqlite_pragmas(dbapi_connection, _connection_record) -> None:
        cursor = dbapi_connection.cursor()
        try:
            cursor.execute("PRAGMA journal_mode=WAL;")
            cursor.execute("PRAGMA synchronous=NORMAL;")
            cursor.execute("PRAGMA busy_timeout=5000;")
            cursor.execute("PRAGMA cache_size=-16000;")
            cursor.execute("PRAGMA temp_store=MEMORY;")
        finally:
            cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def ensure_schema_migrations(target_engine: Engine | None = None) -> None:
    """Safely add missing columns to existing SQLite tables without dropping data."""
    eng = target_engine or engine
    if eng.dialect.name != "sqlite":
        return
    with eng.begin() as conn:
        user_cols = [row[1] for row in conn.exec_driver_sql("PRAGMA table_info(users)").fetchall()]
        if user_cols and "password_hash" not in user_cols:
            conn.exec_driver_sql("ALTER TABLE users ADD COLUMN password_hash VARCHAR(256)")
        if user_cols:
            conn.exec_driver_sql(
                "CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_lower ON users(lower(email))"
            )
        cols = [row[1] for row in conn.exec_driver_sql("PRAGMA table_info(meetings)").fetchall()]
        migrations = {
            "host_secret": "VARCHAR(64)",
            "timezone_name": "VARCHAR(64) NOT NULL DEFAULT 'UTC'",
            "recurrence": "VARCHAR(16) NOT NULL DEFAULT 'never'",
            "recurrence_count": "INTEGER NOT NULL DEFAULT 1",
            "series_id": "VARCHAR(36)",
            "invitees": "TEXT",
            "passcode": "VARCHAR(32)",
            "waiting_room": "BOOLEAN NOT NULL DEFAULT 0",
            "is_locked": "BOOLEAN NOT NULL DEFAULT 0",
            "participants_can_unmute": "BOOLEAN NOT NULL DEFAULT 1",
            "participants_can_start_video": "BOOLEAN NOT NULL DEFAULT 1",
            "participants_can_chat": "BOOLEAN NOT NULL DEFAULT 1",
            "participants_can_rename_self": "BOOLEAN NOT NULL DEFAULT 1",
            "host_video": "BOOLEAN NOT NULL DEFAULT 1",
            "participant_video": "BOOLEAN NOT NULL DEFAULT 1",
            "audio_type": "VARCHAR(24) NOT NULL DEFAULT 'computer'",
            "join_before_host_minutes": "INTEGER NOT NULL DEFAULT 5",
            "mute_on_entry": "BOOLEAN NOT NULL DEFAULT 0",
            "record_locally": "BOOLEAN NOT NULL DEFAULT 0",
            "last_started_at": "DATETIME",
            "chat_permission": "VARCHAR(40) NOT NULL DEFAULT 'everyone_publicly_and_privately'",
        }
        for name, definition in migrations.items():
            if cols and name not in cols:
                conn.exec_driver_sql(
                    f"ALTER TABLE meetings ADD COLUMN {name} {definition}"
                )
        if "host_id" in cols:
            conn.exec_driver_sql(
                "CREATE INDEX IF NOT EXISTS ix_meetings_host_id ON meetings(host_id)"
            )
        participant_cols = [
            row[1] for row in conn.exec_driver_sql("PRAGMA table_info(participants)").fetchall()
        ]
        if participant_cols and "is_waiting" not in participant_cols:
            conn.exec_driver_sql(
                "ALTER TABLE participants ADD COLUMN is_waiting BOOLEAN NOT NULL DEFAULT 0"
            )
        if participant_cols and "allow_multi_pin" not in participant_cols:
            conn.exec_driver_sql(
                "ALTER TABLE participants ADD COLUMN allow_multi_pin BOOLEAN NOT NULL DEFAULT 0"
            )
        if "user_id" in participant_cols:
            conn.exec_driver_sql(
                "CREATE INDEX IF NOT EXISTS ix_participants_user_id ON participants(user_id)"
            )
def get_db() -> Generator[Session, None, None]:
    """Yield a database session per request and close it cleanly."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
