from datetime import date, timedelta
from typing import Annotated

from fastapi import APIRouter, HTTPException
from psycopg.types.json import Jsonb
from pydantic import AfterValidator, BaseModel, Field

from app.account import User
from app.db import Db
from app.me import get_profile, plan_days
from app.meals import Slot

router = APIRouter()


class Set(BaseModel):
    exercise_id: int
    number: Annotated[int, Field(ge=1, le=10)]
    weight_kg: Annotated[float, Field(ge=0, le=999)]
    reps: Annotated[int, Field(ge=0, le=100)]
    reps_left: Annotated[int, Field(ge=0, le=10)] | None = None


def _no_repeats(sets: list[Set]) -> list[Set]:
    if len({(s.exercise_id, s.number) for s in sets}) < len(sets):
        raise ValueError("série repetida")
    return sets


class Workout(BaseModel):
    day: Annotated[int, Field(ge=0, le=5)]  # which one of the plan: 0 is A
    sets: Annotated[list[Set], Field(max_length=200), AfterValidator(_no_repeats)]
    finished: bool


class Log(BaseModel):
    protein_g: Annotated[int, Field(ge=0, le=1000)]
    water_ml: Annotated[int, Field(ge=0, le=20000)]
    slept_enough: bool | None
    eaten: dict[Slot, Annotated[int, Field(ge=0, le=500)]] = {}  # the meals already done, and the protein each one added
    cardio_min: Annotated[int, Field(ge=0, le=1440)] = 0


def _check_date(day: date, user: dict) -> None:
    # A phone without internet may send days later, and one that travels may be in tomorrow.
    if not user["today"] - timedelta(days=30) <= day <= user["today"] + timedelta(days=1):
        raise HTTPException(422, "Confere a data do seu aparelho.")


@router.put("/workouts/{day}", status_code=204)
def save_workout(day: date, workout: Workout, user: User, db: Db):
    """The whole workout of that day, every time. A resend changes nothing, and one that arrives late repairs what was lost."""
    _check_date(day, user)
    profile = get_profile(db, user)
    if profile["needs_clearance"] and not profile["cleared_at"]:
        raise HTTPException(403, "Antes do treino, confirma que um médico liberou você.")
    if not workout.sets:  # opened by mistake: it must not take the turn of the next one
        db.execute("delete from workouts where user_id = %s and local_date = %s", [user["id"], day])
        return
    known = {e["id"] for e in db.execute("select id from exercises")}
    if not known.issuperset(s.exercise_id for s in workout.sets):
        raise HTTPException(422, "Tem um exercício que a Consta não conhece.")
    days = plan_days(db, user["id"])
    saved = db.execute(
        """insert into workouts (user_id, plan_day_id, local_date, finished_at)
           values (%s, %s, %s, case when %s then now() end)
           on conflict (user_id, local_date) do update set plan_day_id = excluded.plan_day_id,
             finished_at = case when excluded.finished_at is not null then coalesce(workouts.finished_at, now()) end
           returning id""",
        [user["id"], days[workout.day]["id"] if workout.day < len(days) else None, day, workout.finished],
    ).fetchone()
    db.execute("delete from workout_sets where workout_id = %s", [saved["id"]])
    db.cursor().executemany(
        """insert into workout_sets (workout_id, exercise_id, set_number, weight_kg, reps, reps_left)
           values (%(workout)s, %(exercise_id)s, %(number)s, %(weight_kg)s, %(reps)s, %(reps_left)s)""",
        [s.model_dump() | {"workout": saved["id"]} for s in workout.sets],
    )


@router.put("/days/{day}", status_code=204)
def save_day(day: date, log: Log, user: User, db: Db):
    """Totals, not increments: sending the same thing twice changes nothing."""
    _check_date(day, user)
    db.execute(
        """insert into daily_logs (user_id, local_date, protein_g, water_ml, slept_enough, eaten, cardio_min)
           values (%(user)s, %(day)s, %(protein_g)s, %(water_ml)s, %(slept_enough)s, %(eaten)s, %(cardio_min)s)
           on conflict (user_id, local_date) do update set protein_g = excluded.protein_g, water_ml = excluded.water_ml,
             slept_enough = excluded.slept_enough, eaten = excluded.eaten, cardio_min = excluded.cardio_min""",
        log.model_dump() | {"user": user["id"], "day": day, "eaten": Jsonb(log.eaten)},
    )


WEEKS = 4  # how far back the person can look at a week, and fix a day


@router.get("/progress")
def progress(user: User, db: Db):
    """How it is going, oldest first: the loads and the weight of the last year, and each day of the last weeks."""
    ask = {"id": user["id"], "year": user["today"] - timedelta(days=365), "weeks": user["today"] - timedelta(days=7 * WEEKS)}
    return {
        # The heaviest load of each exercise in each workout.
        "loads": db.execute(
            """select distinct on (w.local_date, s.exercise_id) s.exercise_id, w.local_date as date, s.weight_kg as kg,
                      array_agg(s.reps order by s.set_number) as reps
               from workouts w join workout_sets s on s.workout_id = w.id
               where w.user_id = %(id)s and w.local_date > %(year)s
               group by w.local_date, s.exercise_id, s.weight_kg order by w.local_date, s.exercise_id, s.weight_kg desc""",
            ask,
        ).fetchall(),
        "weights": db.execute(
            "select local_date as date, weight_kg as kg from weights where user_id = %(id)s and local_date > %(year)s order by 1", ask
        ).fetchall(),
        "days": db.execute(
            """select local_date as date, protein_g, water_ml, slept_enough, eaten, cardio_min
               from daily_logs where user_id = %(id)s and local_date > %(weeks)s order by 1""",
            ask,
        ).fetchall(),
        "workouts": db.execute(
            """select w.local_date as date, d.kind, json_object_agg(m.muscle, m.sets) as sets
               from workouts w left join plan_days d on d.id = w.plan_day_id
                 join lateral (select e.muscle, count(*) as sets from workout_sets s join exercises e on e.id = s.exercise_id
                               where s.workout_id = w.id group by e.muscle) m on true
               where w.user_id = %(id)s and w.local_date > %(weeks)s group by w.id, d.kind order by 1""",
            ask,
        ).fetchall(),
    }
