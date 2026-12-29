import os
from typing import Annotated

import psycopg
from fastapi import Depends
from psycopg.rows import dict_row
from psycopg.types.numeric import FloatLoader

# Loads are multiples of 0.25 kg, which a float holds exactly.
psycopg.adapters.register_loader("numeric", FloatLoader)


def connect():
    # shortcut: one connection per request, add a pool when connecting shows up in the response time
    with psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row, prepare_threshold=None) as conn:
        yield conn  # commits on success, rolls back if the route raises


# "function" scope commits before the answer goes out, so the next request already sees the data.
Db = Annotated[psycopg.Connection, Depends(connect, scope="function")]
