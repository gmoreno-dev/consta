from hashlib import sha256
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import AfterValidator, BaseModel, Field

from app import ai
from app.db import Db
from app.engine.foods import FOODS
from app.engine.plan import RULES, build_plan, reps
from app.engine.sources import SOURCES
from app.engine.split import MUSCLES
from app.engine.swap import swap
from app.public import AI_A_DAY, within

router = APIRouter()
Muscle = Literal["chest", "back", "shoulders", "biceps", "triceps", "quads", "hamstrings", "calves"]
PainArea = Literal["neck", "shoulder", "elbow", "wrist", "lower_back", "hip", "knee", "ankle"]
Equipment = Literal["barbell", "dumbbell", "cable", "machine"]
Reason = Literal["missing", "unwanted"]


class Answers(BaseModel):
    goal: Literal["muscle", "strength", "health"]
    level: Literal["new", "returning", "trained"]
    days: Annotated[int, Field(ge=2, le=6)]  # workouts a week
    place: Literal["gym", "home_dumbbells"]
    focus: Annotated[set[Muscle], Field(max_length=3)] = set()  # muscles that get more sets
    missing_equipment: set[Equipment] = set()
    sex: Literal["male", "female"] | None = None
    age: Annotated[int, Field(ge=18, le=120)]
    weight_kg: Annotated[float, Field(ge=30, le=300)]
    pain_areas: set[PainArea] = set()
    health_alert: bool  # yes to any health question, or pregnant


class PlanExercise(BaseModel):
    exercise_id: int
    sets: Annotated[int, Field(ge=1, le=10)]


def _no_repeats(exercises: list[PlanExercise]) -> list[PlanExercise]:
    if len({e.exercise_id for e in exercises}) < len(exercises):
        raise ValueError("exercício repetido no mesmo dia")
    return exercises


class PlanDay(BaseModel):
    kind: Annotated[str, Field(pattern=f"^({'|'.join(MUSCLES)})$")]
    exercises: Annotated[list[PlanExercise], Field(min_length=1, max_length=20), AfterValidator(_no_repeats)]


class Questions(BaseModel):
    model_config = {"json_schema_extra": {"examples": [{"answers": {
        "goal": "muscle", "level": "returning", "days": 4, "place": "gym", "focus": ["biceps"], "sex": "male",
        "age": 25, "weight_kg": 70, "health_alert": False}}]}}  # fmt: skip

    answers: Answers
    refused: Annotated[dict[int, Reason], Field(max_length=200)] = {}


class Draft(Questions):
    """The answers and the plan that came out of them. It lives in the person's phone until they save it."""

    days: Annotated[list[PlanDay], Field(min_length=2, max_length=6)]


class Swap(Draft):
    exercise_id: int
    reason: Reason
    all_equipment: bool = False
    new_exercise_id: int | None = None  # empty: the app chooses


def get_exercises(db: Db) -> list[dict]:
    return db.execute("select * from exercises order by id").fetchall()


def with_reps(days: list[dict], exercises: list[dict], goal: str) -> list[dict]:
    """The range of each exercise. It always comes from here, never from what the phone sent."""
    ranges = {e["id"]: reps(e, goal) for e in exercises}
    return [
        {
            "kind": day["kind"],
            "exercises": [
                {"exercise_id": e["exercise_id"], "sets": e["sets"], "min_reps": low, "max_reps": high}
                for e in day["exercises"]
                for low, high in [ranges[e["exercise_id"]]]
            ],
        }
        for day in days
    ]


def check_ids(draft: Draft, exercises: list[dict]) -> None:
    known = {e["id"] for e in exercises}
    if not known.issuperset({e.exercise_id for day in draft.days for e in day.exercises} | draft.refused.keys()):
        raise HTTPException(422, "Tem um exercício que a Consta não conhece.")


@router.get("/catalog")
def catalog(db: Db):
    """What is the same for everyone: the exercises, the studies and the foods. The phone keeps it to work without internet."""
    return {"exercises": get_exercises(db), "sources": SOURCES, "foods": FOODS, "rules": RULES}


@router.post("/plans/preview")
def preview(questions: Questions, db: Db):
    """The plan for these answers. Nothing is saved, so it needs no account."""
    exercises = get_exercises(db)
    answers = questions.answers.model_dump()
    return {"rules": RULES, "days": with_reps(build_plan(answers, exercises, questions.refused), exercises, answers["goal"])}


@router.post("/plans/swap")
def swap_exercise(change: Swap, db: Db, request: Request):
    """One tap: takes the exercise out of the week, puts the best one in its place and remembers why."""
    exercises = get_exercises(db)
    check_ids(change, exercises)
    draft = change.model_dump(include={"answers", "refused", "days"})
    goal = draft["answers"]["goal"]
    if not any(e.exercise_id == change.exercise_id for day in change.days for e in day.exercises):
        raise HTTPException(404, "Esse exercício não está na sua ficha.")
    tap = change.model_dump(include={"exercise_id", "reason", "all_equipment", "new_exercise_id"})
    try:
        draft, changes = swap(draft, tap, exercises, lambda old, found: _ask_ai(db, request, old, found, goal))
    except LookupError:
        if change.new_exercise_id is not None:
            raise HTTPException(422, "Esse exercício não serve pra essa troca.") from None
        raise HTTPException(409, "Não sobrou outro exercício pra esse músculo.") from None
    return {
        "changes": changes,
        "missing_equipment": sorted(draft["answers"]["missing_equipment"]),
        "refused": draft["refused"],
        "days": with_reps(draft["days"], exercises, goal),
    }


def _ask_ai(db: Db, request: Request, old: dict, found: list[dict], goal: str) -> dict:
    """Each question goes to the AI once and the answer serves everyone. If it fails, or this visitor asked too much, the rules' first choice."""
    text = ai.question(old, found, goal)
    key = sha256((ai.MODEL + ai.RULES + text).encode()).digest()
    saved = db.execute("select exercise_id from swap_advice where question = %s", [key]).fetchone()
    if saved:
        chosen = saved["exercise_id"]
    else:
        chosen = ai.ask(text, [e["id"] for e in found]) if within(request, "ai", AI_A_DAY, 86400) else None
    if chosen and not saved:
        db.execute("insert into swap_advice values (%s, %s) on conflict do nothing", [key, chosen])
    return next((e for e in found if e["id"] == chosen), found[0])
