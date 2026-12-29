from typing import Annotated

from fastapi import APIRouter, HTTPException, Path
from pydantic import BaseModel, Field

from app.account import User
from app.db import Db
from app.engine.load import first_load, next_load
from app.engine.targets import protein_done, protein_target, water_target_ml
from app.plans import get_profile

router = APIRouter()


class Start(BaseModel):
    plan_day_id: int | None = None  # empty: the next one in line


class Set(BaseModel):
    weight_kg: Annotated[float, Field(ge=0, le=999)]
    reps: Annotated[int, Field(ge=0, le=100)]
    reps_left: Annotated[int, Field(ge=0, le=10)] | None = None


class Day(BaseModel):
    # New totals, not increments: sending the same thing twice changes nothing.
    protein_g: Annotated[int, Field(ge=0, le=1000)] | None = None
    water_ml: Annotated[int, Field(ge=0, le=20000)] | None = None
    slept_enough: bool | None = None


def _last_time(db: Db, user: dict, exercise_id: int) -> dict | None:
    """Heaviest load of the last workout before today that had this exercise, with its reps."""
    return db.execute(
        """select w.local_date, s.weight_kg, array_agg(s.reps order by s.set_number) as reps
           from workouts w join workout_sets s on s.workout_id = w.id
           where w.user_id = %s and s.exercise_id = %s and w.local_date < %s
           group by w.local_date, s.weight_kg order by w.local_date desc, s.weight_kg desc limit 1""",
        [user["id"], exercise_id, user["today"]],
    ).fetchone()


def _next_day(db: Db, user: dict) -> dict | None:
    """The day after the last one trained, whatever today is: who misses Monday finds Monday's workout on Tuesday."""
    return db.execute(
        """with days as (
             select d.* from plan_days d join plans p on p.id = d.plan_id where p.user_id = %(user)s and p.active),
           last as (
             select d.weekday from workouts w join plan_days d on d.id = w.plan_day_id
             where w.user_id = %(user)s and w.local_date < %(today)s and exists (select from workout_sets s where s.workout_id = w.id)
             order by w.local_date desc limit 1)
           select id, kind from days order by weekday <= coalesce((select weekday from last), -1), weekday limit 1""",
        {"user": user["id"], "today": user["today"]},
    ).fetchone()


def _own_workout(db: Db, user: dict, workout_id: int) -> dict:
    workout = db.execute(
        "select * from workouts where id = %s and user_id = %s", [workout_id, user["id"]]
    ).fetchone()
    if not workout:
        raise HTTPException(404, "Treino não encontrado.")
    return workout


@router.post("/workouts")
def start_workout(start: Start, user: User, db: Db):
    """Starts today's workout, or returns the one already started."""
    if start.plan_day_id is None:
        day = _next_day(db, user)
    else:
        day = db.execute(
            "select d.id from plan_days d join plans p on p.id = d.plan_id where p.user_id = %s and p.active and d.id = %s",
            [user["id"], start.plan_day_id],
        ).fetchone()
    workout = db.execute(
        "select * from workouts where user_id = %s and local_date = %s", [user["id"], user["today"]]
    ).fetchone()
    if not workout:
        if not day:
            raise HTTPException(404, "Esse treino não está na sua ficha.")
        workout = db.execute(
            """insert into workouts (user_id, plan_day_id, local_date) values (%s, %s, %s)
               on conflict (user_id, local_date) do update set local_date = excluded.local_date returning *""",
            [user["id"], day["id"], user["today"]],
        ).fetchone()

    exercises = db.execute(
        """select e.id, e.name, e.muscle, e.equipment, e.step_kg, x.sets, x.min_reps, x.max_reps
           from plan_exercises x join exercises e on e.id = x.exercise_id
           where x.plan_day_id = %s order by x.position""",
        [workout["plan_day_id"]],
    ).fetchall()
    for e in exercises:
        e["last"] = last = _last_time(db, user, e["id"])
        # Without history there is no honest number to show: the person finds the load.
        e["suggested_kg"] = last and next_load(last["weight_kg"], last["reps"], e["sets"], e["max_reps"], e["step_kg"])
    done = db.execute(
        """select s.exercise_id, e.name, s.set_number, s.weight_kg, s.reps, s.reps_left
           from workout_sets s join exercises e on e.id = s.exercise_id
           where s.workout_id = %s order by s.exercise_id, s.set_number""",
        [workout["id"]],
    ).fetchall()
    return {
        "id": workout["id"],
        "date": workout["local_date"],
        "finished_at": workout["finished_at"],
        "exercises": exercises,
        "sets": done,
    }


