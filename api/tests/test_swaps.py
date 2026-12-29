import json

import httpx2
import pytest

from app import ai
from tests.conftest import new_draft


def in_plan(draft):
    return [e["exercise_id"] for d in draft["days"] for e in d["exercises"]]


def week(draft, names, muscle):
    ids = {e["id"] for e in names.values() if e["muscle"] == muscle}
    return sum(e["sets"] for d in draft["days"] for e in d["exercises"] if e["exercise_id"] in ids)


def tap(client, draft, exercise, reason="missing", **more):
    return client.post("/plans/swap", json=draft | {"exercise_id": exercise["id"], "reason": reason} | more)


def after(draft, answer):
    """The phone's part: puts the answer in the draft."""
    new = answer.json()
    answers = draft["answers"] | {"missing_equipment": new["missing_equipment"]}
    return {"answers": answers, "refused": new["refused"], "days": new["days"]}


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


@pytest.mark.parametrize("reason", ["missing", "unwanted"])
def test_one_tap_swaps_and_remembers(client, names, reason):
    before = new_draft(client)
    old, new = names["Cadeira flexora"], names["Mesa flexora"]
    answer = tap(client, before, old, reason)
    assert answer.json()["changes"] == [{"old": old["id"], "new": new["id"]}]
    draft = after(before, answer)
    assert old["id"] not in in_plan(draft) and new["id"] in in_plan(draft)
    assert week(draft, names, "hamstrings") == week(before, names, "hamstrings")
    assert draft["refused"] == {str(old["id"]): reason}
    assert tap(client, draft, old).status_code == 404  # it already left the plan
    again = client.post("/plans/preview", json={"answers": before["answers"], "refused": draft["refused"]}).json()
    assert old["id"] not in in_plan({"days": again})  # nor does it come back in the next one


def test_gym_without_cables_is_one_tap(client, names):
    before = new_draft(client)
    cables = {e["id"] for e in names.values() if e["equipment"] == "cable"}
    leaving = cables & set(in_plan(before))
    assert len(leaving) > 2
    answer = tap(client, before, names["Puxada na frente"], all_equipment=True)
    assert {c["old"] for c in answer.json()["changes"]} == leaving
    draft = after(before, answer)
    again = {"days": client.post("/plans/preview", json={"answers": draft["answers"]}).json()}
    for plan in (draft, again):
        assert not cables & set(in_plan(plan))
        assert [week(plan, names, m) for m in ("back", "triceps")] == [week(before, names, m) for m in ("back", "triceps")]


def test_choosing_a_refused_one_brings_it_back(client, names):
    before = new_draft(client)
    seated, stiff = names["Cadeira flexora"], names["Stiff"]
    draft = after(before, tap(client, before, seated, all_equipment=True))  # no machines at all
    draft = after(draft, tap(client, draft, stiff, "unwanted", new_exercise_id=seated["id"]))
    assert seated["id"] in in_plan(draft) and draft["answers"]["missing_equipment"] == []


def test_swapping_for_one_already_in_the_day_joins_the_sets(client, names):
    before = new_draft(client)
    extension = names["Cadeira extensora"]
    day = next(d for d in before["days"] if extension["id"] in [e["exercise_id"] for e in d["exercises"]])
    quads = {e["id"] for e in names.values() if e["muscle"] == "quads"} - {extension["id"]}
    other = next(e for e in day["exercises"] if e["exercise_id"] in quads)
    draft = after(before, tap(client, before, extension, new_exercise_id=other["exercise_id"]))
    assert week(draft, names, "quads") == week(before, names, "quads")
    joined = draft["days"][before["days"].index(day)]["exercises"]
    assert len(joined) == len(day["exercises"]) - 1


@pytest.mark.parametrize("new", ["Agachamento livre", "Supino reto"])
def test_refuses_swaps_that_make_no_sense(client, names, new):
    answer = tap(client, new_draft(client), names["Supino reto"], new_exercise_id=names[new]["id"])
    assert answer.status_code == 422


def test_swaps_respect_the_pain(client, names):
    draft = new_draft(client, pain_areas=["shoulder"])
    answer = tap(client, draft, names["Supino reto"], new_exercise_id=names["Supino inclinado"]["id"])
    assert answer.status_code == 422


def test_says_so_when_nothing_is_left(client, names):
    draft = new_draft(client)
    shoulders = {e["id"]: e for e in names.values() if e["muscle"] == "shoulders"}
    for _ in range(12):
        answer = tap(client, draft, next(shoulders[n] for n in in_plan(draft) if n in shoulders), "unwanted")
        if answer.status_code == 409:
            break
        draft = after(draft, answer)
    assert answer.status_code == 409 and "Não sobrou" in answer.json()["detail"]


def test_ai_chooses_once_and_everyone_gets_the_answer(client, names, groq):
    groq.answer = json.dumps({"id": names["Afundo"]["id"]})
    for _ in range(2):
        answer = tap(client, new_draft(client), names["Leg press"])
        assert answer.json()["changes"][0]["new"] == names["Afundo"]["id"]
    assert len(groq.asked) == 1
    sent = json.dumps(groq.asked[0]["json"], ensure_ascii=False)
    assert "70" not in sent and "25" not in sent  # neither the weight nor the age


def test_ai_is_not_asked_when_many_leave_at_once(client, names, groq):
    tap(client, new_draft(client), names["Puxada na frente"], all_equipment=True)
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
def test_rules_take_over_when_the_ai_fails(client, names, groq, answer):
    groq.answer = answer
    new = tap(client, new_draft(client), names["Leg press"]).json()["changes"][0]["new"]
    assert new == names["Agachamento livre"]["id"]


def test_ai_never_sees_what_needs_the_missing_gear(client, names, groq):
    tap(client, new_draft(client), names["Puxada na frente"])
    options = json.loads(groq.asked[0]["json"]["messages"][1]["content"])["opcoes"]
    assert options and "polia" not in {e["aparelho"] for e in options}
