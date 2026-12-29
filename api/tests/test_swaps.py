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


def swap(person, exercise_id, reason="missing", **more):
    return person.post("/plans/current/swaps", json={"exercise_id": exercise_id, "reason": reason} | more)


@pytest.mark.parametrize("reason", ["missing", "unwanted"])
def test_one_tap_swaps_and_remembers(person, reason):
    before = person.post("/plans").json()
    old = in_plan(before)["Cadeira flexora"]["id"]
    answer = swap(person, old, reason).json()
    assert answer["changes"] == [{"old": "Cadeira flexora", "new": "Mesa flexora", "same_movement": True}]
    after = answer["plan"]
    assert "Cadeira flexora" not in in_plan(after) and "Mesa flexora" in in_plan(after)
    assert week(after, "hamstrings") == week(before, "hamstrings")
    assert swap(person, old).status_code == 404  # it already left the plan
    assert "Cadeira flexora" not in in_plan(person.post("/plans").json())  # nor does it come back in the next one
    assert person.get("/me/export").json()["refused_exercises"] == [{"name": "Cadeira flexora", "reason": reason}]


def test_gym_without_cables_is_one_tap(person):
    before = person.post("/plans").json()
    cables = [e["name"] for e in in_plan(before).values() if e["equipment"] == "cable"]
    assert len(cables) > 2
    answer = swap(person, in_plan(before)[cables[0]]["id"], all_equipment=True).json()
    assert sorted(c["old"] for c in answer["changes"]) == sorted(cables)
    for plan in (answer["plan"], person.post("/plans").json()):
        assert "cable" not in {e["equipment"] for e in in_plan(plan).values()}
        assert [week(plan, m) for m in ("back", "triceps", "chest")] == [week(before, m) for m in ("back", "triceps", "chest")]


def test_wrong_tap_can_be_undone(person):
    before = person.post("/plans").json()
    curl = in_plan(before)["Cadeira flexora"]["id"]
    assert person.post("/plans/current/undo").status_code == 404
    for tap in ({}, {"reason": "unwanted"}, {"exercise_id": in_plan(before)["Puxada na frente"]["id"], "all_equipment": True}):
        assert swap(person, **({"exercise_id": curl} | tap)).status_code == 200
        assert person.post("/plans/current/undo").json() == before
        assert person.get("/me/export").json()["refused_exercises"] == []
        assert person.get("/me").json()["profile"]["missing_equipment"] == []
    assert person.post("/plans/current/undo").status_code == 404


def test_choosing_a_refused_one_brings_it_back(person):
    plan = in_plan(person.post("/plans").json())
    seated, stiff = plan["Cadeira flexora"]["id"], plan["Stiff"]["id"]
    swap(person, seated, all_equipment=True)  # no machines at all
    options = person.get(f"/exercises/{stiff}/swaps").json()
    assert options[-1]["refused"] and options[-1]["name"] in ("Cadeira flexora", "Mesa flexora")
    after = swap(person, stiff, "unwanted", new_exercise_id=seated).json()["plan"]
    assert "Cadeira flexora" in in_plan(after)
    assert person.get("/me").json()["profile"]["missing_equipment"] == []


def test_swapping_for_one_already_in_the_day_joins_the_sets(person):
    before = person.post("/plans").json()
    day = next(d for d in before["days"] if "Cadeira extensora" in {e["name"] for e in d["exercises"]})
    extension = in_plan({"days": [day]})["Cadeira extensora"]
    other = next(e for e in day["exercises"] if e["muscle"] == "quads" and e["id"] != extension["id"])
    after = swap(person, extension["id"], new_exercise_id=other["id"]).json()["plan"]
    assert week(after, "quads") == week(before, "quads")
    same_day = next(d for d in after["days"] if d["id"] == day["id"])
    assert in_plan({"days": [same_day]})[other["name"]]["sets"] == extension["sets"] + other["sets"]
    assert person.post("/plans/current/undo").json() == before


