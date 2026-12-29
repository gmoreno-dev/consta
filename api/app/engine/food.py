"""The food of a week: how much, from the body and the goal, and which meals, only with what the person eats.

It is a calculator with ideas of meals, not a diet: a nutritionist has to review it before it opens to the public.
The studies are in docs/comida-e-fontes.md. What says draft is a number of ours, with no study behind.
"""

from datetime import date
from itertools import product
from statistics import fmean

from app.engine.foods import AVOID, BEANS, CARBS, DRINKS, FOODS, FRUITS, LIGHT, MAINS, NOT_WITH_ROOTS, RARE, VEGS, WITH_PASTA

# Energy to keep the weight, in kcal: constant, age, height in cm, weight in kg (National Academies, 2023).
_ENERGY = {
    "male": {
        "still": (753.07, -10.83, 6.50, 14.10),
        "sitting": (581.47, -10.83, 8.30, 14.94),
        "moving": (1004.82, -10.83, 6.52, 15.91),
        "heavy": (-517.88, -10.83, 15.61, 19.11),
    },
    "female": {
        "still": (584.90, -7.01, 5.72, 11.71),
        "sitting": (575.77, -7.01, 6.60, 12.14),
        "moving": (710.25, -7.01, 6.54, 12.34),
        "heavy": (511.83, -7.01, 9.07, 12.56),
    },
}
AIMS = {"gain": 1.10, "gain_fast": 1.20, "keep": 1.0, "lose": 0.85}  # 10 to 20% more to gain (Iraki 2019). The 0.85 is a draft
# How much the weight should change in a week, in %. The first comes from Iraki 2019, and the others are drafts.
PACE = {"gain": (0.25, 0.5), "gain_fast": (0.5, 0.75), "keep": (-0.2, 0.2), "lose": (-0.7, -0.3)}
STEP = 150  # kcal in each fix. A draft
LEAN = 22  # body mass index. Below it the app does not help to lose weight. A draft
# How the day is split, by how many meals it has. A draft.
SPLIT = {
    3: {"breakfast": 0.28, "lunch": 0.38, "dinner": 0.34},
    4: {"breakfast": 0.23, "lunch": 0.32, "snack": 0.16, "dinner": 0.29},
    5: {"breakfast": 0.20, "morning": 0.11, "lunch": 0.30, "snack": 0.13, "dinner": 0.26},
    6: {"breakfast": 0.18, "morning": 0.10, "lunch": 0.27, "snack": 0.12, "dinner": 0.23, "supper": 0.10},
}
_CHOICES = 14  # meals to choose from at each time


def energy(sex: str | None, age: int, height: int, weight: float, activity: str) -> float:
    kinds = [_ENERGY[sex]] if sex else _ENERGY.values()  # did not say: the middle of the two
    return fmean(a + b * age + c * height + d * weight for a, b, c, d in (kind[activity] for kind in kinds))


def lean(height: int, weight: float) -> bool:
    return weight / (height / 100) ** 2 < LEAN


def _aim(food: dict, weight: float) -> str:
    return "keep" if food["aim"] == "lose" and lean(food["height_cm"], weight) else food["aim"]


def targets(person: dict, food: dict) -> dict:
    body = (person["sex"], person["age"], food["height_cm"], person["weight_kg"])
    keep = energy(*body, food["activity"])
    aim = _aim(food, person["weight_kg"])
    # Losing more than 500 kcal a day costs muscle (Murphy 2022), and nobody goes much below what a still day takes.
    kcal = max(keep * AIMS[aim], keep - 500) + food["extra"]
    kcal = max(kcal, energy(*body, "still") * 0.8)
    return {"keep": round(keep / 50) * 50, "kcal": round(kcal / 50) * 50, "protein": round(person["weight_kg"] * 1.6)}


def allowed(avoid: set[str]) -> set[str]:
    out = {AVOID[a] for a in avoid}
    return {food for food, f in FOODS.items() if not out & set(f["contains"])}


def _split(food: dict) -> dict[str, float]:
    """Who gets full too soon eats less in the big meals and more in the others. The 15% is a draft."""
    split = SPLIT[food["meals"]]
    if not food["full_fast"]:
        return split
    big = {slot: share * 0.85 for slot, share in split.items() if slot in ("lunch", "dinner")}
    others = (1 - sum(big.values())) / (1 - sum(split[slot] for slot in big))
    return {slot: big.get(slot, share * others) for slot, share in split.items()}


def eats(food: dict) -> set[str]:
    usual = {name for name, f in FOODS.items() if not f["instead"] or food["avoid"] & set(f["instead"])}
    return allowed(food["avoid"]) & (food["likes"] or usual)


