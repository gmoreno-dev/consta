from hashlib import sha256
from typing import Literal

from fastapi import APIRouter, HTTPException
from psycopg.types.json import Jsonb
from pydantic import BaseModel

from app import ai
from app.account import User
from app.db import Db
from app.engine.plan import allowed, rank_swaps, reps, same_gear
from app.plans import current_plan, get_profile

router = APIRouter()
_SHOWN = ("id", "name", "muscle", "equipment", "min_reps", "max_reps", "grade", "why", "source", "source_url", "refused")


class Swap(BaseModel):
    exercise_id: int
    reason: Literal["missing", "unwanted"]
    all_equipment: bool = False  # the gym has nothing of this kind: no cables, no barbells
    new_exercise_id: int | None = None  # empty: the app chooses


def _options(db: Db, user: dict, profile: dict, exercise_id: int, avoid_gear: bool) -> tuple[dict, list[dict]]:
    """The exercise and the others for the same muscle that this person can do, best first."""
    rows = db.execute(
        """select e.*, r.exercise_id is not null or e.equipment = any(%(gone)s) as refused,
             exists (select from plans p join plan_days d on d.plan_id = p.id
                     join plan_exercises a on a.plan_day_id = d.id and a.exercise_id = e.id
                     join plan_exercises b on b.plan_day_id = d.id and b.exercise_id = %(exercise)s
                     where p.user_id = %(user)s and p.active) as same_day
           from exercises e left join refused_exercises r on r.exercise_id = e.id and r.user_id = %(user)s
           where e.muscle = (select muscle from exercises where id = %(exercise)s)""",
        {"exercise": exercise_id, "user": user["id"], "gone": profile["missing_equipment"]},
    ).fetchall()
    exercise = next((e for e in rows if e["id"] == exercise_id), None)
    if not exercise:
        raise HTTPException(404, "Exercício não encontrado.")
    others = allowed([e for e in rows if e is not exercise], profile["place"], profile["pain_areas"])
    return exercise, rank_swaps(exercise, others, avoid_gear)


def _best(db: Db, profile: dict, exercise: dict, options: list[dict], change: Swap) -> dict | None:
    options = [e for e in options if not e["refused"]]
    options = [e for e in options if not e["same_day"]] or options
    if change.reason == "missing":
        options = [e for e in options if not same_gear(exercise, e)] or options
    if len(options) < 2 or change.all_equipment:  # many at once would make the person wait for the AI
        return options[0] if options else None

    text = ai.question(exercise, options, profile["goal"])
    key = sha256((ai.MODEL + ai.RULES + text).encode()).digest()
    saved = db.execute("select exercise_id from swap_advice where question = %s", [key]).fetchone()
    chosen = saved["exercise_id"] if saved else ai.ask(text, [e["id"] for e in options])
    if chosen and not saved:
        db.execute("insert into swap_advice values (%s, %s) on conflict do nothing", [key, chosen])
    return next((e for e in options if e["id"] == chosen), options[0])


def _in_plan(db: Db, user: dict) -> list[dict]:
    return db.execute(
        """select x.*, p.id as plan_id, e.name, e.equipment
           from plans p join plan_days d on d.plan_id = p.id
           join plan_exercises x on x.plan_day_id = d.id join exercises e on e.id = x.exercise_id
           where p.user_id = %s and p.active order by d.weekday, x.position""",
        [user["id"]],
    ).fetchall()


def _replace(db: Db, days: list[int], old: int, new: dict, goal: str) -> None:
    low, high = reps(new, goal)
    ids = {"old": old, "new": new["id"], "days": days, "low": low, "high": high}
    # A day that already has the new exercise gets the sets of the old one, so the week keeps its total.
    db.execute(
        """with gone as (
             delete from plan_exercises o using plan_exercises n
             where o.plan_day_id = any(%(days)s) and o.exercise_id = %(old)s
               and n.plan_day_id = o.plan_day_id and n.exercise_id = %(new)s
             returning o.plan_day_id, o.sets)
           update plan_exercises n set sets = n.sets + gone.sets from gone
           where n.plan_day_id = gone.plan_day_id and n.exercise_id = %(new)s""",
        ids,
    )
    db.execute(
        """update plan_exercises set exercise_id = %(new)s, min_reps = %(low)s, max_reps = %(high)s
           where plan_day_id = any(%(days)s) and exercise_id = %(old)s""",
        ids,
    )


