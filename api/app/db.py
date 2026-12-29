import os
import time
from asyncio import Semaphore
from contextlib import contextmanager
from typing import Annotated

import psycopg
from fastapi import Depends
from fastapi.concurrency import contextmanager_in_threadpool
from psycopg.rows import dict_row
from psycopg.types.numeric import FloatLoader

# Loads are multiples of 0.25 kg, which a float holds exactly.
psycopg.adapters.register_loader("numeric", FloatLoader)

_turn = Semaphore(10)  # at most 10 connections: the other requests wait here, without holding a thread
_idle: list[tuple[float, psycopg.Connection]] = []


def _reuse() -> psycopg.Connection | None:
    # Neon hangs up when it goes to sleep, after 5 minutes, so an older connection may be dead.
    while True:
        try:
            since, conn = _idle.pop()
        except IndexError:
            return None
        if time.monotonic() - since < 60 and not conn.closed:
            return conn
        conn.close()


@contextmanager
def _transaction():
    # Opening a connection takes several trips to the database, so the last ones are kept.
    conn = _reuse() or psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row, prepare_threshold=None)
    try:
        with conn.transaction():
            yield conn  # commits on success, rolls back if the route raises
    finally:
        _idle.append((time.monotonic(), conn))


async def connect():
    async with _turn, contextmanager_in_threadpool(_transaction()) as conn:
        yield conn


# "function" scope commits before the answer goes out, so the next request already sees the data.
Db = Annotated[psycopg.Connection, Depends(connect, scope="function")]
