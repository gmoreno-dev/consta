def stuck(times: list[dict]) -> bool:
    """Three workouts with the same load and no extra rep. The three is a draft. The newest one comes first."""
    return len(times) == 3 and len({t["kg"] for t in times}) == 1 and sum(times[0]["reps"]) <= sum(times[2]["reps"])


def next_load(weight: float, reps: list[int], sets: int, max_reps: int, step: float) -> float:
    """Load for the next workout, from what was done in the last one."""
    if len(reps) < sets or not weight:
        return weight
    # A jump over 10% (ACSM 2009) is too much: earn it with 3 extra reps. The 3 is a draft.
    goal = max_reps if step / weight <= 0.10 else max_reps + 3
    return weight + step if min(reps) >= goal else weight

