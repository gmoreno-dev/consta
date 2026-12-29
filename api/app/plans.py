from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException
from pydantic import AfterValidator, BaseModel, Field

from app.account import User
from app.db import Db
from app.engine.plan import build_plan

router = APIRouter()
Muscle = Literal["chest", "back", "shoulders", "biceps", "triceps", "quads", "hamstrings", "calves"]
PainArea = Literal["neck", "shoulder", "elbow", "wrist", "lower_back", "hip", "knee", "ankle"]


def _two_to_six_days(days: set[int]) -> set[int]:
    if not 2 <= len(days) <= 6:
        raise ValueError("escolha de 2 a 6 dias")
    return days


class Answers(BaseModel):
    model_config = {"json_schema_extra": {"examples": [
        {"goal": "muscle", "level": "returning", "place": "gym", "weekdays": [0, 1, 3, 4], "focus": ["biceps"], "sex": "male",
         "missing_equipment": [], "age": 25, "weight_kg": 70, "pain_areas": [], "health_alert": False}
    ]}}  # fmt: skip

    goal: Literal["muscle", "strength", "health"]
    level: Literal["new", "returning", "trained"]
    place: Literal["gym", "home_dumbbells"]
    focus: Annotated[set[Muscle], Field(max_length=3)] = set()  # muscles that get more sets
    weekdays: Annotated[set[Annotated[int, Field(ge=0, le=6)]], AfterValidator(_two_to_six_days)]  # 0 is Monday
    sex: Literal["male", "female"] | None = None
    missing_equipment: set[Literal["barbell", "dumbbell", "cable", "machine"]] = set()
    age: int
    weight_kg: Annotated[float, Field(ge=30, le=300)]
    pain_areas: set[PainArea] = set()
    health_alert: bool  # yes to any health question, or pregnant


@router.put("/me/profile")
def save_profile(answers: Answers, user: User, db: Db):
    if not 18 <= answers.age <= 120:
        raise HTTPException(422, "Por enquanto a Consta é só pra maiores de 18.")
    today = user["today"]
    row = answers.model_dump(exclude={"health_alert", "age"}) | {
        "user_id": user["id"],
        "weekdays": sorted(answers.weekdays),
        "focus": sorted(answers.focus),
        "missing_equipment": sorted(answers.missing_equipment),
        # Nobody types a birthday: the age is enough, and this way it still grows every year.
        "birth_date": today.replace(year=today.year - answers.age, day=min(today.day, 28)),
        "pain_areas": sorted(answers.pain_areas),
        "needs_clearance": answers.health_alert or answers.age >= 70,
    }
    # What was missing in the gym says nothing about home, and the other way around.
    db.execute(
        """delete from refused_exercises r using profiles p
           where r.user_id = %(user_id)s and r.reason = 'missing' and p.user_id = r.user_id and p.place <> %(place)s""",
        row,
    )
    return db.execute(
        """insert into profiles (user_id, goal, focus, level, place, weekdays, sex, birth_date, weight_kg, pain_areas,
                                 missing_equipment, needs_clearance)
           values (%(user_id)s, %(goal)s, %(focus)s, %(level)s, %(place)s, %(weekdays)s, %(sex)s, %(birth_date)s,
                   %(weight_kg)s, %(pain_areas)s, %(missing_equipment)s, %(needs_clearance)s)
           on conflict (user_id) do update set
             goal = excluded.goal, focus = excluded.focus, level = excluded.level, place = excluded.place,
             weekdays = excluded.weekdays, sex = excluded.sex, birth_date = excluded.birth_date, weight_kg = excluded.weight_kg,
             pain_areas = excluded.pain_areas, missing_equipment = excluded.missing_equipment,
             needs_clearance = excluded.needs_clearance, updated_at = now(),
             -- A doctor's clearance only survives while the reason for it is still there.
             cleared_at = case when excluded.needs_clearance then profiles.cleared_at end
           returning *""",
        row,
    ).fetchone()


@router.post("/me/clearance", status_code=204)
def confirm_clearance(user: User, db: Db):
    """The person says a doctor cleared them to train."""
    db.execute("update profiles set cleared_at = now() where user_id = %s and needs_clearance", [user["id"]])


def get_profile(db: Db, user_id: int) -> dict:
    profile = db.execute("select * from profiles where user_id = %s", [user_id]).fetchone()
    if not profile:
        raise HTTPException(409, "Responde as perguntas primeiro.")
    return profile


@router.post("/plans", status_code=201)
def create_plan(user: User, db: Db):
    db.execute("select from users where id = %s for update", [user["id"]])  # two clicks wait in line
    profile = get_profile(db, user["id"])
    if profile["needs_clearance"] and not profile["cleared_at"]:
        raise HTTPException(403, "Antes da ficha, confirma que um médico liberou você pra treinar.")

    refused = db.execute("select exercise_id from refused_exercises where user_id = %s", [user["id"]])
    refused = {row["exercise_id"] for row in refused}
    days = build_plan(profile, db.execute("select * from exercises order by id").fetchall(), refused)
    db.execute("update plans set active = false where user_id = %s and active", [user["id"]])
    plan = db.execute("insert into plans (user_id, made_by) values (%s, 'rules') returning id", [user["id"]]).fetchone()
    rows = []
    for day in days:
        saved = db.execute(
            "insert into plan_days (plan_id, weekday, kind) values (%s, %s, %s) returning id",
            [plan["id"], day["weekday"], day["kind"]],
        ).fetchone()
        rows += [e | {"day": saved["id"], "position": n} for n, e in enumerate(day["exercises"], 1)]
    # One batch: a trip to the database per exercise took 5 s with the database far away.
    db.cursor().executemany(
        """insert into plan_exercises (plan_day_id, position, exercise_id, sets, min_reps, max_reps)
           values (%(day)s, %(position)s, %(exercise_id)s, %(sets)s, %(min_reps)s, %(max_reps)s)""",
        rows,
    )
    return current_plan(user, db)


@router.get("/plans/current")
def current_plan(user: User, db: Db):
    plan = db.execute(
        "select id, made_by, created_at from plans where user_id = %s and active", [user["id"]]
    ).fetchone()
    if not plan:
        raise HTTPException(404, "Você ainda não tem ficha.")
    plan["days"] = db.execute(
        """select d.id, d.weekday, d.kind,
                  json_agg(json_build_object('id', e.id, 'name', e.name, 'muscle', e.muscle, 'equipment', e.equipment,
                           'sets', x.sets, 'min_reps', x.min_reps, 'max_reps', x.max_reps, 'grade', e.grade,
                           'why', e.why, 'source', e.source, 'source_url', e.source_url) order by x.position) as exercises
           from plan_days d join plan_exercises x on x.plan_day_id = d.id join exercises e on e.id = x.exercise_id
           where d.plan_id = %s group by d.id order by d.weekday""",
        [plan["id"]],
    ).fetchall()
    return plan
