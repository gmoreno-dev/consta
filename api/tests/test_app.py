from datetime import date, timedelta

import pytest

from tests.conftest import ANSWERS, new_draft, save, sign_up


def today_of(person):
    return date.fromisoformat(person.get("/me").json()["today"]["date"])


def sets_of(day, kg=60, reps=12):
    return [
        {"exercise_id": e["exercise_id"], "number": n, "weight_kg": kg, "reps": reps}
        for e in day["exercises"]
        for n in range(1, e["sets"] + 1)
    ]


def train(person, when, day=0, finished=True, sets=None):
    me = person.get("/me").json()
    body = {"day": day, "sets": sets_of(me["days"][day]) if sets is None else sets, "finished": finished}
    return person.put(f"/workouts/{when}", json=body)


@pytest.mark.parametrize("change", [{"age": 17}, {"age": 200}, {"days": 1}, {"days": 7}, {"weight_kg": 7}, {"focus": ["neck"]}])
def test_refuses_bad_answers(client, change):
    assert client.post("/plans/preview", json={"answers": ANSWERS | change}).status_code == 422


def test_the_plan_comes_before_the_account(client, names):
    draft = new_draft(client, days=3, pain_areas=["knee"])
    assert len(draft["days"]) == 3
    assert names["Afundo"]["id"] not in {e["exercise_id"] for d in draft["days"] for e in d["exercises"]}
    assert client.put("/me/plan", json=draft).status_code == 401
    saved = save(sign_up(client), draft)
    assert saved["days"] == draft["days"] and saved["answers"] == ANSWERS | {"days": 3, "pain_areas": ["knee"]}
    assert saved["next"] == 0 and saved["today"]["due"] is True and saved["workout"] is None


def test_exercises_say_how_and_why(client):
    exercises = client.get("/exercises").json()
    assert len(exercises) == 39 and all(len(e["how"]) == 3 for e in exercises)
    assert all((e["source_url"] or "https://doi.org/").startswith("https://doi.org/") for e in exercises)


@pytest.mark.parametrize(
    "change",
    [
        lambda d: d["days"].pop(),
        lambda d: d["days"][0]["exercises"][0].update(exercise_id=999999),
        lambda d: d["days"][0]["exercises"][0].update(sets=11),
        lambda d: d["days"][0]["exercises"].append(d["days"][0]["exercises"][0]),
        lambda d: d["days"][0].update(kind="<script>"),
        lambda d: d["refused"].update({"999999": "missing"}),
        lambda d: d.update(timezone="Marte/Cratera"),
    ],
)
def test_refuses_a_plan_that_did_not_come_from_here(person, change):
    draft = new_draft(person)
    change(draft)
    assert person.put("/me/plan", json=draft).status_code == 422


def test_the_ranges_never_come_from_the_phone(person):
    draft = new_draft(person)
    draft["days"][0]["exercises"][0]["max_reps"] = 99
    assert save(person, draft)["days"][0]["exercises"][0]["max_reps"] == 12


@pytest.mark.parametrize("change", [{"health_alert": True}, {"age": 70}])
def test_no_workout_before_the_doctor_clears(person, change):
    draft = new_draft(person, **change)
    assert save(person, draft)["answers"]["health_alert"] is True
    assert train(person, today_of(person)).status_code == 403
    assert save(person, draft | {"cleared": True})["cleared"] is True
    assert train(person, today_of(person)).status_code == 204


def test_the_age_grows_on_its_own(person, conn):
    conn.execute("update profiles set birth_date = birth_date - interval '11 months'")
    before = conn.execute("select birth_date from profiles").fetchone()
    save(person, new_draft(person))
    assert conn.execute("select birth_date from profiles").fetchone() == before
    assert save(person, new_draft(person, age=26))["answers"]["age"] == 26


def test_sending_a_workout_again_changes_nothing(person):
    today = today_of(person)
    for _ in range(2):
        assert train(person, today, finished=False).status_code == 204
    workout = person.get("/me").json()["workout"]
    first = person.get("/me").json()["days"][0]
    assert workout["finished"] is False and workout["day"] == 0
    assert len(workout["sets"]) == sum(e["sets"] for e in first["exercises"])
    fixed = sets_of(first)[:1]
    assert train(person, today, sets=fixed).status_code == 204  # and a correction replaces what was wrong
    assert [s["number"] for s in person.get("/me").json()["workout"]["sets"]] == [1]


