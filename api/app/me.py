"""Everything the app keeps in the phone, in one trip, and the ways to change it."""

from datetime import date, timedelta
from itertools import groupby
from typing import Annotated, Literal
from zoneinfo import available_timezones

from fastapi import APIRouter, HTTPException
from psycopg.types.json import Jsonb
from pydantic import AfterValidator, BaseModel, Field

from app.account import User
from app.db import Db
from app.engine.food import check
from app.engine.load import next_load, stuck
from app.engine.plan import RULES
from app.engine.week import due
from app.plans import Draft, check_ids, get_exercises, with_reps
from app.public import food_open

router = APIRouter()
Habit = Literal["protein", "water", "sleep"]
Hour = Annotated[int, Field(ge=0, le=23)]


def _known_timezone(name: str) -> str:
    if name not in available_timezones():
        raise ValueError("fuso horário desconhecido")
    return name


class SavedDraft(Draft):
    cleared: bool = False  # the person says a doctor cleared them to train
    timezone: Annotated[str, AfterValidator(_known_timezone)] = "America/Sao_Paulo"
    rules: Annotated[int, Field(ge=1, le=RULES)] = 1  # the version that made this plan


class Hours(BaseModel):
    breakfast: Hour = 7
    morning: Hour = 10
    lunch: Hour = 12
    snack: Hour = 16
    dinner: Hour = 20
    supper: Hour = 21
    sleep: Hour = 22


class Settings(BaseModel):
    hidden: set[Habit] = set()
    remind_hour: Hour | None = None  # when they train
    remind: set[Habit] = set()
    hours: Hours = Hours()
    rest_seconds: Annotated[int, Field(ge=30, le=300)] = 120
    sound: bool = True
    cardio: bool | None = None  # empty: only for who chose health


def get_profile(db: Db, user: dict) -> dict:
    profile = db.execute("select * from profiles where user_id = %s", [user["id"]]).fetchone()
    if not profile:
        raise HTTPException(409, "Responde as perguntas primeiro.")
    return profile


def plan_days(db: Db, user_id: int) -> list[dict]:
    """The active plan, in the order of the line."""
    return db.execute(
        """select d.id, d.position, d.kind,
                  json_agg(json_build_object('exercise_id', x.exercise_id, 'sets', x.sets) order by x.position) as exercises
           from plans p join plan_days d on d.plan_id = p.id join plan_exercises x on x.plan_day_id = d.id
           where p.user_id = %s and p.active group by d.id order by d.position""",
        [user_id],
    ).fetchall()


def next_in_line(db: Db, user_id: int, today: date, days: list[dict]) -> int:
    """The one after the last one trained, whatever today is: who misses a day finds the same workout waiting."""
    last = db.execute(
        """select d.position from workouts w join plan_days d on d.id = w.plan_day_id
           where w.user_id = %s and (w.finished_at is not null or w.local_date < %s)
           order by w.local_date desc limit 1""",
        [user_id, today],
    ).fetchone()
    return next((n for n, day in enumerate(days) if last and day["position"] > last["position"]), 0)


def is_due(db: Db, user_id: int, today: date, days: int) -> bool:
    row = db.execute(
        """select min(local_date) as first, coalesce(array_agg(local_date) filter (where local_date > %s), '{}') as week
           from workouts where user_id = %s""",
        [today - timedelta(days=7), user_id],
    ).fetchone()
    return due(days, set(row["week"]), row["first"], today)


def _last_times(db: Db, user: dict, days: list[dict], exercises: list[dict]) -> dict[int, dict]:
    """For each exercise ever done: the heaviest load of the last time before today, the next one, and if it stopped growing."""
    sets = {e["exercise_id"]: e["sets"] for day in days for e in day["exercises"]}
    top = {e["exercise_id"]: e["max_reps"] for day in days for e in day["exercises"]}
    by_id = {e["id"]: e for e in exercises}
    rows = db.execute(
        """with heaviest as (
             select distinct on (s.exercise_id, w.local_date) s.exercise_id, w.local_date, s.weight_kg as kg,
                    array_agg(s.reps order by s.set_number) as reps
             from workouts w join workout_sets s on s.workout_id = w.id
             where w.user_id = %s and w.local_date < %s
             group by s.exercise_id, w.local_date, s.weight_kg order by s.exercise_id, w.local_date, s.weight_kg desc),
           numbered as (select *, row_number() over (partition by exercise_id order by local_date desc) as n from heaviest)
           select exercise_id, kg, reps from numbered where n <= 3 order by exercise_id, n""",
        [user["id"], user["today"]],
    )
    last = {}
    for n, group in groupby(rows, key=lambda row: row["exercise_id"]):
        times, e = list(group), by_id[n]
        kg, reps = times[0]["kg"], times[0]["reps"]
        load = next_load(kg, reps, sets.get(n, len(reps)), top.get(n, e["max_reps"]), e["step_kg"])
        last[n] = {"kg": kg, "reps": reps, "next_kg": load, "stuck": load == kg and stuck(times)}
    return last


