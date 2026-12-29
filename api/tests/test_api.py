from concurrent.futures import ThreadPoolExecutor
from datetime import date

import pytest
from fastapi import HTTPException

from app import account
from tests.conftest import ACCOUNT, ANSWERS


def start(client):
    plan = client.post("/plans").json()
    return client.post("/workouts", json={"plan_day_id": plan["days"][0]["id"]}).json()


def other_person(client):
    client.cookies.clear()
    assert client.post("/users", json=ACCOUNT | {"email": "outra@consta.app"}).status_code == 201
    return client


def test_sign_up_log_out_and_back_in(client):
    assert client.post("/users", json=ACCOUNT).status_code == 201
    assert client.get("/me").json()["email"] == ACCOUNT["email"]
    assert client.post("/users", json=ACCOUNT | {"email": "ANA@consta.app"}).status_code == 409
    old = client.cookies["session"]
    assert client.delete("/sessions").status_code == 204
    client.cookies.set("session", old)
    assert client.get("/me").status_code == 401  # a stolen cookie dies with the logout
    login = {"email": " Ana@Consta.app ", "password": ACCOUNT["password"]}
    assert client.post("/sessions", json=login).status_code == 201


def test_account_needs_consent_and_a_real_password(client):
    assert client.post("/users", json=ACCOUNT | {"consent": False}).status_code == 422
    assert client.post("/users", json=ACCOUNT | {"password": "curta"}).status_code == 422


def test_login_stops_after_ten_failures(client):
    client.post("/users", json=ACCOUNT | {"email": "forca@consta.app"})
    wrong = {"email": "forca@consta.app", "password": "errada-123"}
    assert [client.post("/sessions", json=wrong).status_code for _ in range(11)] == [401] * 10 + [429]


def test_guesses_sent_together_do_not_slip_through(monkeypatch):
    monkeypatch.setattr(account, "check_password", lambda *_: account.time.sleep(0.05))

    def guess(_):
        with pytest.raises(HTTPException) as error:
            account._check_login("juntas@consta.app", "errada-123", "hash")
        return error.value.status_code

    with ThreadPoolExecutor(30) as threads:
        assert sorted(threads.map(guess, range(30))) == [401] * 10 + [429] * 20


@pytest.mark.parametrize("password", ["12345678", "SENHA123", "aabbaabb", "ana@consta.app"])
def test_refuses_easy_passwords(client, password):
    answer = client.post("/users", json=ACCOUNT | {"password": password})
    assert answer.status_code == 422 and "adivinhar" in answer.json()["detail"]


@pytest.mark.parametrize(
    "body",
    [
        '{"name": "a\\u0000b", "email": "a@consta.app", "password": "senha-boa-123", "consent": true}',
        '{"name": "Ana", "email": "a\\u0000@consta.app", "password": "senha-boa-123", "consent": true}',
        '{"name": "Ana", "email": "a\\u200b@consta.app", "password": "senha-boa-123", "consent": true}',
        '{"name": "Ana", "email": "a@consta.app", "password": "senha-boa-123\\ud800", "consent": true}',
    ],
)
def test_invisible_characters_are_refused_not_a_crash(client, body):
    answer = client.post("/users", content=body, headers={"content-type": "application/json"})
    assert answer.status_code == 422 and "senha-boa" not in answer.text  # and the answer never repeats the password


def test_huge_bodies_are_refused(client):
    assert client.post("/sessions", json={"email": "a" * 100_000, "password": "x"}).status_code == 413


@pytest.mark.parametrize("kind", ["text/plain", "application/x-www-form-urlencoded", "multipart/form-data"])
def test_another_site_cannot_log_someone_in(client, kind):
    # The only kinds a page can send to another site without asking first.
    client.post("/users", json=ACCOUNT)
    client.cookies.clear()
    body = f'{{"email": "{ACCOUNT["email"]}", "password": "{ACCOUNT["password"]}"}}'
    assert client.post("/sessions", content=body, headers={"content-type": kind}).status_code == 422
    assert "session" not in client.cookies


def test_personal_answers_are_never_cached(person):
    answer = person.get("/me")
    assert answer.headers["cache-control"] == "no-store" and "password" not in answer.text
    cookie = person.post("/sessions", json={"email": ACCOUNT["email"], "password": ACCOUNT["password"]}).headers["set-cookie"]
    assert all(rule in cookie for rule in ("HttpOnly", "Secure", "SameSite=lax", "Path=/"))


@pytest.mark.parametrize("path", ["/me", "/me/export", "/plans/current", "/today", "/workouts"])
def test_everything_personal_needs_login(client, path):
    assert client.get(path).status_code == 401


@pytest.mark.parametrize("change", [{"age": 17}, {"age": 200}, {"weekdays": [0]}, {"weekdays": list(range(7))}, {"weight_kg": 7}])
def test_refuses_bad_answers(person, change):
    assert person.put("/me/profile", json=ANSWERS | change).status_code == 422


@pytest.mark.parametrize("change", [{"health_alert": True}, {"age": 70}])
def test_no_plan_before_the_doctor_clears(person, change):
    person.put("/me/profile", json=ANSWERS | change)
    assert person.post("/plans").status_code == 403
    person.post("/me/clearance")
    assert person.post("/plans").status_code == 201


