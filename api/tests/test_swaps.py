import json

import httpx2
import pytest

from app import ai
from tests.conftest import ACCOUNT, ANSWERS


def in_plan(plan):
    return {e["name"]: e for d in plan["days"] for e in d["exercises"]}


def week(plan, muscle):
    return sum(e["sets"] for d in plan["days"] for e in d["exercises"] if e["muscle"] == muscle)


@pytest.fixture
def groq(monkeypatch):
    """A pretend Groq: set .answer to what it says, and read .asked to see what was sent."""

    class Groq:
        def __init__(self):
            self.asked, self.answer = [], None

        def post(self, url, **request):
            self.asked.append(request)
            if isinstance(self.answer, Exception):
                raise self.answer
            body = {"choices": [{"message": {"content": self.answer}}]}
            return httpx2.Response(200, json=body, request=httpx2.Request("POST", url))

    fake = Groq()
    monkeypatch.setenv("GROQ_API_KEY", "chave-de-teste")
    monkeypatch.setattr(ai.httpx2, "post", fake.post)
    return fake


def test_gym_without_the_machine(person):
    before = person.post("/plans").json()
    old = in_plan(before)["Cadeira flexora"]
    advice = person.get(f"/exercises/{old['id']}/recommended-swap").json()
    assert advice["exercise"]["name"] == "Mesa flexora" and advice["made_by"] == "rules"

    change = {"exercise_id": old["id"], "new_exercise_id": advice["exercise"]["id"], "missing": True}
    after = person.post("/plans/current/swaps", json=change).json()
    assert "Cadeira flexora" not in in_plan(after) and "Mesa flexora" in in_plan(after)
    assert week(after, "hamstrings") == week(before, "hamstrings")
    assert person.post("/plans/current/swaps", json=change).status_code == 404  # it already left the plan
    assert "Cadeira flexora" not in in_plan(person.post("/plans").json())  # nor does it come back in the next one
    assert person.get("/me/export").json()["missing_exercises"] == [{"name": "Cadeira flexora"}]

    # Marked by mistake: it is the last option, and choosing it clears the mark.
    new = advice["exercise"]["id"]
    person.post("/plans/current/swaps", json={"exercise_id": in_plan(after)["Stiff"]["id"], "new_exercise_id": new, "missing": False})
    options = person.get(f"/exercises/{new}/swaps").json()
    assert options[-1]["name"] == "Cadeira flexora" and options[-1]["missing"]
    back = {"exercise_id": new, "new_exercise_id": old["id"], "missing": False}
    assert "Cadeira flexora" in in_plan(person.post("/plans/current/swaps", json=back).json())
    assert person.get("/me/export").json()["missing_exercises"] == []


def test_swapping_for_one_already_in_the_day_joins_the_sets(person):
    before = person.post("/plans").json()
    day = next(d for d in before["days"] if {"Cadeira extensora"} < {e["name"] for e in d["exercises"]})
    extension = in_plan({"days": [day]})["Cadeira extensora"]
    other = next(e for e in day["exercises"] if e["muscle"] == "quads" and e["id"] != extension["id"])
    change = {"exercise_id": extension["id"], "new_exercise_id": other["id"], "missing": True}
    after = person.post("/plans/current/swaps", json=change).json()
    assert week(after, "quads") == week(before, "quads")
    same_day = next(d for d in after["days"] if d["id"] == day["id"])
    assert in_plan({"days": [same_day]})[other["name"]]["sets"] == extension["sets"] + other["sets"]


def test_refuses_swaps_that_make_no_sense(person):
    person.put("/me/profile", json=ANSWERS | {"pain_areas": ["shoulder"]})
    plan = in_plan(person.post("/plans").json())
    bench, squat = plan["Supino reto"]["id"], plan["Agachamento livre"]["id"]
    for new in (squat, bench, 999999):
        change = {"exercise_id": bench, "new_exercise_id": new, "missing": True}
        assert person.post("/plans/current/swaps", json=change).status_code == 422
    assert "Supino inclinado" not in {e["name"] for e in person.get(f"/exercises/{bench}/swaps").json()}
    assert person.get("/exercises/999999/swaps").status_code == 404


def test_moving_home_forgets_what_the_gym_did_not_have(person):
    old = in_plan(person.post("/plans").json())["Leg press"]["id"]
    new = person.get(f"/exercises/{old}/recommended-swap").json()["exercise"]["id"]
    person.post("/plans/current/swaps", json={"exercise_id": old, "new_exercise_id": new, "missing": True})
    person.put("/me/profile", json=ANSWERS | {"place": "home_dumbbells"})
    assert person.get("/me/export").json()["missing_exercises"] == []


def test_ai_chooses_once_and_everyone_gets_the_answer(person, groq):
    old = in_plan(person.post("/plans").json())["Panturrilha em pé"]["id"]
    options = person.get(f"/exercises/{old}/swaps").json()
    pick = options[-1]
    groq.answer = json.dumps({"id": pick["id"], "motivo": "Também estica bem a panturrilha."})
    for _ in range(2):
        advice = person.get(f"/exercises/{old}/recommended-swap").json()
        assert advice["exercise"]["id"] == pick["id"] and advice["made_by"] == "ai"
        assert advice["reason"] == "Também estica bem a panturrilha." and advice["exercise"]["why"] == pick["why"]
    assert len(groq.asked) == 1
    sent = json.dumps(groq.asked[0]["json"], ensure_ascii=False)
    assert ACCOUNT["name"] not in sent and ACCOUNT["email"] not in sent and ANSWERS["birth_date"] not in sent


@pytest.mark.parametrize(
    "answer",
    [
        httpx2.ReadTimeout("demorou"),
        httpx2.HTTPStatusError("429", request=httpx2.Request("POST", "https://x"), response=httpx2.Response(429)),
        "não é json",
        "null",
        "{}",
        '{"id": 999999, "motivo": "Inventei esse."}',
        '{"id": "1", "motivo": null}',
    ],
)
def test_rules_take_over_when_the_ai_fails(person, groq, answer):
    groq.answer = answer
    old = in_plan(person.post("/plans").json())["Leg press"]["id"]
    advice = person.get(f"/exercises/{old}/recommended-swap").json()
    assert advice["made_by"] == "rules" and advice["reason"] == "" and advice["exercise"]["name"] == "Agachamento livre"


@pytest.mark.parametrize("reason", ["Cresce 20% mais.", "Estudos mostram que é melhor.", "Bom pra quem tem dor no joelho.", "a" * 201])
def test_ai_does_not_write_numbers_sources_or_health_advice(person, groq, reason):
    old = in_plan(person.post("/plans").json())["Leg press"]["id"]
    pick = person.get(f"/exercises/{old}/swaps").json()[0]["id"]
    groq.answer = json.dumps({"id": pick, "motivo": reason})
    advice = person.get(f"/exercises/{old}/recommended-swap").json()
    assert advice["made_by"] == "ai" and advice["reason"] == ""


def test_ai_never_sees_what_needs_the_missing_gear(person, groq):
    pulldown = in_plan(person.post("/plans").json())["Puxada na frente"]["id"]
    person.get(f"/exercises/{pulldown}/recommended-swap")
    options = json.loads(groq.asked[0]["json"]["messages"][1]["content"])["opcoes"]
    assert options and "polia" not in {e["aparelho"] for e in options}
