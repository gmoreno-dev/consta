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
def nothing_outside(monkeypatch):
    for key in ("GROQ_API_KEY", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "RESEND_API_KEY", "MAIL_FROM", "VAPID_PRIVATE_KEY", "ORIGIN_SECRET", "FOOD_FOR"):
        monkeypatch.delenv(key, raising=False)  # a test never spends anyone's quota
    monkeypatch.setenv("SITE_URL", "https://consta.test")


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


@pytest.fixture
def names(conn):
    """The exercises by name, to read the tests without numbers."""
    return {e["name"]: e for e in conn.execute("select * from exercises").fetchall()}


ACCOUNT = {"email": "ana@consta.app", "password": "senha-boa-123"}
ANSWERS = {
    "goal": "muscle", "level": "trained", "days": 5, "place": "gym", "focus": [], "missing_equipment": [], "sex": "male",
    "age": 25, "weight_kg": 70, "pain_areas": [], "health_alert": False,
}  # fmt: skip


def new_draft(client, **changes):
    """What the phone keeps after the questions."""
    questions = {"answers": ANSWERS | changes, "refused": {}}
    answer = client.post("/plans/preview", json=questions)
    assert answer.status_code == 200, answer.text
    return questions | answer.json()


def save(client, draft):
    answer = client.put("/me/plan", json=draft)
    assert answer.status_code == 204, answer.text
    return client.get("/me").json()


def sign_up(client, email=ACCOUNT["email"]):
    client.cookies.clear()
    assert client.post("/users", json=ACCOUNT | {"email": email}).status_code == 201
    return client


@pytest.fixture
def person(client):
    """A client already signed up, with a plan saved."""
    save(sign_up(client), new_draft(client))
    return client
