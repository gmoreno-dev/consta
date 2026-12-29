def next_load(weight: float, reps: list[int], sets: int, max_reps: int, step: float) -> float:
    """Load for the next workout, from what was done in the last one."""
    if len(reps) < sets or not weight:
        return weight
    # A jump over 10% (ACSM 2009) is too much: earn it with 3 extra reps. The 3 is a draft.
    goal = max_reps if step / weight <= 0.10 else max_reps + 3
    return weight + step if min(reps) >= goal else weight

