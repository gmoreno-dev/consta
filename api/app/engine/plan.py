from collections.abc import Collection
from itertools import groupby

from app.engine.split import MUSCLES, split_week

LARGE = {"chest", "back", "shoulders", "quads", "hamstrings"}
RULES = 2  # goes up when a plan made now is better than an old one: whoever has an old one is told
GRADES = ("won", "tied", "grew", "none")  # best first
MAX_SETS_A_DAY = 26  # draft: about 70 minutes with 2 minutes of rest
# Sets of one muscle in one day, up to 4 in each exercise. Near 11 the next set adds no growth that a study
# can see (Remmert 2026). The arms stop before: half of each press and each row already counts for them.
_MAX_IN_A_DAY = {"biceps": 7, "triceps": 7, "calves": 6}
MAX_WEEKLY = 18  # the gain slows down between 18 and 20 (ACSM 2026)

# Weekly sets for each large muscle. 10 comes from ACSM 2026; the 6s are a draft.
_WEEKLY_SETS = {"muscle": 10, "strength": 6, "health": 6}
# Extra weekly sets for the muscles the person wants to focus on. Only the calves have a study:
# 12 sets grew more than 6 (Kassiano 2024). The 4 is a draft.
_FOCUS_SETS = {"calves": 6}


def allowed(exercises: list[dict], place: str, pain_areas: list[str]) -> list[dict]:
    return [e for e in exercises if place in e["places"] and not set(e["pain_areas"]) & set(pain_areas)]


def _total(day: dict[str, int]) -> int:
    return sum(day.values())


def max_in_a_day(muscle: str) -> int:
    return _MAX_IN_A_DAY.get(muscle, 8)


def by_week(plan: list[dict[str, int]]) -> dict[str, int]:
    return {m: sum(day.get(m, 0) for day in plan) for m in MUSCLES["full"]}


def _spread(week: list[str], sets: dict[str, int]) -> list[dict[str, int]]:
    """Every set of the week goes to the shortest day that trains that muscle, so the days end up alike."""
    plan: list[dict[str, int]] = [{} for _ in week]
    left = {}
    for muscle, total in sets.items():
        on = sorted((day for day, kind in zip(plan, week) if muscle in MUSCLES[kind]), key=_total)
        on = on[: total // 2]  # never fewer than 2 sets of a muscle in a day
        for day in on:
            day[muscle] = 2
        left[muscle] = total - 2 * len(on)
    while any(left.values()):
        muscle = max(left, key=left.__getitem__)
        day = min((d for d in plan if muscle in d), key=lambda d: (d[muscle] >= max_in_a_day(muscle), _total(d)))
        day[muscle] += 1
        left[muscle] -= 1
    return plan


def _fill(plan: list[dict[str, int]], least: int, focus: Collection[str]) -> None:
    """More sets grow more muscle, so a short day gets them: first the focus, then who has fewer in the week."""
    week = by_week(plan)
    for day in sorted(plan, key=_total):
        while _total(day) < least:
            open_ = [m for m in day if day[m] < max_in_a_day(m) and week[m] < MAX_WEEKLY]
            if not open_:
                break
            muscle = min(open_, key=lambda m: (m not in focus, week[m]))
            day[muscle] += 1
            week[muscle] += 1


def sets_by_day(goal: str, level: str, days: int, focus: Collection[str] = ()) -> list[dict[str, int]]:
    """For each training day, how many sets each muscle gets."""
    week = split_week(days)
    target = 6 if level == "new" else _WEEKLY_SETS[goal]
    # About 40 minutes for who wants muscle and has trained before, 30 for the others. A draft: nobody goes to the gym for 15.
    least = 15 if goal == "muscle" and level != "new" else 12

    def weekly(muscle: str, target: int) -> int:
        return target if muscle in LARGE else (6 if target >= 10 else 4)

    # The focus adds to what the same week without a focus would give.
    plain = by_week(sets_by_day(goal, level, days)) if focus else {}
    focused = {
        m: min(plain[m] + _FOCUS_SETS.get(m, 4), max_in_a_day(m) * sum(m in MUSCLES[kind] for kind in week), MAX_WEEKLY) for m in focus
    }
    while True:
        plan = _spread(week, {m: focused.get(m) or weekly(m, target) for m in MUSCLES["full"]})
        # Two long days cannot hold 10 sets of everything, so the sets drop until the day fits:
        # first the other muscles, down to 6, and only then the focus.
        if max(map(_total, plan)) <= MAX_SETS_A_DAY:
            _fill(plan, least, focus)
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


def build_plan(answers: dict, exercises: list[dict], refused: Collection[int] = ()) -> list[dict]:
    """The whole plan, using only rules. Every muscle needs at least one exercise."""
    options: dict[str, list[dict]] = {}
    for e in allowed(exercises, answers["place"], answers["pain_areas"]):
        options.setdefault(e["muscle"], []).append(e)
    for muscle, found in options.items():
        good = [e for e in found if e["id"] not in refused and e["equipment"] not in answers["missing_equipment"]]
        options[muscle] = good or found  # someone who refused everything still gets a plan to swap from

    turns = dict.fromkeys(options, 0)
    plan = []
    goal, focus, days = answers["goal"], answers["focus"], answers["days"]
    for kind, muscles in zip(split_week(days), sets_by_day(goal, answers["level"], days, focus)):
        day = []
        # Large muscles go first, and the focus first among them: tired biceps would spoil the rows.
        for muscle in sorted(MUSCLES[kind], key=lambda m: (m not in LARGE, m not in focus)):
            if muscle not in muscles:
                continue
            for exercise, sets in _pick(options[muscle], muscles[muscle], turns[muscle], goal):
                day.append({"exercise_id": exercise["id"], "sets": sets})
            turns[muscle] += 1
        plan.append({"kind": kind, "exercises": day})
    return plan
