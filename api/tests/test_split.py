import pytest

from app.engine.split import MUSCLES, split_week

LARGE = {"chest", "back", "shoulders", "quads", "hamstrings"}


@pytest.mark.parametrize("days", [2, 3, 4, 5, 6])
def test_one_workout_per_training_day(days):
    assert len(split_week(days)) == days


@pytest.mark.parametrize("days", [2, 3, 4, 5, 6])
def test_large_muscles_at_least_twice_a_week(days):  # ACSM 2026
    week = split_week(days)
    for muscle in LARGE:
        assert sum(muscle in MUSCLES[kind] for kind in week) >= 2, muscle


@pytest.mark.parametrize("days", [0, 1, 7])
def test_refuses_too_few_days_and_no_rest(days):
    with pytest.raises(ValueError):
        split_week(days)