def missing(likes: set[str]) -> str | None:
    """What a menu cannot do without, in words for the person."""
    if not likes & {*MAINS, *BEANS, "queijo_minas", "mussarela", "iogurte", "whey"}:
        return "Marca pelo menos uma proteína, como ovo, frango, feijão ou queijo."
    if not likes & {*CARBS, "pao", "pao_integral", "tapioca", "aveia"}:
        return "Marca pelo menos uma base, como arroz, pão, batata ou tapioca."
    return None


def _name(text: str) -> str:
    return text[0].upper() + text[1:]


def _plates(likes: set[str], turn: int) -> list[dict]:
    """Lunch and dinner: a base, beans when it is rice, a main and vegetables. Who needs more gets another base and a fruit."""
    bases, beans, vegs, fruits = ([food for food in some if food in likes] for some in (CARBS, BEANS, VEGS, FRUITS))
    mains = [food for food in MAINS if food in likes] or beans
    found = []
    for n, (base, main) in enumerate(product(bases, mains)):
        rice = base.startswith("arroz")
        if main in NOT_WITH_ROOTS and not rice and base != "macarrao" or base == "macarrao" and main not in WITH_PASTA:
            continue
        side = [beans[(n + turn) % len(beans)]] if rice and beans and main not in beans else []
        greens = [vegs[(n + turn + i) % len(vegs)] for i in range(min(2, len(vegs)))]
        more = [food for food in bases if rice and food not in ("macarrao", "cuscuz", "arroz", "arroz_integral")]
        may = [some[(n + turn) % len(some)] for some in (more, fruits) if some]
        names = [FOODS[food]["name"] for food in (base, *side, main)]
        found.append(
            {
                "key": f"{base}+{main}",  # the same in any week, whatever comes along
                "name": _name(" com ".join(names) if base == "macarrao" else f"{', '.join(names[:-1])} e {names[-1]}"),
                "main": main,
                "must": (base, *side, main),
                "may": (*(("azeite",) if "azeite" in likes else ()), *may),
                "always": tuple(greens),
                "bonus": 0.08 * (rice and bool(side)),  # the plate of the country, and of its food guide
            }
        )
    return found


def _light(slot: str, likes: set[str], turn: int) -> list[dict]:
    found = []
    for name, slots, must, may in LIGHT:
        if slot not in slots:
            continue
        for n, foods in enumerate(product(*([food for food in some if food in likes] for some in must))):
            extras = [[food for food in some if food in likes and food not in foods] for some in may]
            may_be = tuple(some[(n + turn) % len(some)] for some in extras if some)
            found.append(
                {
                    "key": "+".join(foods),
                    "name": _name(name.format(*(FOODS[food]["name"] for food in foods))),
                    "main": next((food for food in foods if FOODS[food]["group"] in ("main", "filling")), foods[0]),
                    "must": foods,
                    "may": may_be,
                    "always": (),
                    "drink": name.startswith(DRINKS),
                }
            )
    return found


def _portions(meal: dict, kcal: float, protein: float, full_fast: bool) -> tuple[float, list[int]]:
    """How many of each. It goes one portion at a time while that gets closer to the target. The cost is what is left."""
    foods = [FOODS[food] for food in (*meal["must"], *meal["may"])]
    always = [FOODS[food] for food in meal["always"]]
    low = [f["step"] if i < len(meal["must"]) else 0 for i, f in enumerate(foods)]

    def cost(counts: list[int]) -> float:
        k = (sum(f["kcal"] for f in always) + sum(f["kcal"] * n for f, n in zip(foods, counts, strict=True))) / kcal - 1
        p = (sum(f["protein"] for f in always) + sum(f["protein"] * n for f, n in zip(foods, counts, strict=True))) / protein - 1
        many = sum((n / f["most"]) ** 2 for f, n in zip(foods, counts, strict=True))  # nobody wants 8 of one thing
        volume = sum(f["grams"] * n for f, n in zip(foods, counts, strict=True)) / 1000 if full_fast else 0
        return 4 * k * k + (2 if p < 0 else 0.25) * p * p + 0.04 * many + 0.15 * volume

    counts, best = low, cost(low)
    while True:
        moves = []
        for i, f in enumerate(foods):
            for change in (f["step"], -f["step"]):
                if low[i] <= counts[i] + change <= f["most"]:
                    one = [*counts[:i], counts[i] + change, *counts[i + 1 :]]
                    moves.append(one)
                    if change < 0:  # less of this and more of another
                        moves += [
                            [n + g["step"] if j == other else n for j, n in enumerate(one)]
                            for other, g in enumerate(foods)
                            if other != i and one[other] + g["step"] <= g["most"]
                        ]
        found = min(((cost(move), move) for move in moves), default=(best, counts))
        if found[0] >= best:
            return best, counts
        best, counts = found


