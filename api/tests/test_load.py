import pytest

from app.engine.load import next_load


@pytest.mark.parametrize(
    "weight,reps,step,expected",
    [
        (60, [12, 12, 12], 2.5, 62.5),
        (60, [12, 12, 11], 2.5, 60),  # one set short of the top
        (60, [12, 12], 2.5, 60),  # skipped a set
        (10, [12, 12, 12], 2, 10),  # 2 kg would be a 20% jump...
        (10, [15, 15, 15], 2, 12),  # ...so it takes 3 more reps
        (20, [12, 12, 12], 2, 22),  # exactly 10% is fine
        (0, [12, 12, 12], 2, 0),
    ],
)
def test_next_load(weight, reps, step, expected):
    assert next_load(weight, reps, sets=3, max_reps=12, step=step) == expected

