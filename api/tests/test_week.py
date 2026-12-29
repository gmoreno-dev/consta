from datetime import date, timedelta

import pytest

from app.engine.week import due

MONDAY = date(2026, 12, 28)


def days(*numbers):
    return {MONDAY + timedelta(days=n) for n in numbers}


@pytest.mark.parametrize(
    "a_week,trained,first,today,expected",
    [
        (4, (), None, 2, True),  # nobody has to wait for Monday to start
        (4, (0,), 0, 0, False),  # already trained today
        (4, (0, 1), 0, 2, False),  # Wednesday is for resting
        (4, (0,), 0, 2, True),  # missed Tuesday: Wednesday makes up for it
        (4, (0, 1, 3, 4), 0, 6, False),  # the week is closed
        (4, (2,), 2, 3, False),  # started on Wednesday: what came before does not count
        (4, (2,), 2, 4, True),
        (2, (-3,), -30, 0, True),  # last week does not pay for this one
        (6, (0, 1, 2, 3, 4, 5), 0, 6, False),
    ],
)
def test_training_days(a_week, trained, first, today, expected):
    start = first if first is None else MONDAY + timedelta(days=first)
    assert due(a_week, days(*trained), start, MONDAY + timedelta(days=today)) is expected
