"""The food made with the person: a week for these answers, their own words turned into choices, and what the account keeps."""

from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from psycopg.types.json import Jsonb
from pydantic import AfterValidator, BaseModel, Field, model_validator

from app import ai
from app.account import User
from app.db import Db
from app.engine.food import build_menu, eats, missing
from app.engine.foods import AVOID, FOODS, SLOTS
from app.public import AI_A_DAY, food_open, within

router = APIRouter()


def _known_food(food: str) -> str:
    if food not in FOODS:
        raise ValueError("comida desconhecida")
    return food


Slot = Literal["breakfast", "morning", "lunch", "snack", "dinner", "supper"]
FoodId = Annotated[str, AfterValidator(_known_food)]
Avoid = Literal["lactose", "milk", "gluten", "egg", "fish", "shrimp", "peanut", "nuts", "soy", "vegetarian", "vegan"]
assert set(Slot.__args__) == set(SLOTS) and set(Avoid.__args__) == set(AVOID)


class Person(BaseModel):
    sex: Literal["male", "female"] | None
    age: Annotated[int, Field(ge=18, le=120)]
    weight_kg: Annotated[float, Field(ge=30, le=300)]


class Food(BaseModel):
    height_cm: Annotated[int, Field(ge=120, le=230)]
    activity: Literal["sitting", "moving", "heavy"]
    aim: Literal["gain", "gain_fast", "keep", "lose"]
    care: bool = False  # an illness, a pregnancy or an eating disorder: no numbers from here, only from a nutritionist
    avoid: set[Avoid] = set()
    likes: set[FoodId] | None = None  # empty: eats everything
    meals: Annotated[int, Field(ge=3, le=6)] = 4
    full_fast: bool = False
    vary: bool = True
    loved: Annotated[set[Annotated[str, Field(max_length=200)]], Field(max_length=40)] = set()  # the meals to see more often
    extra: Annotated[int, Field(ge=-900, le=1500)] = 0  # kcal the scale asked for
    since: date | None = None  # the last time the target changed
    hide_kcal: bool = False


class Ask(BaseModel):
    person: Person
    food: Food
    turn: Annotated[int, Field(ge=0, le=100_000)]  # another number, another week


class Part(BaseModel):
    food: FoodId
    n: Annotated[int, Field(ge=1, le=12)]


class Meal(BaseModel):
    key: Annotated[str, Field(max_length=200)]
    name: Annotated[str, Field(max_length=120)]
    main: FoodId
    parts: Annotated[list[Part], Field(min_length=1, max_length=10)]


class Short(BaseModel):
    kcal: int
    protein: int


class Menu(BaseModel):
    keep: int
    kcal: int
    protein: int
    turn: int
    short: Short | None
    options: Annotated[dict[Slot, Annotated[list[Meal], Field(min_length=1, max_length=20)]], Field(min_length=3)]
    days: Annotated[list[dict[Slot, Annotated[int, Field(ge=0)]]], Field(min_length=7, max_length=7)]  # Monday first

    @model_validator(mode="after")
    def every_choice_exists(self):
        for day in self.days:
            if day.keys() != self.options.keys() or any(n >= len(self.options[slot]) for slot, n in day.items()):
                raise ValueError("refeição que não existe")
        return self


class SavedFood(BaseModel):
    food: Food
    menu: Menu | None

    @model_validator(mode="after")
    def care_has_no_numbers(self):
        if self.food.care == bool(self.menu):
            raise ValueError("falta o cardápio" if not self.food.care else "sem cardápio nesse caso")
        return self


class Taste(BaseModel):
    text: Annotated[str, Field(min_length=3, max_length=300)]


def _eater(user: User) -> dict:
    if not food_open(user["email"]):
        raise HTTPException(403, "A parte de comida ainda não tá aberta pra sua conta.")
    return user


Eater = Annotated[dict, Depends(_eater)]


@router.post("/food/menu")
def menu(ask: Ask, _: Eater):
    """A week for these answers. Nothing is saved."""
    food = ask.food.model_dump()
    if food["care"]:
        raise HTTPException(409, "Nesse caso quem monta sua comida é um nutricionista.")
    if problem := missing(eats(food)):
        raise HTTPException(409, problem)
    return build_menu(ask.person.model_dump(), food, ask.turn)


@router.post("/food/taste")
def taste(said: Taste, _: Eater, request: Request):
    """What a picky eater writes, turned into the foods of the list. The words are not kept."""
    found = ai.taste(said.text, FOODS) if within(request, "ai", AI_A_DAY, 86400) else None
    if not found:
        raise HTTPException(503, "Não consegui ler agora. Marca na lista, que dá no mesmo.")
    return found


@router.put("/me/food", status_code=204)
def save_food(saved: SavedFood, user: Eater, db: Db):
    new = saved.model_dump(mode="json")
    menu = new["menu"] and Jsonb(new["menu"])
    if not db.execute("update profiles set food = %s, menu = %s where user_id = %s", [Jsonb(new["food"]), menu, user["id"]]).rowcount:
        raise HTTPException(409, "Responde as perguntas primeiro.")