def test_plan_follows_the_answers(person):
    person.put("/me/profile", json=ANSWERS | {"weekdays": [6, 0, 2], "pain_areas": ["knee"]})
    person.post("/plans")
    plan = person.post("/plans").json()  # the second one replaces the first
    assert [d["weekday"] for d in plan["days"]] == [0, 2, 6]
    assert "Afundo" not in {e["name"] for d in plan["days"] for e in d["exercises"]}
    assert person.get("/plans/current").json() == plan


def test_swaps_are_for_the_same_muscle(person):
    bench = person.post("/plans").json()["days"][0]["exercises"][0]
    swaps = person.get(f"/exercises/{bench['id']}/swaps").json()
    assert swaps and all(s["muscle"] == bench["muscle"] and s["id"] != bench["id"] for s in swaps)


def test_workout_from_start_to_finish(person):
    workout = start(person)
    first = workout["exercises"][0]
    assert first["last"] is None and first["suggested_kg"] is None
    url = f"/workouts/{workout['id']}/sets/{first['id']}/1"
    assert person.put(url, json={"weight_kg": 40, "reps": 12, "reps_left": 5}).json() == {"next_set_kg": 42.5}
    person.put(url, json={"weight_kg": 40, "reps": 11, "reps_left": 3})
    again = person.post("/workouts", json={}).json()
    assert again["id"] == workout["id"] and [s["reps"] for s in again["sets"]] == [11]
    assert person.post(f"/workouts/{workout['id']}/finish").status_code == 204
    assert person.get("/today").json()["done"]["workout"] is True


def test_last_workout_sets_the_next_load(person, conn):
    workout = start(person)
    first = workout["exercises"][0]
    for n in range(1, first["sets"] + 1):
        person.put(f"/workouts/{workout['id']}/sets/{first['id']}/{n}", json={"weight_kg": 60, "reps": 12})
    conn.execute("update workouts set local_date = '2026-01-05' where id = %s", [workout["id"]])
    today = start(person)["exercises"][0]
    assert today["last"]["weight_kg"] == 60 and today["suggested_kg"] == 62.5
    assert person.get(f"/exercises/{first['id']}/progress").json()[0]["weight_kg"] == 60


def test_nobody_touches_someone_elses_workout(person):
    workout = start(person)
    plan_day = person.get("/plans/current").json()["days"][0]["id"]
    other = other_person(person)
    url = f"/workouts/{workout['id']}"
    assert other.put(f"{url}/sets/{workout['exercises'][0]['id']}/1", json={"weight_kg": 1, "reps": 1}).status_code == 404
    assert other.post(f"{url}/finish").status_code == 404
    assert other.post("/workouts", json={"plan_day_id": plan_day}).status_code == 404


def test_today_keeps_what_was_not_sent(person):
    person.patch("/today", json={"protein_g": 98})
    person.patch("/today", json={"water_ml": 2500})
    today = person.patch("/today", json={"slept_enough": True}).json()
    assert today["protein"] == {"g": 98, "target_g": 112}
    assert {k: today["done"][k] for k in ("protein", "water", "sleep")} == dict.fromkeys(("protein", "water", "sleep"), True)


def test_export_then_delete_everything(person, conn):
    workout = start(person)
    person.put(f"/workouts/{workout['id']}/sets/{workout['exercises'][0]['id']}/1", json={"weight_kg": 40, "reps": 10})
    data = person.get("/me/export").json()
    assert data["sets"][0]["reps"] == 10 and data["profile"] and data["plans"]
    assert "password" not in str(data)
    assert person.post("/me/delete", json={"password": "errada-123"}).status_code == 401
    assert person.post("/me/delete", json={"password": ACCOUNT["password"]}).status_code == 204
    assert person.get("/me").status_code == 401
    assert conn.execute("select count(*) as n from workout_sets where workout_id = %s", [workout["id"]]).fetchone()["n"] == 0


def test_rest_day_counts_as_done_but_never_locks_the_workout(person):
    rest = [d for d in range(7) if d != date.fromisoformat(person.get("/today").json()["date"]).weekday()][:5]
    person.put("/me/profile", json=ANSWERS | {"weekdays": rest})
    person.post("/plans")
    today = person.get("/today").json()
    assert today["done"]["workout"] is True and today["training_day"] is False
    assert person.post("/workouts", json={}).status_code == 200


def test_the_workout_waits_for_who_missed_it(person, conn):
    days = person.post("/plans").json()["days"]

    def train(when, sets=True):
        workout = person.post("/workouts", json={}).json()
        if sets:
            url = f"/workouts/{workout['id']}/sets/{workout['exercises'][0]['id']}/1"
            assert person.put(url, json={"weight_kg": 10, "reps": 10}).status_code == 200
        conn.execute("update workouts set local_date = %s where id = %s", [when, workout["id"]])
        return workout["exercises"]

    def names(day):
        return [e["name"] for e in day["exercises"]]

    order = [[e["name"] for e in train(f"2026-01-{n:02}")] for n in range(1, len(days) + 1)]
    assert order == [names(d) for d in days]  # whatever the day of the week is
    assert person.get("/today").json()["workout"]["kind"] == days[0]["kind"]  # and then it starts over
    train("2026-01-20", sets=False)  # opened by mistake: does not take the turn
    assert [e["name"] for e in train("2026-01-21")] == names(days[0])
    person.post("/plans")  # a new plan goes on from the same point
    assert person.get("/today").json()["workout"]["kind"] == days[1]["kind"]


def test_health_and_sources_are_public(client):
    assert client.get("/health").json() == {"ok": True}
    assert all(s["url"].startswith("https://doi.org/") for s in client.get("/sources").json().values())
