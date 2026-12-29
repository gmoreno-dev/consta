# Large muscles come first: they are trained while the person is fresh.
_UPPER = ("chest", "back", "shoulders", "triceps", "biceps")
_LOWER = ("quads", "hamstrings", "calves")

MUSCLES = {
    "full": ("quads", "chest", "back", "hamstrings", "shoulders", "triceps", "biceps", "calves"),
    "upper": _UPPER,
    "lower": _LOWER,
    "chest_triceps": ("chest", "triceps"),
    "back_biceps": ("back", "biceps"),
    "legs": _LOWER,
    "legs_shoulders": ("quads", "hamstrings", "shoulders", "calves"),
    "push": ("chest", "shoulders", "triceps"),
    "pull": ("back", "biceps"),
}

_WEEKS = {
    2: ["full", "full"],
    3: ["full", "full", "full"],
    4: ["upper", "lower", "upper", "lower"],
    5: ["chest_triceps", "back_biceps", "legs", "upper", "legs_shoulders"],
    6: ["push", "pull", "legs", "push", "pull", "legs"],
}


def split_week(days: int) -> list[str]:
    """Kinds of workout, in order, for someone who trains this many days a week."""
    if days not in _WEEKS:
        raise ValueError("train from 2 to 6 days a week")
    return _WEEKS[days]
