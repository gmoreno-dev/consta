from itertools import product

import pytest

from app.engine.plan import LARGE, MAX_SETS_A_DAY, allowed, build_plan, sets_by_day

GOALS, LEVELS, DAYS = ("muscle", "strength", "health"), ("new", "returning", "trained"), (2, 3, 4, 5, 6)
PAIN = ["neck", "shoulder", "elbow", "wrist", "lower_back", "hip", "knee", "ankle"]


@pytest.mark.parametrize("goal,level,days", list(product(GOALS, LEVELS, DAYS)))
def test_weekly_sets_follow_the_guideline(goal, level, days):
    plan = sets_by_day(goal, level, days)
    assert max(sum(day.values()) for day in plan) <= MAX_SETS_A_DAY
    for muscle in LARGE:
        sets = [day[muscle] for day in plan if muscle in day]
        assert len(sets) >= 2 and min(sets) >= 2
        assert 6 <= sum(sets) <= 20
        if goal == "muscle" and level != "new" and days >= 3:
            assert sum(sets) >= 10


@pytest.mark.parametrize("place,days,goal", list(product(("gym", "home_dumbbells"), DAYS, GOALS)))
@pytest.mark.parametrize("pain", [[], ["lower_back"], ["shoulder", "knee"], PAIN])
def test_plan_only_uses_allowed_exercises(conn, place, days, goal, pain):
    exercises = conn.execute("select * from exercises order by id").fetchall()
    ok = {e["id"]: e for e in allowed(exercises, place, pain)}
    assert not any(set(e["pain_areas"]) & set(pain) for e in ok.values())
    profile = {"goal": goal, "level": "trained", "place": place, "weekdays": range(days), "pain_areas": pain}
    plan = build_plan(profile, exercises)
    for day, expected in zip(plan, sets_by_day(goal, "trained", days), strict=True):
        ids = [e["exercise_id"] for e in day["exercises"]]
        assert len(ids) == len(set(ids)) and set(ids) <= set(ok)
        done: dict[str, int] = {}
        for e in day["exercises"]:
            muscle = ok[e["exercise_id"]]["muscle"]
            done[muscle] = done.get(muscle, 0) + e["sets"]
        assert done == expected


def test_a_day_never_repeats_the_same_movement(conn):
    exercises = conn.execute("select * from exercises order by id").fetchall()
    name = {e["id"]: e["name"] for e in exercises}
    profile = {"goal": "muscle", "level": "trained", "place": "gym", "weekdays": range(5), "pain_areas": []}
    for day in build_plan(profile, exercises):
        first_words = [name[e["exercise_id"]].split()[0] for e in day["exercises"]]
        assert first_words.count("Puxada") <= 1 and first_words.count("Remada") <= 1
        assert not {"Stiff", "Terra"} <= set(first_words)
