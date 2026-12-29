from contextlib import nullcontext
from datetime import datetime
from zoneinfo import ZoneInfo

import httpx2
import pytest
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature

from app import push
from tests.conftest import new_draft, save, sign_up

PHONE = "https://web.push.apple.com/abc"


@pytest.fixture
def key(monkeypatch):
    secret = ec.generate_private_key(ec.SECP256R1()).private_numbers().private_value
    monkeypatch.setenv("VAPID_PRIVATE_KEY", push._b64(secret.to_bytes(32)))
    return push._key()


@pytest.fixture
def hour():
    return datetime.now(ZoneInfo("America/Sao_Paulo")).hour


@pytest.fixture
def deliver(conn, key, monkeypatch):
    """Sends what is due now, to a pretend phone that answers with this status."""

    def run(status=201):
        sent = []

        def post(url, **request):
            sent.append((url, request["headers"]))
            return httpx2.Response(status, request=httpx2.Request("POST", url))

        monkeypatch.setattr(push, "transaction", lambda: nullcontext(conn))
        monkeypatch.setattr(push.httpx2, "post", post)
        push.send_due(key)
        return sent

    return run


def remind(person, hour, *habits, hidden=()):
    settings = {"hidden": list(hidden), "remind_hour": hour, "remind": list(habits)}
    assert person.put("/me/settings", json=settings).status_code == 204


def test_reminds_once_at_the_chosen_hour(person, deliver, hour):
    assert person.put("/me/push", json={"endpoint": PHONE}).status_code == 204
    assert deliver() == []  # nobody asked for reminders yet
    remind(person, (hour + 2) % 24)
    assert deliver() == []
    remind(person, hour)
    assert [url for url, _ in deliver()] == [PHONE]
    assert deliver() == []
    assert person.get("/me/reminder").json() == {"title": "Hora do treino", "body": "Hoje é o treino A: peito e tríceps."}


def test_who_already_trained_is_left_alone(person, deliver, hour):
    person.put("/me/push", json={"endpoint": PHONE})
    remind(person, hour)
    me = person.get("/me").json()
    done = {"exercise_id": me["days"][0]["exercises"][0]["exercise_id"], "number": 1, "weight_kg": 40, "reps": 10}
    person.put(f"/workouts/{me['today']['date']}", json={"day": 0, "sets": [done], "finished": True})
    assert deliver() == []


def test_habits(person, deliver, hour, monkeypatch):
    person.put("/me/push", json={"endpoint": PHONE})
    monkeypatch.setattr(push, "WATER_HOUR", hour)
    remind(person, None, "water", hidden=["water"])
    assert deliver() == []
    remind(person, None, "water")
    assert len(deliver()) == 1
    assert person.get("/me/reminder").json()["title"] == "Água"


def test_meals(person, deliver, hour):
    person.put("/me/push", json={"endpoint": PHONE})
    settings = person.get("/me").json()["settings"]
    hours = {name: (hour + 5) % 24 for name in settings["hours"]} | {"lunch": hour}
    settings |= {"remind": ["protein"], "hours": hours}
    person.put("/me/settings", json=settings)
    assert len(deliver()) == 1
    assert person.get("/me/reminder").json() == {"title": "Almoço", "body": "Hora de comer. Comeu? Marca com um toque."}
    food = {"height_cm": 176, "activity": "sitting", "aim": "gain", "meals": 3}
    menu = person.post("/food/menu", json={"person": {"sex": "male", "age": 25, "weight_kg": 70}, "food": food, "turn": 1}).json()
    for day in menu["days"]:
        day["lunch"] = 1
    person.put("/me/food", json={"food": food, "menu": menu})
    assert person.get("/me/reminder").json()["body"] == f"{menu['options']['lunch'][1]['name']}. Comeu? Marca com um toque."
    settings["hours"] |= {"lunch": (hour + 5) % 24, "snack": hour}  # nothing at an hour this menu does not have
    person.put("/me/settings", json=settings)
    assert deliver() == [] and person.get("/me/reminder").json()["title"] == "Consta"


@pytest.mark.parametrize("status,left", [(410, 0), (404, 0), (500, 1)])
def test_forgets_a_phone_that_turned_it_off(person, conn, deliver, hour, status, left):
    person.put("/me/push", json={"endpoint": PHONE})
    remind(person, hour)
    deliver(status)
    assert conn.execute("select count(*) as n from push_subscriptions").fetchone()["n"] == left


def test_signature_is_valid(key):
    token = push._authorization(key, PHONE).removeprefix("vapid t=").split(",")[0]
    head, _, signature = token.rpartition(".")
    raw = push.urlsafe_b64decode(signature + "==")
    der = encode_dss_signature(int.from_bytes(raw[:32]), int.from_bytes(raw[32:]))
    key.public_key().verify(der, head.encode(), ec.ECDSA(hashes.SHA256()))  # raises when it does not match


@pytest.mark.parametrize(
    "endpoint",
    ["http://web.push.apple.com/a", "https://localhost/a", "https://push.apple.com.evil.com/a", "https://web.push.apple.com:22/a",
     "https://a@169.254.169.254/web.push.apple.com", "file:///etc/passwd"],
)  # fmt: skip
def test_never_calls_an_unknown_address(person, endpoint):
    assert person.put("/me/push", json={"endpoint": endpoint}).status_code == 422


def test_says_so_when_there_is_no_key(client):
    assert client.get("/push-key").status_code == 503


def test_both_kinds_of_base64_give_the_same_key(monkeypatch):
    public = []
    for text in ("-_".ljust(43, "A"), "+/".ljust(43, "A") + "="):
        monkeypatch.setenv("VAPID_PRIVATE_KEY", text)
        public.append(push._public(push._key()))
    assert public[0] == public[1]


def test_the_key_is_what_the_browser_expects(client, key):
    raw = push.urlsafe_b64decode(client.get("/push-key").json()["key"] + "==")
    assert len(raw) == 65 and raw[0] == 4  # an uncompressed point


def test_the_phone_follows_whoever_is_logged_in(person, conn):
    person.put("/me/push", json={"endpoint": PHONE})
    other = sign_up(person, "outra@consta.app")
    save(other, new_draft(other))
    other.put("/me/push", json={"endpoint": PHONE})
    assert conn.execute("select count(*) as n from push_subscriptions").fetchone()["n"] == 1
