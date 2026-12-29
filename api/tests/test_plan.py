from itertools import combinations, product

import pytest

from app.engine.plan import LARGE, MAX_SETS_A_DAY, allowed, build_plan, by_week, max_in_a_day, rank_swaps, sets_by_day
from app.engine.split import MUSCLES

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


@pytest.mark.parametrize("goal,level,days", list(product(GOALS, LEVELS, DAYS)))
def test_focus_gets_more_and_the_rest_keeps_enough(goal, level, days):
    plain = by_week(sets_by_day(goal, level, days))
    for size in (1, 2, 3):
        for focus in combinations(MUSCLES["full"], size):
            plan = sets_by_day(goal, level, days, focus)
            assert max(sum(day.values()) for day in plan) <= MAX_SETS_A_DAY
            week = by_week(plan)
            assert all(week[m] >= (6 if m in LARGE else 4) for m in week)
            assert all(week[m] <= 20 for m in week)
            if days >= 3:
                most = {m: max_in_a_day(m) * sum(m in day for day in plan) for m in focus}
                assert all(week[m] > plain[m] or week[m] == most[m] for m in focus)


def test_focus_on_calves_reaches_the_twelve_sets_of_the_study():
    assert by_week(sets_by_day("muscle", "trained", 4, ["biceps", "chest", "calves"])) == {
        "chest": 14, "back": 10, "shoulders": 10, "triceps": 6, "biceps": 10, "quads": 10, "hamstrings": 10, "calves": 12,
    }  # fmt: skip


@pytest.mark.parametrize("goal,level,days", list(product(GOALS, LEVELS, DAYS)))
def test_no_workout_is_too_short_or_too_much_for_one_muscle(goal, level, days):
    for focus in [(), *combinations(MUSCLES["full"], 3)]:
        for day in sets_by_day(goal, level, days, focus):
            assert sum(day.values()) >= (15 if goal == "muscle" and level != "new" else 12)
            assert all(2 <= sets <= max_in_a_day(m) for m, sets in day.items())


@pytest.mark.parametrize("place,days,goal", list(product(("gym", "home_dumbbells"), DAYS, GOALS)))
@pytest.mark.parametrize("pain", [[], ["lower_back"], ["shoulder", "knee"], PAIN])
def test_plan_only_uses_allowed_exercises(conn, place, days, goal, pain):
    exercises = conn.execute("select * from exercises order by id").fetchall()
    ok = {e["id"]: e for e in allowed(exercises, place, pain)}
    assert not any(set(e["pain_areas"]) & set(pain) for e in ok.values())
    profile = {"goal": goal, "level": "trained", "place": place, "days": days, "pain_areas": pain, "focus": [], "missing_equipment": []}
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
    profile = {"goal": "muscle", "level": "trained", "place": "gym", "days": 5, "pain_areas": [], "focus": [], "missing_equipment": []}
    for day in build_plan(profile, exercises):
        first_words = [name[e["exercise_id"]].split()[0] for e in day["exercises"]]
        assert first_words.count("Puxada") <= 1 and first_words.count("Remada") <= 1
        assert not {"Stiff", "Terra"} <= set(first_words)


def test_the_plan_follows_the_studies(conn):
    exercises = conn.execute("select * from exercises order by id").fetchall()
    name = {e["id"]: e["name"] for e in exercises}
    profile = {"goal": "muscle", "level": "trained", "place": "gym", "days": 4, "pain_areas": [], "focus": ["calves"]}
    profile["missing_equipment"] = []

    def names(refused=(), **change):
        gone = [e["id"] for e in exercises if e["name"] in refused]
        return {name[e["exercise_id"]] for day in build_plan(profile | change, exercises, gone) for e in day["exercises"]}

    plan = names()
    assert {"Cadeira flexora", "Panturrilha em pé", "Tríceps na polia acima da cabeça", "Cadeira extensora"} <= plan
    assert {"Rosca inclinada", "Rosca Scott", "Elevação lateral"} <= plan
    assert not {"Mesa flexora", "Panturrilha sentado"} & plan  # both lost
    assert "Panturrilha em pé com halter" in names(refused=["Panturrilha em pé"])
    gear = {e["name"]: e["equipment"] for e in exercises}
    assert {gear[n] for n in names(missing_equipment=["cable", "machine", "barbell"])} == {"dumbbell"}
    assert "Desenvolvimento" in names(goal="strength")  # strength starts with the heavy lifts
    assert names(refused=list(name.values())) == plan  # nothing left: still a plan to swap from


@pytest.mark.parametrize(
    "missing,best",
    [
        ("Panturrilha em pé", "Panturrilha em pé com halter"),
        ("Cadeira flexora", "Mesa flexora"),
        ("Leg press", "Agachamento livre"),
        ("Supino reto", "Supino com halteres"),
        ("Tríceps na polia acima da cabeça", "Tríceps francês"),  # and no other cable exercise
        ("Puxada na frente", "Remada curvada"),
    ],
)
def test_best_swap_does_not_need_the_missing_gear(conn, missing, best):
    exercises = conn.execute("select *, false as refused, false as same_day from exercises").fetchall()
    old = next(e for e in exercises if e["name"] == missing)
    others = [e for e in exercises if e["muscle"] == old["muscle"] and e is not old and "gym" in e["places"]]
    assert rank_swaps(old, others, avoid_gear=True)[0]["name"] == best
