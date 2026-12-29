"""Another meal in place of one the person does not want. The portions are math, done in the phone."""

from hashlib import sha256
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app import ai
from app.account import User
from app.db import Db
from app.engine.meals import MEALS, others

router = APIRouter()
Slot = Literal["breakfast", "lunch", "snack", "dinner"]
Food = Literal["beef", "chicken", "pork", "fish", "egg", "dairy", "whey"]


class MealSwap(BaseModel):
    slot: Slot
    meal: int  # the one that leaves
    keep: set[int] = set()  # the other meals of the day, so none repeats
    avoid: set[Food] = set()


@router.post("/meals/swap")
def swap_meal(change: MealSwap, _: User, db: Db):
    old = next((m for m in MEALS if m["id"] == change.meal), None)
    if not old:
        raise HTTPException(422, "A Consta não conhece essa refeição.")
    # With everything avoided there may be nothing new left: then one of the other meals can repeat.
    found = others(change.slot, change.avoid, change.keep | {change.meal}) or others(change.slot, change.avoid, {change.meal})
    if not found:
        raise HTTPException(409, "Não sobrou outra refeição pra essa hora.")
    text = ai.meal_question(old, found, change.slot)
    key = sha256((ai.MODEL + ai.MEAL_RULES + text).encode()).digest()
    saved = db.execute("select meal from meal_advice where question = %s", [key]).fetchone()
    chosen = saved["meal"] if saved else ai.ask(text, [m["id"] for m in found], ai.MEAL_RULES)
    if chosen and not saved:
        db.execute("insert into meal_advice values (%s, %s) on conflict do nothing", [key, chosen])
    return {"meal": chosen or found[0]["id"]}
