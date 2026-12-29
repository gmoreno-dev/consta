from datetime import date, timedelta
from itertools import product

import pytest
from conftest import sign_up

from app import ai
from app.engine.food import PACE, SPLIT, allowed, build_menu, check, eats, energy, targets
from app.engine.foods import FOODS, LIGHT, SLOTS

HIM = {"sex": "male", "age": 22, "weight_kg": 70}
FOOD = {
    "height_cm": 176, "activity": "sitting", "aim": "gain", "care": False, "avoid": set(), "likes": None, "meals": 5, "full_fast": False,
    "vary": True, "loved": set(), "extra": 0, "since": None, "hide_kcal": False,
}  # fmt: skip


def eaten(menu, day):
    meals = [menu["options"][slot][n] for slot, n in menu["days"][day].items()]
    return [sum(FOODS[p["food"]][what] * p["n"] for meal in meals for p in meal["parts"]) for what in ("kcal", "protein")]


def test_the_table():
    for food, f in FOODS.items():
        # The three parts explain the energy. Fiber and the way TACO counts leave some room.
        assert abs(4 * f["protein"] + 4 * f["carb"] + 9 * f["fat"] - f["kcal"]) <= max(12, 0.25 * f["kcal"]), food
        assert f["one"] != f["many"] or food == "pepino"
        assert "animal" in f["contains"] or not {"meat", "egg", "milk", "lactose"} & set(f["contains"])
        assert ("milk" in f["contains"]) >= ("lactose" in f["contains"])
    used = {food for _, _, must, may in LIGHT for some in (*must, *may) for food in some}
    assert used <= FOODS.keys() and {slot for _, slots, *_ in LIGHT for slot in slots} <= set(SLOTS)
    assert all(abs(sum(split.values()) - 1) < 0.001 and len(split) == n for n, split in SPLIT.items())


def test_the_energy_is_the_one_of_the_source():
    # The table of the National Academies: a man of 19 to 30, 176.1 cm and 69.3 kg would be near these.
    assert round(energy("male", 25, 176, 70, "sitting")) == round(581.47 - 10.83 * 25 + 8.30 * 176 + 14.94 * 70)
    assert round(energy("female", 25, 163, 60, "moving")) == round(710.25 - 7.01 * 25 + 6.54 * 163 + 12.34 * 60)
    woman, man = (energy(sex, 25, 170, 65, "sitting") for sex in ("female", "male"))
    assert woman < energy(None, 25, 170, 65, "sitting") < man


def test_the_target_follows_the_goal():
    goal = {aim: targets(HIM, FOOD | {"aim": aim}) for aim in PACE}
    assert goal["gain"] == {"keep": 2850, "kcal": 3150, "protein": 112}
    assert goal["gain_fast"]["kcal"] > goal["gain"]["kcal"] > goal["keep"]["kcal"] == 2850 > goal["lose"]["kcal"] >= 2350
    assert targets(HIM, FOOD | {"extra": 150})["kcal"] == 3300
    thin = HIM | {"weight_kg": 60}  # nobody that light gets less food from here
    assert targets(thin, FOOD | {"aim": "lose"})["kcal"] == targets(thin, FOOD | {"aim": "keep"})["kcal"]
    assert targets(HIM, FOOD | {"aim": "lose", "extra": -900})["kcal"] >= 0.8 * energy("male", 22, 176, 70, "still") - 25


PEOPLE = [("male", 22, 176, 70), ("female", 30, 160, 52), ("male", 45, 185, 110), ("female", 65, 155, 80), (None, 25, 170, 65)]
RESTRICTIONS = [set(), {"lactose"}, {"gluten", "milk"}, {"vegetarian"}, {"vegan"}, {"egg", "fish", "shrimp", "peanut", "nuts", "soy"}]


@pytest.mark.parametrize("avoid", RESTRICTIONS, ids=lambda avoid: "+".join(sorted(avoid)) or "tudo")
def test_a_week_for_anyone(avoid):
    for (sex, age, height, weight), aim, meals in product(PEOPLE, ("gain", "keep", "lose"), SPLIT):
        food = FOOD | {"height_cm": height, "aim": aim, "meals": meals, "avoid": avoid}
        menu = build_menu({"sex": sex, "age": age, "weight_kg": weight}, food, 7)
        parts = [p for options in menu["options"].values() for meal in options for p in meal["parts"]]
        assert {p["food"] for p in parts} <= allowed(avoid)  # the one that can hurt somebody
        assert all(1 <= p["n"] <= FOODS[p["food"]]["most"] for p in parts)
        kcal, protein = (sum(eaten(menu, day)[i] for day in range(7)) / 7 for i in (0, 1))
        if not menu["short"]:
            assert 0.9 <= kcal / menu["kcal"] <= 1.1 and protein >= 0.9 * menu["protein"]
        else:  # only who takes a lot out, and needs a lot
            assert "vegan" in avoid or len(avoid) > 5 or weight > 100