@router.get("/exercises/{exercise_id}/swaps")
def swaps(exercise_id: int, user: User, db: Db):
    """Everything that can take its place, for who wants to choose. The refused ones come last."""
    _, options = _options(db, user, get_profile(db, user["id"]), exercise_id, avoid_gear=False)
    return [{k: e[k] for k in _SHOWN} for e in options]


@router.post("/plans/current/swaps")
def swap(change: Swap, user: User, db: Db):
    """One tap: takes the exercise out of the week, puts the best one in its place and remembers why."""
    db.execute("select from users where id = %s for update", [user["id"]])  # two taps wait in line
    profile = get_profile(db, user["id"])
    before = _in_plan(db, user)
    tapped = next((x for x in before if x["exercise_id"] == change.exercise_id), None)
    if not tapped:
        raise HTTPException(404, "Esse exercício não está na sua ficha.")
    _remember(db, user, before, profile["missing_equipment"])

    if change.all_equipment:
        gone = tapped["equipment"]
        profile["missing_equipment"] = sorted({*profile["missing_equipment"], gone})
        old = dict.fromkeys(x["exercise_id"] for x in before if x["equipment"] == gone)
    else:
        old = [change.exercise_id]
        db.execute(
            """insert into refused_exercises values (%s, %s, %s)
               on conflict (user_id, exercise_id) do update set reason = excluded.reason""",
            [user["id"], change.exercise_id, change.reason],
        )

    changes = []
    for exercise_id in old:
        exercise, options = _options(db, user, profile, exercise_id, avoid_gear=change.reason == "missing")
        if change.new_exercise_id is None or change.all_equipment:
            new = _best(db, profile, exercise, options, change)
        else:
            new = next((e for e in options if e["id"] == change.new_exercise_id), None)
            if not new:
                raise HTTPException(422, "Esse exercício não serve pra essa troca.")
        if not new:
            raise HTTPException(409, "Não sobrou outro exercício pra esse músculo. Escolhe um da lista.")
        if new["refused"]:  # the person changed their mind about it
            db.execute("delete from refused_exercises where user_id = %s and exercise_id = %s", [user["id"], new["id"]])
            profile["missing_equipment"] = [k for k in profile["missing_equipment"] if k != new["equipment"]]
        _replace(db, [x["plan_day_id"] for x in before if x["exercise_id"] == exercise_id], exercise_id, new, profile["goal"])
        same = new["movement"] == exercise["movement"]
        changes.append({"old": exercise["name"], "new": new["name"], "same_movement": same})
    db.execute("update profiles set missing_equipment = %s where user_id = %s", [profile["missing_equipment"], user["id"]])
    return {"changes": changes, "plan": current_plan(user, db)}


def _remember(db: Db, user: dict, plan: list[dict], missing_equipment: list[str]) -> None:
    columns = ("plan_day_id", "position", "exercise_id", "sets", "min_reps", "max_reps")
    refused = db.execute("select * from refused_exercises where user_id = %s", [user["id"]]).fetchall()
    db.execute(
        """insert into plan_undo values (%s, %s, %s, %s) on conflict (plan_id) do update set
             exercises = excluded.exercises, refused = excluded.refused, missing_equipment = excluded.missing_equipment""",
        [plan[0]["plan_id"], Jsonb([{k: x[k] for k in columns} for x in plan]), Jsonb(refused), missing_equipment],
    )


@router.post("/plans/current/undo")
def undo(user: User, db: Db):
    """Takes back the last swap."""
    db.execute("select from users where id = %s for update", [user["id"]])
    last = db.execute(
        """delete from plan_undo u using plans p
           where p.id = u.plan_id and p.user_id = %s and p.active returning u.*""",
        [user["id"]],
    ).fetchone()
    if not last:
        raise HTTPException(404, "Não tem troca pra desfazer.")
    db.execute(
        "delete from plan_exercises x using plan_days d where d.id = x.plan_day_id and d.plan_id = %s", [last["plan_id"]]
    )
    db.execute(
        "insert into plan_exercises select * from jsonb_populate_recordset(null::plan_exercises, %s)",
        [Jsonb(last["exercises"])],
    )
    db.execute("delete from refused_exercises where user_id = %s", [user["id"]])
    db.execute(
        "insert into refused_exercises select * from jsonb_populate_recordset(null::refused_exercises, %s)",
        [Jsonb(last["refused"])],
    )
    db.execute("update profiles set missing_equipment = %s where user_id = %s", [last["missing_equipment"], user["id"]])
    return current_plan(user, db)
