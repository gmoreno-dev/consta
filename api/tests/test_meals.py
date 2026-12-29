from itertools import combinations

import pytest

from app import ai
from app.engine.meals import KINDS, MEALS, SLOTS, others


def test_every_hour_has_a_meal_for_anyone():
    assert len({m["id"] for m in MEALS}) == len(MEALS)
    for size in range(len(KINDS) + 1):
        for avoid in combinations(KINDS, size):
            for slot in SLOTS:
                found = others(slot, set(avoid), set())
                assert len(found) >= 2 and not any(set(avoid) & set(m["kinds"]) for m in found)


@pytest.mark.parametrize("weight", [45, 70, 100])
def test_each_meal_reaches_its_share(weight):
    for meal in MEALS:  # 0.4 g for each kilo (Schoenfeld and Aragon 2018), and nothing absurd on the plate
        assert meal["base"] + meal["most"] * meal["each"] >= 0.4 * weight * 0.65, meal["name"]
        assert meal["base"] < 20 and meal["each"] <= 27 and meal["one"] != meal["many"]


def swap(person, **change):
    return person.post("/meals/swap", json={"slot": "lunch", "meal": 7} | change)


def test_another_meal(person, monkeypatch):
    assert swap(person).json() == {"meal": 9}  # without the AI, the next one of the list
    assert swap(person, keep=[15], avoid=["beef", "pork", "fish"]).json() == {"meal": 11}
    assert swap(person, meal=999).status_code == 422 and swap(person, slot="brunch").status_code == 422
    asked = []
    monkeypatch.setattr(ai, "ask", lambda text, ids, rules: asked.append((text, rules)) or 13)
    for _ in range(2):
        assert swap(person, avoid=["egg"]).json() == {"meal": 13}
    assert len(asked) == 1 and asked[0][1] == ai.MEAL_RULES  # the second one came from the database
    assert "Omelete" not in asked[0][0] and "Arroz, feijão e frango" in asked[0][0]


def test_only_for_who_is_logged_in(client):
    assert client.post("/meals/swap", json={"slot": "lunch", "meal": 7}).status_code == 401