def _options(slot: str, likes: set[str], kcal: float, protein: float, food: dict, turn: int) -> list[dict]:
    """The meals that fit this time of the day, the best ones first and none too much like the ones before."""
    found = _light(slot, likes, turn)
    if slot == "lunch" or slot == "dinner" or len(found) < 2:
        found += _plates(likes, turn)
    if not found:  # a very short list: whatever there is, at any time
        found = [meal for other in ("breakfast", "snack", "dinner") for meal in _light(other, likes, turn)]
    ready = {}
    for meal in found:
        cost, counts = _portions(meal, kcal, protein, food["full_fast"])
        parts = [{"food": f, "n": n} for f, n in zip((*meal["must"], *meal["may"]), counts, strict=True) if n]
        parts += [{"food": f, "n": 1} for f in meal["always"]]
        cost -= 0.12 * (food["full_fast"] and meal.get("drink", False)) + 0.3 * (meal["key"] in food["loved"])
        cost += 0.05 * len(RARE & {part["food"] for part in parts}) + 0.06 * (slot == "dinner" and "drink" in meal) - meal.get("bonus", 0)
        ready[meal["key"]] = {"key": meal["key"], "name": meal["name"], "main": meal["main"], "parts": parts, "cost": cost}
    chosen, seen = [], {}
    pool = sorted(ready.values(), key=lambda meal: (meal["cost"], meal["key"]))
    while pool and len(chosen) < _CHOICES:
        # Each time the same main or the same base shows up again, it waits a little longer.
        best = min(pool, key=lambda m: m["cost"] + 0.05 * seen.get(m["main"], 0) + 0.03 * seen.get(m["parts"][0]["food"], 0))
        pool.remove(best)
        chosen.append(best)
        for food_id in {best["main"], best["parts"][0]["food"]}:
            seen[food_id] = seen.get(food_id, 0) + 1
    return chosen


def build_menu(person: dict, food: dict, turn: int) -> dict:
    """Seven days of meals. `turn` changes every week, so the same answers give another week."""
    goal = targets(person, food)
    likes = eats(food)
    split = _split(food)
    options = {
        slot: _options(slot, likes, goal["kcal"] * share, goal["protein"] * share, food, turn) for slot, share in split.items()
    }
    days, used, before = [], {}, {}
    for day in range(7):
        if not food["vary"] and day > 1:
            days.append(days[day % 2])  # two days that take turns
            continue
        today, mains = {}, {}
        for slot, meals in options.items():

            def tired(i: int, slot=slot, meals=meals, mains=mains) -> tuple:
                main = meals[i]["main"]
                loved = meals[i]["key"] in food["loved"]
                again = (1 if loved else 3) * used.get((slot, i), 0) + 2 * mains.get(main, 0) + 1.5 * (before.get(slot) == main)
                again += 3 * (meals[i]["key"] in mains)  # the same plate at lunch and dinner
                return (again + 4 * meals[i]["cost"] - 1.5 * loved, (i + turn) % len(meals))

            best = min(range(len(meals)), key=tired)
            today[slot] = best
            used[slot, best] = used.get((slot, best), 0) + 1
            before[slot] = meals[best]["main"]
            mains[meals[best]["main"]] = mains.get(meals[best]["main"], 0) + 1
            mains[meals[best]["key"]] = 1
        days.append(today)
    for meals in options.values():
        for meal in meals:
            del meal["cost"]
    menu = goal | {"options": options, "days": days, "turn": turn}
    return menu | {"short": _short(menu)}


def _short(menu: dict) -> dict | None:
    """What a week really gives, when the list of foods is too small to get to the target."""
    parts = [part for day in menu["days"] for slot, i in day.items() for part in menu["options"][slot][i]["parts"]]
    kcal, protein = (sum(FOODS[p["food"]][what] * p["n"] for p in parts) / 7 for what in ("kcal", "protein"))
    if kcal >= menu["kcal"] * 0.9 and protein >= menu["protein"] * 0.9:
        return None
    return {"kcal": round(kcal), "protein": round(protein)}


def check(weights: list[dict], food: dict, since: date) -> dict | None:
    """What the scale says about the target. Three times on it, two weeks apart, or it is just water. Those two are drafts."""
    seen = [w for w in weights if w["date"] >= since]
    if len(seen) < 3 or (seen[-1]["date"] - seen[0]["date"]).days < 14:
        return None
    days = [(w["date"] - seen[0]["date"]).days for w in seen]
    middle, mean = fmean(days), fmean(w["kg"] for w in seen)
    slope = sum((d - middle) * (w["kg"] - mean) for d, w in zip(days, seen, strict=True)) / sum((d - middle) ** 2 for d in days)
    week = slope * 7
    low, high = (limit * mean / 100 for limit in PACE[_aim(food, seen[-1]["kg"])])
    change = STEP if week < low else -STEP if week > high else 0
    return {"week_kg": round(week, 2), "low_kg": round(low, 2), "high_kg": round(high, 2), "change": change}