def test_last_workout_sets_the_next_load(person):
    bench = person.get("/me").json()["days"][0]["exercises"][0]["exercise_id"]
    assert person.get("/me").json()["last"] == {}
    train(person, today_of(person) - timedelta(days=3))
    last = person.get("/me").json()["last"][str(bench)]
    assert last["kg"] == 60 and last["next_kg"] == 62.5 and set(last["reps"]) == {12}
    train(person, today_of(person), sets=[{"exercise_id": bench, "number": 1, "weight_kg": 99, "reps": 1}])
    assert person.get("/me").json()["last"][str(bench)]["kg"] == 60  # today only counts tomorrow
    assert [p["kg"] for p in person.get("/progress").json() if p["exercise_id"] == bench] == [60, 99]


def test_the_workout_waits_for_who_missed_it(person):
    today = today_of(person)
    line = lambda: person.get("/me").json()["next"]
    for n in range(5):
        assert line() == n  # whatever the day of the week is
        train(person, today - timedelta(days=20 - n), day=n)
    assert line() == 0  # and then it starts over
    train(person, today - timedelta(days=9))
    train(person, today - timedelta(days=5), day=1, sets=[])  # opened by mistake: does not take the turn
    assert line() == 1
    train(person, today, day=1, finished=False)
    assert line() == 1  # still in the middle of it
    train(person, today, day=1)
    assert line() == 2
    save(person, new_draft(person, days=3))  # a new plan goes on from the same point
    assert line() == 2


def test_a_swap_keeps_the_history(person, names):
    today = today_of(person)
    train(person, today - timedelta(days=1))
    draft = new_draft(person)
    draft["days"][0]["exercises"][0]["exercise_id"] = names["Peck deck"]["id"]
    saved = save(person, draft)
    assert saved["next"] == 1 and saved["days"][0]["exercises"][0]["exercise_id"] == names["Peck deck"]["id"]
    assert len({p["exercise_id"] for p in person.get("/progress").json()}) == len(saved["days"][0]["exercises"])


@pytest.mark.parametrize("days", [-31, 2])
def test_refuses_dates_that_make_no_sense(person, days):
    when = today_of(person) + timedelta(days=days)
    assert train(person, when).status_code == 422
    assert person.put(f"/days/{when}", json={"protein_g": 1, "water_ml": 1, "slept_enough": None}).status_code == 422


def test_nobody_sees_someone_elses_workout(person):
    today = today_of(person)
    train(person, today)
    other = sign_up(person, "outra@consta.app")
    save(other, new_draft(other))
    assert other.get("/me").json()["workout"] is None and other.get("/progress").json() == []


def test_the_day(person):
    today = today_of(person)
    log = {"protein_g": 98, "water_ml": 2500, "slept_enough": True}
    assert person.put(f"/days/{today - timedelta(days=1)}", json=log).status_code == 204
    assert person.put(f"/days/{today}", json=log | {"protein_g": 30}).status_code == 204
    now = person.get("/me").json()["today"]
    assert now == {"date": str(today), "due": True, "protein_g": 30, "water_ml": 2500, "slept_enough": True, "protein_yesterday_g": 98}


def test_settings(person):
    settings = {"hidden": ["water"], "remind_hour": 18, "remind": ["sleep"]}
    assert person.put("/me/settings", json=settings).status_code == 204
    assert person.get("/me").json()["settings"] == settings
    assert save(person, new_draft(person, goal="health"))["settings"] == settings  # new answers do not touch them
    assert person.put("/me/settings", json=settings | {"remind_hour": 24}).status_code == 422
    assert sign_up(person, "outra@consta.app").put("/me/settings", json=settings).status_code == 409


def test_health_and_sources_are_public(client):
    assert client.get("/health").json() == {"ok": True}
    assert all(s["url"].startswith("https://doi.org/") for s in client.get("/sources").json().values())