@pytest.mark.parametrize("new", ["Agachamento livre", "Supino reto", None])
def test_refuses_swaps_that_make_no_sense(person, new):
    plan = in_plan(person.post("/plans").json())
    new_id = plan[new]["id"] if new else 999999
    assert swap(person, plan["Supino reto"]["id"], new_exercise_id=new_id).status_code == 422


def test_options_respect_the_pain(person):
    person.put("/me/profile", json=ANSWERS | {"pain_areas": ["shoulder"]})
    bench = in_plan(person.post("/plans").json())["Supino reto"]["id"]
    assert "Supino inclinado" not in {e["name"] for e in person.get(f"/exercises/{bench}/swaps").json()}
    assert person.get("/exercises/999999/swaps").status_code == 404


def test_says_so_when_nothing_is_left(person):
    person.post("/plans")
    for _ in range(12):
        shoulders = [e for e in in_plan(person.get("/plans/current").json()).values() if e["muscle"] == "shoulders"]
        answer = swap(person, shoulders[0]["id"], "unwanted")
        if answer.status_code == 409:
            break
    assert answer.status_code == 409 and "Não sobrou" in answer.json()["detail"]


def test_moving_home_forgets_what_the_gym_did_not_have(person):
    plan = in_plan(person.post("/plans").json())
    swap(person, plan["Leg press"]["id"])
    swap(person, plan["Stiff"]["id"], "unwanted")
    person.put("/me/profile", json=ANSWERS | {"place": "home_dumbbells"})
    assert person.get("/me/export").json()["refused_exercises"] == [{"name": "Stiff", "reason": "unwanted"}]


def test_nobody_undoes_someone_elses_swap(person):
    swap(person, in_plan(person.post("/plans").json())["Leg press"]["id"])
    person.cookies.clear()
    person.post("/users", json=ACCOUNT | {"email": "outra@consta.app"})
    assert person.post("/plans/current/undo").status_code == 404


def test_ai_chooses_once_and_everyone_gets_the_answer(person, groq):
    old = in_plan(person.post("/plans").json())["Leg press"]["id"]
    pick = next(e for e in person.get(f"/exercises/{old}/swaps").json() if e["name"] == "Afundo")
    groq.answer = json.dumps({"id": pick["id"]})
    for _ in range(2):
        assert swap(person, old).json()["changes"][0]["new"] == "Afundo"
        person.post("/plans/current/undo")
    assert len(groq.asked) == 1
    sent = json.dumps(groq.asked[0]["json"], ensure_ascii=False)
    assert ACCOUNT["name"] not in sent and ACCOUNT["email"] not in sent


def test_ai_is_not_asked_when_many_leave_at_once(person, groq):
    swap(person, in_plan(person.post("/plans").json())["Puxada na frente"]["id"], all_equipment=True)
    assert groq.asked == []


@pytest.mark.parametrize(
    "answer",
    [
        httpx2.ReadTimeout("demorou"),
        httpx2.HTTPStatusError("429", request=httpx2.Request("POST", "https://x"), response=httpx2.Response(429)),
        "não é json",
        "null",
        "{}",
        '{"id": 999999}',
        '{"id": "1"}',
        '{"id": [1]}',
    ],
)
def test_rules_take_over_when_the_ai_fails(person, groq, answer):
    groq.answer = answer
    old = in_plan(person.post("/plans").json())["Leg press"]["id"]
    assert swap(person, old).json()["changes"][0]["new"] == "Agachamento livre"


def test_ai_never_sees_what_needs_the_missing_gear(person, groq):
    pulldown = in_plan(person.post("/plans").json())["Puxada na frente"]["id"]
    swap(person, pulldown)
    options = json.loads(groq.asked[0]["json"]["messages"][1]["content"])["opcoes"]
    assert options and "polia" not in {e["aparelho"] for e in options}