def test_less_volume_for_who_gets_full_too_soon():
    def plate(**change):
        menu = build_menu(HIM, FOOD | change, 7)
        lunches = [menu["options"]["lunch"][day["lunch"]]["parts"] for day in menu["days"]]
        return sum(FOODS[p["food"]]["grams"] * p["n"] for parts in lunches for p in parts), eaten(menu, 0)[0] / menu["kcal"]

    (usual, _), (light, share) = plate(), plate(full_fast=True)
    assert light < usual * 0.92 and 0.9 <= share <= 1.1


def test_nobody_gets_bored():
    menu = build_menu(HIM, FOOD, 7)
    for slot in ("lunch", "dinner", "breakfast"):
        assert len({day[slot] for day in menu["days"]}) >= 6
    for day in menu["days"]:
        assert menu["options"]["lunch"][day["lunch"]]["key"] != menu["options"]["dinner"][day["dinner"]]["key"]
    lunches = [menu["options"]["lunch"][day["lunch"]]["main"] for day in menu["days"]]
    assert all(a != b for a, b in zip(lunches, lunches[1:], strict=False))
    assert build_menu(HIM, FOOD, 8)["days"] != menu["days"] and build_menu(HIM, FOOD, 7) == menu
    same = build_menu(HIM, FOOD | {"vary": False}, 7)["days"]
    assert same[0] == same[2] == same[4] and same[1] == same[3] and same[0] != same[1]


def test_only_what_a_picky_eater_likes():
    likes = {"arroz", "feijao", "frango", "ovo", "pao", "queijo_minas", "leite", "banana"}
    menu = build_menu(HIM, FOOD | {"likes": likes}, 7)
    assert {p["food"] for options in menu["options"].values() for meal in options for p in meal["parts"]} <= likes
    big = {"height_cm": 190, "activity": "heavy", "aim": "gain_fast", "meals": 3, "likes": {"arroz", "ovo"}}
    tiny = build_menu(HIM | {"weight_kg": 110}, FOOD | big, 7)
    assert tiny["short"] and tiny["short"]["kcal"] < tiny["kcal"]  # it says so, instead of pretending


def test_what_the_person_loves_shows_up_more():
    menu = build_menu(HIM, FOOD, 7)
    rarely = max(range(14), key=lambda n: sum(day["lunch"] == n for day in menu["days"]) == 0)
    key = menu["options"]["lunch"][rarely]["key"]
    loved = build_menu(HIM, FOOD | {"loved": {key}}, 7)
    assert sum(loved["options"]["lunch"][day["lunch"]]["key"] == key for day in loved["days"]) >= 2


def test_the_milk_of_who_cannot_have_it():
    assert "leite_sem_lactose" in eats(FOOD | {"avoid": {"lactose"}}) and "leite_sem_lactose" not in eats(FOOD)
    assert not {"leite", "leite_sem_lactose", "whey"} & eats(FOOD | {"avoid": {"milk"}})
    assert "tofu" in eats(FOOD | {"avoid": {"vegan"}}) and "tofu" not in eats(FOOD | {"avoid": {"vegan", "soy"}})


@pytest.mark.parametrize(
    ("each_week", "aim", "change"),
    [(0.05, "gain", 150), (0.25, "gain", 0), (0.6, "gain", -150), (0, "keep", 0), (0, "lose", -150), (-0.9, "lose", 150)],
)
def test_the_scale_decides(each_week, aim, change):
    start = date(2026, 12, 1)
    weights = [{"date": start + timedelta(days=7 * n), "kg": 70 + each_week * n} for n in range(4)]
    found = check(weights, FOOD | {"aim": aim}, start)
    assert found["change"] == change and found["week_kg"] == each_week
    # Already lean: the app stops asking for a lower weight.
    assert check(weights, FOOD | {"aim": "lose", "height_cm": 200}, start) == check(weights, FOOD | {"aim": "keep"}, start)
    assert check(weights[:2], FOOD, start) is None and check(weights, FOOD, start + timedelta(days=8)) is None


