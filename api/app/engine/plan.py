from app.engine.split import MUSCLES, split_week

LARGE = {"chest", "back", "shoulders", "quads", "hamstrings"}
MAX_SETS_A_DAY = 26  # draft: about 70 minutes with 2 minutes of rest

# Weekly sets for each large muscle. 10 comes from ACSM 2026; the 6s are a draft.
_WEEKLY_SETS = {"muscle": 10, "strength": 6, "health": 6}

def allowed(exercises: list[dict], place: str, pain_areas: list[str]) -> list[dict]:
    return [e for e in exercises if place in e["places"] and not set(e["pain_areas"]) & set(pain_areas)]


def sets_by_day(goal: str, level: str, days: int) -> list[dict[str, int]]:
    """For each training day, how many sets each muscle gets."""
    week = split_week(days)
    target = 6 if level == "new" else _WEEKLY_SETS[goal]
    while True:
        plan: list[dict[str, int]] = [{} for _ in week]
        for muscle in MUSCLES["full"]:
            sets = target if muscle in LARGE else (6 if target >= 10 else 4)
            on = [i for i, kind in enumerate(week) if muscle in MUSCLES[kind]]
            on = on[: sets // 2]  # never fewer than 2 sets of a muscle in a day
            for n, i in enumerate(on):
                plan[i][muscle] = sets // len(on) + (n < sets % len(on))
        # Two long days cannot hold 10 sets of everything, so the target drops until the day fits.
        if max(sum(day.values()) for day in plan) <= MAX_SETS_A_DAY:
            return plan
        target -= 2


def reps(exercise: dict, goal: str) -> tuple[int, int]:
    # 80% of the maximum or more (ACSM 2026) means few reps. 4 to 6 is a draft.
    if goal == "strength" and exercise["compound"]:
        return 4, 6
    return exercise["min_reps"], exercise["max_reps"]


def _pick(exercises: list[dict], sets: int, turn: int) -> list[tuple[dict, int]]:
    """Exercises, with their sets, for one muscle in one day. The turn makes the days differ."""
    compound = [e for e in exercises if e["compound"]]
    isolated = [e for e in exercises if not e["compound"]]
    main = compound or isolated
    if sets < 5 or len(exercises) == 1:
        return [(main[turn % len(main)], sets)]
    if compound and isolated:
        return [(compound[turn % len(compound)], sets - 2), (isolated[turn % len(isolated)], 2)]
    return [(main[2 * turn % len(main)], sets - 2), (main[(2 * turn + 1) % len(main)], 2)]


def build_plan(profile: dict, exercises: list[dict]) -> list[dict]:
    """The whole plan, using only rules. Every muscle needs at least one allowed exercise."""
    options: dict[str, list[dict]] = {}
    for e in allowed(exercises, profile["place"], profile["pain_areas"]):
        options.setdefault(e["muscle"], []).append(e)

    weekdays = sorted(profile["weekdays"])
    turns = dict.fromkeys(options, 0)
    plan = []
    kinds = split_week(len(weekdays))
    for weekday, kind, muscles in zip(weekdays, kinds, sets_by_day(profile["goal"], profile["level"], len(weekdays))):
        day = []
        for muscle in MUSCLES[kind]:
            if muscle not in muscles:
                continue
            for exercise, sets in _pick(options[muscle], muscles[muscle], turns[muscle]):
                low, high = reps(exercise, profile["goal"])
                day.append({"exercise_id": exercise["id"], "sets": sets, "min_reps": low, "max_reps": high})
            turns[muscle] += 1
        plan.append({"weekday": weekday, "kind": kind, "exercises": day})
    return plan
