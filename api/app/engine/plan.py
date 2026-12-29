from collections.abc import Collection
from itertools import groupby

from app.engine.split import MUSCLES, split_week

LARGE = {"chest", "back", "shoulders", "quads", "hamstrings"}
GRADES = ("won", "tied", "grew", "none")  # best first
MAX_SETS_A_DAY = 26  # draft: about 70 minutes with 2 minutes of rest

# Weekly sets for each large muscle. 10 comes from ACSM 2026; the 6s are a draft.
_WEEKLY_SETS = {"muscle": 10, "strength": 6, "health": 6}
# Extra weekly sets for the muscles the person wants to focus on. Only the calves have a study:
# 12 sets grew more than 6 (Kassiano 2024). The 4 is a draft.
_FOCUS_SETS = {"calves": 6}


def allowed(exercises: list[dict], place: str, pain_areas: list[str]) -> list[dict]:
    return [e for e in exercises if place in e["places"] and not set(e["pain_areas"]) & set(pain_areas)]


def sets_by_day(goal: str, level: str, days: int, focus: Collection[str] = ()) -> list[dict[str, int]]:
    """For each training day, how many sets each muscle gets."""
    week = split_week(days)
    target = 6 if level == "new" else _WEEKLY_SETS[goal]

    def weekly(muscle: str, target: int) -> int:
        return target if muscle in LARGE else (6 if target >= 10 else 4)

    focused = {m: weekly(m, target) + _FOCUS_SETS.get(m, 4) for m in focus}
    while True:
        plan: list[dict[str, int]] = [{} for _ in week]
        for muscle in MUSCLES["full"]:
            sets = focused.get(muscle) or weekly(muscle, target)
            on = [i for i, kind in enumerate(week) if muscle in MUSCLES[kind]]
            on = on[: sets // 2]  # never fewer than 2 sets of a muscle in a day
            for i in on:
                plan[i][muscle] = sets // len(on)
            for i in sorted(on, key=lambda i: sum(plan[i].values()))[: sets % len(on)]:
                plan[i][muscle] += 1  # what is left over goes to the shorter days
        # Two long days cannot hold 10 sets of everything, so the sets drop until the day fits:
        # first the other muscles, down to 6, and only then the focus.
        if max(sum(day.values()) for day in plan) <= MAX_SETS_A_DAY:
            return plan
        if target > 6:
            target -= 2
        else:
            focused = {m: n - 1 for m, n in focused.items()}


def reps(exercise: dict, goal: str) -> tuple[int, int]:
    # 80% of the maximum or more (ACSM 2026) means few reps. 4 to 6 is a draft.
    if goal == "strength" and exercise["compound"]:
        return 4, 6
    return exercise["min_reps"], exercise["max_reps"]


def _pick(exercises: list[dict], sets: int, turn: int, goal: str) -> list[tuple[dict, int]]:
    """Exercises, with their sets, for one muscle in one day. The turn makes the days differ."""

    def rank(e: dict) -> tuple:
        # The priorities come from muscle growth studies. Strength needs the heavy lifts first.
        return goal == "strength" and not e["compound"], e["priority"]

    ranked: list[dict] = []
    for _, group in groupby(sorted(exercises, key=rank), rank):
        same = list(group)
        ranked += same[turn % len(same) :] + same[: turn % len(same)]
    first, *rest = ranked
    # Sitting calf raises lose to standing ones: a weaker version of the same movement only steals sets.
    good = [e for e in rest if e["movement"] != first["movement"] or rank(e) == rank(first)]
    if sets < 5 or not good:
        return [(first, sets)]
    second = next((e for e in good if e["movement"] != first["movement"]), good[0])
    main, other = sorted([first, second], key=lambda e: (rank(e), not e["compound"]))
    return [(main, sets - sets // 2), (other, sets // 2)]


def same_gear(missing: dict, other: dict) -> bool:
    # Without a cable station none of the cable exercises work. Each machine is its own.
    return other["equipment"] == missing["equipment"] != "machine"


def rank_swaps(old: dict, others: list[dict], avoid_gear: bool) -> list[dict]:
    """Best replacement first. When the gym does not have the old one, its gear is probably missing too."""

    def order(e: dict) -> tuple:
        # A missing flat press becomes the flat dumbbell press before the incline, whose study is weaker.
        likeness = (e["movement"] != old["movement"], e["priority"], GRADES.index(e["grade"]))
        return e["refused"], e["same_day"], avoid_gear and same_gear(old, e), likeness, e["id"]

    return sorted(others, key=order)


def build_plan(profile: dict, exercises: list[dict], refused: Collection[int] = ()) -> list[dict]:
    """The whole plan, using only rules. Every muscle needs at least one exercise."""
    options: dict[str, list[dict]] = {}
    for e in allowed(exercises, profile["place"], profile["pain_areas"]):
        options.setdefault(e["muscle"], []).append(e)
    for muscle, found in options.items():
        good = [e for e in found if e["id"] not in refused and e["equipment"] not in profile["missing_equipment"]]
        options[muscle] = good or found  # someone who refused everything still gets a plan to swap from

    weekdays = sorted(profile["weekdays"])
    turns = dict.fromkeys(options, 0)
    plan = []
    goal, focus = profile["goal"], profile["focus"]
    kinds = split_week(len(weekdays))
    for weekday, kind, muscles in zip(weekdays, kinds, sets_by_day(goal, profile["level"], len(weekdays), focus)):
        day = []
        # Large muscles go first, and the focus first among them: tired biceps would spoil the rows.
        for muscle in sorted(MUSCLES[kind], key=lambda m: (m not in LARGE, m not in focus)):
            if muscle not in muscles:
                continue
            for exercise, sets in _pick(options[muscle], muscles[muscle], turns[muscle], goal):
                low, high = reps(exercise, goal)
                day.append({"exercise_id": exercise["id"], "sets": sets, "min_reps": low, "max_reps": high})
            turns[muscle] += 1
        plan.append({"weekday": weekday, "kind": kind, "exercises": day})
    return plan
