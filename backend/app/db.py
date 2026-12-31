from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings

settings = get_settings()
database_url = settings.database_url
if database_url.startswith("postgres://"):
    database_url = database_url.replace("postgres://", "postgresql+psycopg://", 1)
elif database_url.startswith("postgresql://"):
    database_url = database_url.replace("postgresql://", "postgresql+psycopg://", 1)

engine = create_engine(
    database_url,
    echo=False,          # set to True if you want to log every SQL statement
    pool_pre_ping=True,  # quietly reconnect if the DB drops an idle connection
    pool_size=1,
    max_overflow=0,
    pool_recycle=300,
)

SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
    expire_on_commit=False,
)


class Base(DeclarativeBase):
    """Base class for all ORM models (populated in later steps)."""


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency that yields a Session and guarantees close()."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
