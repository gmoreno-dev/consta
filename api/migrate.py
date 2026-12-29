"""Runs each file of db/ once, in name order: python migrate.py"""

import os
from pathlib import Path

import psycopg
from dotenv import load_dotenv


def migrate(url: str) -> None:
    # One transaction: if any file fails, nothing is applied.
    with psycopg.connect(url) as conn:
        conn.execute("create table if not exists migrations (name text primary key)")
        done = {name for (name,) in conn.execute("select name from migrations")}
        for file in sorted(Path(__file__).parent.glob("db/*.sql")):
            if file.name not in done:
                conn.execute(file.read_text(encoding="utf-8"))
                conn.execute("insert into migrations values (%s)", [file.name])
                print("aplicada:", file.name)


if __name__ == "__main__":
    load_dotenv()
    migrate(os.environ["DATABASE_URL"])