ASK = {"person": HIM, "food": {"height_cm": 176, "activity": "sitting", "aim": "gain"}, "turn": 7}


def test_the_food_is_kept_and_comes_back(person, client):
    first = person.get("/me").json()
    assert first["food"] is first["menu"] is first["food_check"] is None
    menu = client.post("/food/menu", json=ASK).json()
    assert menu == build_menu(HIM, FOOD | {"meals": 4}, 7)
    assert person.put("/me/food", json={"food": ASK["food"], "menu": menu}).status_code == 204
    me = person.get("/me").json()
    assert me["menu"] == menu and me["food"]["meals"] == 4 and me["food"]["likes"] is None and me["food_check"] is None
    assert "food" in person.get("/me/export").json()["profile"][0]


def test_the_check_reads_the_weights_of_the_account(person, conn):
    menu = person.post("/food/menu", json=ASK).json()
    person.put("/me/food", json={"food": ASK["food"], "menu": menu})
    conn.execute("insert into weights select user_id, local_date - n * 7, 70 from weights, generate_series(1, 3) n")
    assert person.get("/me").json()["food_check"] == {"week_kg": 0, "low_kg": 0.17, "high_kg": 0.35, "change": 150}
    fixed = ASK["food"] | {"extra": 150, "since": person.get("/me").json()["today"]["date"]}
    person.put("/me/food", json={"food": fixed, "menu": menu})
    assert person.get("/me").json()["food_check"] is None  # it waits for the new target to show on the scale


def test_who_needs_a_nutritionist_gets_no_numbers(person):
    ill = ASK["food"] | {"care": True}
    assert person.post("/food/menu", json=ASK | {"food": ill}).status_code == 409
    assert person.put("/me/food", json={"food": ill, "menu": person.post("/food/menu", json=ASK).json()}).status_code == 422
    assert person.put("/me/food", json={"food": ill, "menu": None}).status_code == 204
    assert person.get("/me").json()["menu"] is None


def test_refuses_what_makes_no_sense(person):
    def answer(**change):
        return person.post("/food/menu", json=ASK | {"food": ASK["food"] | change})

    assert answer(likes=["arroz"]).json()["detail"].startswith("Marca pelo menos uma proteína")
    assert answer(likes=["ovo"]).json()["detail"].startswith("Marca pelo menos uma base")
    for wrong in ({"height_cm": 50}, {"likes": ["pedra"]}, {"avoid": ["<b>"]}, {"meals": 9}, {"extra": 9000}):
        assert answer(**wrong).status_code == 422
    assert person.post("/food/menu", json=ASK | {"person": HIM | {"age": 17}}).status_code == 422
    menu = answer().json()
    menu["days"][0]["lunch"] = 99
    assert person.put("/me/food", json={"food": ASK["food"], "menu": menu}).status_code == 422


def test_the_words_of_the_person_become_choices(person, monkeypatch):
    said = {"text": "só como ovo e arroz, odeio peixe"}
    assert person.post("/food/taste", json=said).status_code == 503  # without the AI, the list is still there
    seen = []
    answer = {"come": ["ovo", "arroz", "pedra", "peixe"], "nao_come": ["peixe", "atum"], "so_isso": True}
    monkeypatch.setattr(ai, "_groq", lambda rules, text, schema: seen.append((text, schema)) or answer)
    assert person.post("/food/taste", json=said).json() == {"likes": ["arroz", "ovo"], "dislikes": ["peixe", "atum"], "only": True}
    assert said["text"] in seen[0][0] and "ana@consta.app" not in seen[0][0]
    assert all(f'"{food}": "{f["name"]}"' in seen[0][0] for food, f in FOODS.items())
    monkeypatch.setattr(ai, "_groq", lambda *_: {"come": [], "nao_come": [], "so_isso": False})
    assert person.post("/food/taste", json=said).status_code == 503


def test_only_for_who_is_logged_in(client):
    assert client.post("/food/taste", json={"text": "gosto de ovo"}).status_code == 401
    assert client.put("/me/food", json={"food": ASK["food"] | {"care": True}, "menu": None}).status_code == 401
    assert sign_up(client).put("/me/food", json={"food": ASK["food"] | {"care": True}, "menu": None}).status_code == 409
