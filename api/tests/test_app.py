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
    exercises = client.get("/catalog").json()["exercises"]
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
    assert [p["kg"] for p in person.get("/progress").json()["loads"] if p["exercise_id"] == bench] == [60, 99]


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
    assert len({p["exercise_id"] for p in person.get("/progress").json()["loads"]}) == len(saved["days"][0]["exercises"])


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
    assert other.get("/me").json()["workout"] is None and other.get("/progress").json()["loads"] == []


def test_the_day(person):
    today = today_of(person)
    log = {"protein_g": 98, "water_ml": 2500, "slept_enough": True}
    assert person.put(f"/days/{today - timedelta(days=1)}", json=log).status_code == 204
    assert person.put(f"/days/{today}", json=log | {"protein_g": 30}).status_code == 204
    now = person.get("/me").json()["today"]
    assert now["date"] == str(today) and now["due"] is True and now["protein_yesterday_g"] == 98
    assert now["protein_g"] == 30 and now["water_ml"] == 2500 and now["slept_enough"] is True
    assert now["eaten"] == {} and now["cardio_min"] == now["cardio_before"] == 0
    person.put(f"/days/{today}", json=log | {"eaten": {"lunch": 28}, "cardio_min": 20})
    for ago, minutes in ((6, 30), (7, 99)):  # a week ago already left the week
        person.put(f"/days/{today - timedelta(days=ago)}", json=log | {"cardio_min": minutes})
    now = person.get("/me").json()["today"]
    assert now["eaten"] == {"lunch": 28} and now["cardio_min"] == 20 and now["cardio_before"] == 30
    assert person.put(f"/days/{today}", json=log | {"eaten": {"brunch": 28}}).status_code == 422


def test_settings(person):
    first = person.get("/me").json()["settings"]
    assert first["rest_seconds"] == 120 and first["cardio"] is None and first["meals"] is None and first["hours"]["lunch"] == 12
    settings = {
        "hidden": ["water"], "remind_hour": 18, "remind": ["sleep"], "rest_seconds": 90, "sound": False, "cardio": True,
        "hours": {"breakfast": 6, "lunch": 13, "snack": 15, "dinner": 21, "sleep": 23}, "avoid": ["egg", "fish"],
        "meals": {slot: {"meal": 7, "portions": 2} for slot in ("breakfast", "lunch", "snack", "dinner")},
    }  # fmt: skip
    assert person.put("/me/settings", json=settings).status_code == 204
    assert person.get("/me").json()["settings"] == settings
    for wrong in ({"meals": {"lunch": {"meal": 7, "portions": 2}}}, {"meals": {s: {"meal": 999, "portions": 1} for s in settings["meals"]}},
                  {"rest_seconds": 5}, {"avoid": ["<b>"]}, {"hours": {"lunch": 24}}):  # fmt: skip
        assert person.put("/me/settings", json=settings | wrong).status_code == 422
    assert save(person, new_draft(person, goal="health"))["settings"] == settings  # new answers do not touch them
    assert person.put("/me/settings", json=settings | {"remind_hour": 24}).status_code == 422
    assert sign_up(person, "outra@consta.app").put("/me/settings", json=settings).status_code == 409


def test_health_and_sources_are_public(client):
    assert client.get("/health").json() == {"ok": True}
    assert all(s["url"].startswith("https://doi.org/") for s in client.get("/catalog").json()["sources"].values())


def test_the_weight_has_a_history(person, conn):
    weights = lambda: [w["kg"] for w in person.get("/progress").json()["weights"]]
    assert weights() == [70]
    conn.execute("update weights set local_date = local_date - 7")
    save(person, new_draft(person))  # the same weight again is not news
    assert weights() == [70]
    assert save(person, new_draft(person, weight_kg=71.5))["answers"]["weight_kg"] == 71.5
    save(person, new_draft(person, weight_kg=72))  # corrected on the same day
    assert weights() == [70, 72]


def test_the_week(person):
    today = today_of(person)
    train(person, today - timedelta(days=2))
    person.put(f"/days/{today - timedelta(days=1)}", json={"protein_g": 98, "water_ml": 2500, "slept_enough": False})
    train(person, today - timedelta(days=30))  # too long ago
    week = person.get("/progress").json()
    assert [d["date"] for d in week["days"]] == [str(today - timedelta(days=1))]
    assert [(w["date"], w["kind"]) for w in week["workouts"]] == [(str(today - timedelta(days=2)), "chest_triceps")]
    assert week["workouts"][0]["sets"] == {"chest": 8, "triceps": 7}


def test_three_workouts_without_growing(person):
    today = today_of(person)
    bench = person.get("/me").json()["days"][0]["exercises"][0]["exercise_id"]

    def lift(ago, kg, reps):
        train(person, today - timedelta(days=ago), sets=[{"exercise_id": bench, "number": 1, "weight_kg": kg, "reps": reps}])
        return person.get("/me").json()["last"][str(bench)]["stuck"]

    assert [lift(20, 60, 9), lift(18, 60, 8), lift(16, 60, 9)] == [False, False, True]
    assert lift(14, 60, 10) is False  # one more rep is growing
    assert lift(12, 55, 10) is False  # and so is starting again with less


def test_an_old_plan_can_get_better(person):
    rules = person.get("/catalog").json()["rules"]
    draft = new_draft(person)
    assert draft["rules"] == rules and save(person, draft)["rules"] == rules
    assert save(person, draft | {"rules": 1})["rules"] == 1
    assert person.put("/me/plan", json=draft | {"rules": rules + 1}).status_code == 422
    assert person.get("/me").json()["workouts"] == 0
