import os

import psycopg
import pytest
from dotenv import load_dotenv
from fastapi.testclient import TestClient
from psycopg.rows import dict_row

from app.db import connect
from app.main import app
from migrate import migrate

load_dotenv()


@pytest.fixture(autouse=True)
def no_ai(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)  # a test never spends the free questions


@pytest.fixture
def conn():
    url = os.getenv("TEST_DATABASE_URL")
    if not url:
        pytest.skip("TEST_DATABASE_URL não configurada")
    migrate(url)
    conn = psycopg.connect(url, row_factory=dict_row)
    yield conn
    conn.rollback()  # nothing a test writes stays in the database
    conn.close()


@pytest.fixture
def client(conn):
    app.dependency_overrides[connect] = lambda: conn
    yield TestClient(app, base_url="https://testserver")  # https: the session cookie is secure-only
    app.dependency_overrides.clear()


ACCOUNT = {"name": "Ana", "email": "ana@consta.app", "password": "senha-boa-123", "consent": True}
ANSWERS = {
    "goal": "muscle", "level": "trained", "place": "gym", "weekdays": [0, 1, 2, 3, 4], "sex": "male",
    "birth_date": "2000-01-31", "weight_kg": 70, "pain_areas": [], "health_alert": False,
}  # fmt: skip


@pytest.fixture
def person(client):
    """A client already signed up, with the questions answered."""
    assert client.post("/users", json=ACCOUNT).status_code == 201
    assert client.put("/me/profile", json=ANSWERS).status_code == 200
    return client
