def next_load(weight: float, reps: list[int], sets: int, max_reps: int, step: float) -> float:
    """Load for the next workout, from what was done in the last one."""
    if len(reps) < sets or not weight:
        return weight
    # A jump over 10% (ACSM 2009) is too much: earn it with 3 extra reps. The 3 is a draft.
    goal = max_reps if step / weight <= 0.10 else max_reps + 3
    return weight + step if min(reps) >= goal else weight


def first_load(weight: float, reps_left: int, step: float) -> float:
    """Load for the next set while the person is still finding their weight: 2 or 3 reps left is right."""
    if reps_left <= 1:
        return max(weight - step, 0)
    return weight + step if reps_left >= 4 else weight
