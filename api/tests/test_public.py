import pytest
from conftest import ANSWERS, new_draft, sign_up

from app import ai, public

SITE = {"x-origin-secret": "segredo"}


@pytest.fixture
def online(client, monkeypatch):
    """The server as it is on the internet, called by the site for one visitor."""
    monkeypatch.setenv("ORIGIN_SECRET", "segredo")
    monkeypatch.setattr(public, "_counts", {})
    monkeypatch.setattr(public.time, "time", lambda: 1_800_000_000)  # no minute ends in the middle of a test
    client.headers.update(SITE | {"x-forwarded-for": "200.1.1.1, 76.76.21.9"})
    return client


def test_only_our_site_gets_an_answer(online):
    assert online.get("/catalog").status_code == 200
    for wrong in ("", "outro", "segredo2", "ségredo".encode()):
        answer = online.get("/catalog", headers={"x-origin-secret": wrong})
        assert answer.status_code == 403 and answer.headers["cache-control"] == "no-store"
    assert online.get("/health", headers={"x-origin-secret": ""}).json() == {"ok": True, "google": False, "mail": False}


def test_each_visitor_has_a_limit(online):
    def sign_up_from(address):
        return online.post("/users", json={"email": "sem-arroba"}, headers={"x-forwarded-for": address}).status_code

    assert [sign_up_from("200.1.1.1") for _ in range(21)] == [422] * 20 + [429]
    assert sign_up_from("200.1.1.1, 9.9.9.9") == 429  # what comes after the first one does not matter
    assert sign_up_from("200.1.1.2") == 422
    # The same home, with another of its addresses.
    assert [sign_up_from(f"2001:db8:1:2::{n:x}") for n in range(21)] == [422] * 20 + [429]
    assert sign_up_from("2001:db8:1:3::1") == 422


def test_a_flood_is_stopped_before_the_database(online):
    assert {online.get("/nada").status_code for _ in range(300)} == {404}
    assert online.get("/nada").status_code == 429
    assert online.get("/health").status_code == 200


def test_one_visitor_does_not_spend_the_ai_of_everyone(online, monkeypatch):
    asked = []
    monkeypatch.setattr(ai, "ask", lambda *_: asked.append(1))
    draft = new_draft(online)
    swap = draft | {"exercise_id": draft["days"][0]["exercises"][0]["exercise_id"], "reason": "unwanted"}
    for _ in range(public.AI_A_DAY + 5):
        assert online.post("/plans/swap", json=swap).status_code == 200  # the rules choose, and nobody gets stuck
    assert len(asked) == public.AI_A_DAY


def test_no_limit_on_a_pc(client):
    assert {client.get("/nada").status_code for _ in range(310)} == {404}


PERSON = {k: ANSWERS[k] for k in ("sex", "age", "weight_kg")}
MENU = {"person": PERSON, "food": {"height_cm": 176, "activity": "sitting", "aim": "gain"}, "turn": 1}


@pytest.mark.parametrize(("allowed", "opened"), [(None, False), ("", False), ("outra@x.com", False), ("x@x.com; Ana@consta.app", True), ("todos", True)])
def test_the_food_waits_for_a_nutritionist(online, monkeypatch, allowed, opened):
    if allowed is not None:
        monkeypatch.setenv("FOOD_FOR", allowed)
    sign_up(online)
    assert online.get("/me").json()["food_open"] is opened
    assert online.post("/food/menu", json=MENU).status_code == (200 if opened else 403)
    assert online.post("/food/taste", json={"text": "amo ovo"}).status_code == (503 if opened else 403)
