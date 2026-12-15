from collections.abc import Generator
from pathlib import Path

from fastapi import Request
from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine, make_url
from sqlalchemy.orm import Session


def make_engine(url: str) -> Engine:
    parsed = make_url(url)
    if parsed.drivername != "sqlite":
        raise ValueError("This application currently supports SQLite only")
    if parsed.database and parsed.database != ":memory:":
        Path(parsed.database).parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(url, connect_args={"check_same_thread": False, "timeout": 15})

    @event.listens_for(engine, "connect")
    def sqlite_setup(connection, _record):
        # Explicit transactions include DDL; FK enforcement applies to every connection.
        connection.isolation_level = None
        connection.execute("PRAGMA foreign_keys=ON")
        # WAL lets readers proceed while one writer commits, reducing lock waits/503s
        # under simultaneous requests. NORMAL is durable across app crashes in WAL mode.
        connection.execute("PRAGMA journal_mode=WAL")
        connection.execute("PRAGMA synchronous=NORMAL")

    @event.listens_for(engine, "begin")
    def sqlite_begin(connection):
        connection.exec_driver_sql("BEGIN")

    return engine


def get_db(request: Request) -> Generator[Session, None, None]:
    with Session(request.app.state.engine) as session:
        yield session