@router.get("/me")
def me(user: User, db: Db):
    account = {"email": user["email"], "has_password": bool(user["password_hash"]), "food_open": food_open(user["email"])}
    profile = db.execute(
        """select *, date_part('year', age(%s, birth_date))::int as age from profiles where user_id = %s""",
        [user["today"], user["id"]],
    ).fetchone()
    if not profile:
        return account | {"answers": None}

    exercises = get_exercises(db)
    days = with_reps(rows := plan_days(db, user["id"]), exercises, profile["goal"])
    kept = ("goal", "level", "days", "place", "focus", "missing_equipment", "sex", "age", "weight_kg", "pain_areas")
    logs = db.execute(
        "select * from daily_logs where user_id = %s and local_date > %s", [user["id"], user["today"] - timedelta(days=7)]
    ).fetchall()
    log = {row["local_date"]: row for row in logs}
    today = log.pop(user["today"], {"protein_g": 0, "water_ml": 0, "slept_enough": None, "eaten": {}, "cardio_min": 0})
    refused = db.execute("select exercise_id, reason from refused_exercises where user_id = %s", [user["id"]])
    return account | {
        "answers": {k: profile[k] for k in kept} | {"health_alert": profile["needs_clearance"]},
        "cleared": profile["cleared_at"] is not None,
        "refused": {row["exercise_id"]: row["reason"] for row in refused},
        "days": days,
        "next": next_in_line(db, user["id"], user["today"], rows),
        "last": _last_times(db, user, days, exercises),
        "today": {
            "date": user["today"],
            "due": is_due(db, user["id"], user["today"], profile["days"]),
            **{k: today[k] for k in ("protein_g", "water_ml", "slept_enough", "eaten", "cardio_min")},
            "protein_yesterday_g": log.get(user["today"] - timedelta(days=1), {}).get("protein_g", 0),
            "cardio_before": sum(row["cardio_min"] for row in log.values()),  # in the other 6 days of the week
        },
        "workout": _workout(db, user),
        "settings": {k: profile[k] for k in Settings.model_fields},
        "food": profile["food"],
        "menu": profile["menu"],
        "food_check": _food_check(db, user, profile["food"]),
        **db.execute(
            """select (select rules from plans where user_id = %(id)s and active) as rules,
                      (select count(*) from workouts where user_id = %(id)s and finished_at is not null) as workouts""",
            user,
        ).fetchone(),
    }


def _food_check(db: Db, user: dict, food: dict | None) -> dict | None:
    if not food or food["care"]:
        return None
    weights = db.execute("select local_date as date, weight_kg as kg from weights where user_id = %s order by 1", [user["id"]]).fetchall()
    # Two months are enough: an older trend says nothing about the food of today.
    since = max(date.fromisoformat(food["since"] or "2000-01-01"), user["today"] - timedelta(days=60))
    return check([w | {"kg": float(w["kg"])} for w in weights], food, since)


def _workout(db: Db, user: dict) -> dict | None:
    workout = db.execute(
        """select w.id, w.local_date as date, w.finished_at is not null as finished,
                  (select count(*) from plan_days o where o.plan_id = d.plan_id and o.position < d.position) as day
           from workouts w left join plan_days d on d.id = w.plan_day_id where w.user_id = %s and w.local_date = %s""",
        [user["id"], user["today"]],
    ).fetchone()
    if workout:
        workout["sets"] = db.execute(
            """select exercise_id, set_number as number, weight_kg, reps, reps_left from workout_sets
               where workout_id = %s order by exercise_id, set_number""",
            [workout.pop("id")],
        ).fetchall()
    return workout


