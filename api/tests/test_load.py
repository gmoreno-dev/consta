import pytest

from app.engine.load import first_load, next_load
from app.engine.targets import protein_done, protein_target, water_target_ml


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


@pytest.mark.parametrize("reps_left,expected", [(0, 38), (1, 38), (2, 40), (3, 40), (4, 42)])
def test_first_load(reps_left, expected):
    assert first_load(40, reps_left, step=2) == expected


def test_targets():
    assert protein_target(70) == 112
    assert protein_done(98, 70) and not protein_done(97, 70)
    assert [water_target_ml(s) for s in ("male", "female", None)] == [2500, 2000, 2000]
