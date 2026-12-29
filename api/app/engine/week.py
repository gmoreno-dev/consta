from datetime import date, timedelta

# Which days of the week fit this many workouts, with rest in between. 0 is Monday. A draft.
_SUGGESTED = {2: {0, 3}, 3: {0, 2, 4}, 4: {0, 1, 3, 4}, 5: {0, 1, 2, 3, 4}, 6: {0, 1, 2, 3, 4, 5}}


def due(days: int, trained: set[date], first: date | None, today: date) -> bool:
    """Is today a training day? Who missed one keeps being invited until the week catches up."""
    if today in trained:
        return False
    if first is None:
        return True  # nobody has to wait for Monday to start
    start = max(first, today - timedelta(days=today.weekday()))
    week = [start + timedelta(days=n) for n in range((today - start).days + 1)]
    return len(trained.intersection(week)) < sum(day.weekday() in _SUGGESTED[days] for day in week)