@router.put("/workouts/{workout_id}/sets/{exercise_id}/{number}")
def save_set(workout_id: int, exercise_id: int, number: Annotated[int, Path(ge=1, le=10)], done: Set, user: User, db: Db):
    """Saves one set. Sending it again replaces it, so a bad connection never duplicates."""
    _own_workout(db, user, workout_id)
    exercise = db.execute("select step_kg from exercises where id = %s", [exercise_id]).fetchone()
    if not exercise:
        raise HTTPException(404, "Exercício não encontrado.")
    db.execute(
        """insert into workout_sets values (%s, %s, %s, %s, %s, %s)
           on conflict (workout_id, exercise_id, set_number)
           do update set weight_kg = excluded.weight_kg, reps = excluded.reps, reps_left = excluded.reps_left""",
        [workout_id, exercise_id, number, done.weight_kg, done.reps, done.reps_left],
    )
    weight = done.weight_kg
    if done.reps_left is not None and not _last_time(db, user, exercise_id):
        weight = first_load(weight, done.reps_left, exercise["step_kg"])
    return {"next_set_kg": weight}


@router.post("/workouts/{workout_id}/finish", status_code=204)
def finish_workout(workout_id: int, user: User, db: Db):
    _own_workout(db, user, workout_id)
    db.execute("update workouts set finished_at = coalesce(finished_at, now()) where id = %s", [workout_id])


@router.get("/workouts")
def list_workouts(user: User, db: Db):
    return db.execute(
        """select w.id, w.local_date as date, w.finished_at, d.kind
           from workouts w left join plan_days d on d.id = w.plan_day_id
           where w.user_id = %s order by w.local_date desc limit 400""",
        [user["id"]],
    ).fetchall()


@router.get("/exercises/{exercise_id}/progress")
def progress(exercise_id: int, user: User, db: Db):
    return db.execute(
        """select w.local_date as date, max(s.weight_kg) as weight_kg, array_agg(s.reps order by s.set_number) as reps
           from workouts w join workout_sets s on s.workout_id = w.id
           where w.user_id = %s and s.exercise_id = %s
           group by w.local_date order by w.local_date""",
        [user["id"], exercise_id],
    ).fetchall()


@router.get("/today")
def today(user: User, db: Db):
    profile = get_profile(db, user["id"])
    log = db.execute(
        "select protein_g, water_ml, slept_enough from daily_logs where user_id = %s and local_date = %s",
        [user["id"], user["today"]],
    ).fetchone() or {"protein_g": 0, "water_ml": 0, "slept_enough": None}
    workout = db.execute(
        """select d.kind, w.finished_at from workouts w left join plan_days d on d.id = w.plan_day_id
           where w.user_id = %s and w.local_date = %s""",
        [user["id"], user["today"]],
    ).fetchone()
    training_day = user["today"].weekday() in profile["weekdays"]
    water = water_target_ml(profile["sex"])
    return {
        "date": user["today"],
        "training_day": training_day,
        "workout": workout or _next_day(db, user),
        "protein": {"g": log["protein_g"], "target_g": protein_target(profile["weight_kg"])},
        "water": {"ml": log["water_ml"], "target_ml": water},
        "done": {
            "workout": bool(workout and workout["finished_at"]) or not training_day,  # a rest day counts as done
            "protein": protein_done(log["protein_g"], profile["weight_kg"]),
            "water": log["water_ml"] >= water,
            "sleep": log["slept_enough"] is True,
        },
    }


@router.patch("/today")
def update_today(changes: Day, user: User, db: Db):
    db.execute(
        """insert into daily_logs (user_id, local_date, protein_g, water_ml, slept_enough)
           values (%(user)s, %(today)s, coalesce(%(protein_g)s, 0), coalesce(%(water_ml)s, 0), %(slept_enough)s)
           on conflict (user_id, local_date) do update set
             protein_g = coalesce(%(protein_g)s, daily_logs.protein_g),
             water_ml = coalesce(%(water_ml)s, daily_logs.water_ml),
             slept_enough = coalesce(%(slept_enough)s, daily_logs.slept_enough)""",
        changes.model_dump() | {"user": user["id"], "today": user["today"]},
    )
    return today(user, db)
