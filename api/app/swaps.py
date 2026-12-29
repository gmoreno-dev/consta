from hashlib import sha256

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app import ai
from app.account import User
from app.db import Db
from app.engine.plan import allowed, rank_swaps, reps, same_gear
from app.plans import current_plan, get_profile

router = APIRouter()
_SHOWN = ("id", "name", "muscle", "equipment", "min_reps", "max_reps", "grade", "why", "source", "source_url", "missing")


class Swap(BaseModel):
    exercise_id: int
    new_exercise_id: int
    missing: bool  # true: the gym does not have the old one, so it stays out of the next plans too


def _options(db: Db, user: dict, profile: dict, exercise_id: int) -> tuple[dict, list[dict]]:
    """The exercise and the others for the same muscle that this person can do, best first."""
    rows = db.execute(
        """select e.*, m.exercise_id is not null as missing,
             exists (select from plans p join plan_days d on d.plan_id = p.id
                     join plan_exercises a on a.plan_day_id = d.id and a.exercise_id = e.id
                     join plan_exercises b on b.plan_day_id = d.id and b.exercise_id = %(exercise)s
                     where p.user_id = %(user)s and p.active) as same_day
           from exercises e left join missing_exercises m on m.exercise_id = e.id and m.user_id = %(user)s
           where e.muscle = (select muscle from exercises where id = %(exercise)s)""",
        {"exercise": exercise_id, "user": user["id"]},
    ).fetchall()
    exercise = next((e for e in rows if e["id"] == exercise_id), None)
    if not exercise:
        raise HTTPException(404, "Exercício não encontrado.")
    others = [e for e in rows if e is not exercise]
    return exercise, rank_swaps(exercise, allowed(others, profile["place"], profile["pain_areas"]))


@router.get("/exercises/{exercise_id}/swaps")
def swaps(exercise_id: int, user: User, db: Db):
    """Everything that can take its place. The ones marked as missing come last."""
    _, options = _options(db, user, get_profile(db, user["id"]), exercise_id)
    return [{k: e[k] for k in _SHOWN} for e in options]


@router.get("/exercises/{exercise_id}/recommended-swap")
def recommended_swap(exercise_id: int, user: User, db: Db):
    """One exercise, chosen by the AI among the allowed ones, or by the rules when the AI does not answer."""
    profile = get_profile(db, user["id"])
    exercise, options = _options(db, user, profile, exercise_id)
    options = [e for e in options if not e["missing"]]
    options = [e for e in options if not e["same_day"]] or options
    options = [e for e in options if not same_gear(exercise, e)] or options
    if not options:
        raise HTTPException(404, "Você marcou que não tem nenhum dos outros exercícios desse músculo.")

    text = ai.question(exercise, options, profile["goal"])
    key = sha256((ai.MODEL + ai.RULES + text).encode()).digest()
    advice = db.execute("select exercise_id, reason from swap_advice where question = %s", [key]).fetchone()
    if not advice and (answer := ai.ask(text, {e["id"] for e in options})):
        advice = {"exercise_id": answer[0], "reason": answer[1]}
        db.execute("insert into swap_advice values (%s, %s, %s) on conflict do nothing", [key, *answer])

    best = next(e for e in options if e["id"] == advice["exercise_id"]) if advice else options[0]
    return {
        "exercise": {k: best[k] for k in _SHOWN},
        "reason": advice["reason"] if advice else "",
        "made_by": "ai" if advice else "rules",
    }


@router.post("/plans/current/swaps")
def swap(change: Swap, user: User, db: Db):
    """Changes the exercise in every day of the current plan and returns the plan."""
    db.execute("select from users where id = %s for update", [user["id"]])  # two clicks wait in line
    profile = get_profile(db, user["id"])
    _, options = _options(db, user, profile, change.exercise_id)
    new = next((e for e in options if e["id"] == change.new_exercise_id), None)
    if not new:
        raise HTTPException(422, "Esse exercício não serve pra essa troca.")
    days = [
        row["id"]
        for row in db.execute(
            """select d.id from plans p join plan_days d on d.plan_id = p.id join plan_exercises x on x.plan_day_id = d.id
               where p.user_id = %s and p.active and x.exercise_id = %s""",
            [user["id"], change.exercise_id],
        )
    ]
    if not days:
        raise HTTPException(404, "Esse exercício não está na sua ficha.")

    low, high = reps(new, profile["goal"])
    ids = {"old": change.exercise_id, "new": new["id"], "days": days, "user": user["id"], "low": low, "high": high}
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
    # Choosing an exercise says the gym has it.
    db.execute("delete from missing_exercises where user_id = %(user)s and exercise_id = %(new)s", ids)
    if change.missing:
        db.execute("insert into missing_exercises values (%(user)s, %(old)s) on conflict do nothing", ids)
    return current_plan(user, db)