@router.put("/me/plan", status_code=204)
def save_plan(draft: SavedDraft, user: User, db: Db):
    """Saves the answers and the plan as they are in the phone: the first time, after a swap or after an undo."""
    exercises = get_exercises(db)
    check_ids(draft, exercises)
    if len(draft.days) != draft.answers.days:
        raise HTTPException(422, "A ficha não tem o número de treinos que você escolheu.")
    db.execute("select from users where id = %s for update", [user["id"]])  # two taps wait in line
    db.execute("update users set timezone = %s where id = %s", [draft.timezone, user["id"]])
    _save_answers(db, user, draft)
    db.execute("delete from refused_exercises where user_id = %s", [user["id"]])
    db.cursor().executemany(
        "insert into refused_exercises values (%s, %s, %s)", [(user["id"], n, why) for n, why in draft.refused.items()]
    )

    goal = draft.answers.goal
    new = with_reps([day.model_dump() for day in draft.days], exercises, goal)
    old = plan_days(db, user["id"])
    if [day["kind"] for day in old] == [day["kind"] for day in new]:
        # Same workouts, other exercises: the plan stays, and so does its place in the line.
        ids = [day["id"] for day in old]
        db.execute("update plans set rules = %s where user_id = %s and active", [draft.rules, user["id"]])
        db.execute("delete from plan_exercises where plan_day_id = any(%s)", [ids])
    else:
        db.execute("update plans set active = false where user_id = %s and active", [user["id"]])
        plan = db.execute(
            "insert into plans (user_id, made_by, rules) values (%s, 'rules', %s) returning id", [user["id"], draft.rules]
        ).fetchone()
        ids = [
            db.execute(
                "insert into plan_days (plan_id, position, kind) values (%s, %s, %s) returning id", [plan["id"], n, day["kind"]]
            ).fetchone()["id"]
            for n, day in enumerate(new)
        ]
    # One batch: a trip to the database per exercise took 5 s with the database far away.
    db.cursor().executemany(
        """insert into plan_exercises (plan_day_id, position, exercise_id, sets, min_reps, max_reps)
           values (%(day)s, %(position)s, %(exercise_id)s, %(sets)s, %(min_reps)s, %(max_reps)s)""",
        [e | {"day": n, "position": i} for n, day in zip(ids, new) for i, e in enumerate(day["exercises"], 1)],
    )


def _save_answers(db: Db, user: dict, draft: SavedDraft) -> None:
    answers, today = draft.answers, user["today"]
    db.execute(
        """insert into profiles (user_id, goal, focus, level, place, days, sex, birth_date, weight_kg, pain_areas,
                                 missing_equipment, needs_clearance, cleared_at)
           values (%(user_id)s, %(goal)s, %(focus)s, %(level)s, %(place)s, %(days)s, %(sex)s, %(birth_date)s,
                   %(weight_kg)s, %(pain_areas)s, %(missing_equipment)s, %(alert)s, case when %(cleared)s then now() end)
           on conflict (user_id) do update set
             goal = excluded.goal, focus = excluded.focus, level = excluded.level, place = excluded.place,
             days = excluded.days, sex = excluded.sex, weight_kg = excluded.weight_kg, pain_areas = excluded.pain_areas,
             missing_equipment = excluded.missing_equipment, needs_clearance = excluded.needs_clearance,
             cleared_at = case when %(cleared)s then coalesce(profiles.cleared_at, now()) end, updated_at = now(),
             -- The same age again must not move the birthday forward.
             birth_date = case when date_part('year', age(%(today)s, profiles.birth_date)) = %(age)s
                               then profiles.birth_date else excluded.birth_date end""",
        answers.model_dump(exclude={"health_alert"})
        | {
            "user_id": user["id"],
            "focus": sorted(answers.focus),
            "missing_equipment": sorted(answers.missing_equipment),
            "pain_areas": sorted(answers.pain_areas),
            # Nobody types a birthday: the age is enough, and this way it still grows every year.
            "birth_date": today.replace(year=today.year - answers.age, day=min(today.day, 28)),
            "today": today,
            "alert": answers.health_alert or answers.age >= 70,
            "cleared": draft.cleared,
        },
    )
    db.execute(
        """insert into weights select %(id)s, %(today)s, %(kg)s::numeric(4, 1)
           where %(kg)s::numeric(4, 1) is distinct from
                 (select weight_kg from weights where user_id = %(id)s order by local_date desc limit 1)
           on conflict (user_id, local_date) do update set weight_kg = excluded.weight_kg""",
        {"id": user["id"], "today": today, "kg": answers.weight_kg},
    )


@router.put("/me/settings", status_code=204)
def save_settings(settings: Settings, user: User, db: Db):
    get_profile(db, user)
    new = settings.model_dump()
    db.execute(
        """update profiles set hidden = %(hidden)s, remind_hour = %(remind_hour)s, remind = %(remind)s, hours = %(hours)s,
             rest_seconds = %(rest_seconds)s, sound = %(sound)s, cardio = %(cardio)s
           where user_id = %(id)s""",
        new
        | {k: sorted(new[k]) for k in ("hidden", "remind")}
        | {"id": user["id"], "hours": Jsonb(new["hours"])},
    )
