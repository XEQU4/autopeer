"""Explicit local catalog maintenance; never contacts an external site or model."""

import argparse
import json
from pathlib import Path

from sqlalchemy import update
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db import make_engine
from app.job_schemas import JobValues
from app.models import Job

DEMO_FILE = Path(__file__).parent / "data" / "demo_jobs.json"


def seed_catalog(db, path=DEMO_FILE):
    records = [
        JobValues.model_validate(value) for value in json.loads(path.read_text(encoding="utf-8"))
    ]
    if len({item.id for item in records}) != len(records) or any(
        not item.is_demo for item in records
    ):
        raise ValueError("seed_requires_unique_demo_records")
    added = 0
    for item in records:
        # Insert-only: repeat setup never resets local validity decisions or existing content.
        result = db.execute(
            insert(Job)
            .values(**item.model_dump(mode="json"))
            .on_conflict_do_nothing(index_elements=[Job.id])
        )
        added += result.rowcount
    db.commit()
    return added


def set_status(db, job_id, status):
    if status not in {"active", "stale", "expired", "removed"}:
        raise ValueError("invalid_job_status")
    result = db.execute(update(Job).where(Job.id == job_id).values(status=status))
    if not result.rowcount:
        raise ValueError("job_not_found")
    # Changing status is not a check of an external opening; check dates stay unchanged.
    db.commit()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser(
        "seed", help="Insert missing fictional demo records; preserve existing ones"
    )
    status = commands.add_parser(
        "status", help="Set a local validity decision without changing dates"
    )
    status.add_argument("job_id")
    status.add_argument("value", choices=["active", "stale", "expired", "removed"])
    args = parser.parse_args()
    engine = make_engine(Settings().database_url)
    try:
        with Session(engine) as db:
            if args.command == "seed":
                print(f"Inserted {seed_catalog(db)} demo vacancies.")
            else:
                set_status(db, args.job_id, args.value)
                print(f"{args.job_id}: {args.value}")
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
