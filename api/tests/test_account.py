import json
from base64 import urlsafe_b64encode
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import parse_qs, urlsplit

import httpx2
import pytest
from fastapi import HTTPException

from app import account, google, mail
from tests.conftest import ACCOUNT, new_draft, save, sign_up


def test_sign_up_log_out_and_back_in(client):
    assert client.post("/users", json=ACCOUNT).status_code == 201
    assert client.get("/me").json() == {"email": ACCOUNT["email"], "has_password": True, "food_open": True, "answers": None}
    assert client.post("/users", json=ACCOUNT | {"email": "ANA@consta.app"}).status_code == 409
    old = client.cookies["session"]
    assert client.delete("/sessions").status_code == 204
    client.cookies.set("session", old)
    assert client.get("/me").status_code == 401  # a stolen cookie dies with the logout
    login = {"email": " Ana@Consta.app ", "password": ACCOUNT["password"]}
    assert client.post("/sessions", json=login).status_code == 201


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
        '{"email": "a\\u0000@consta.app", "password": "senha-boa-123"}',
        '{"email": "a\\u200b@consta.app", "password": "senha-boa-123"}',
        '{"email": "a@consta.app", "password": "senha-boa-123\\ud800"}',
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
    sign_up(client)
    client.cookies.clear()
    answer = client.post("/sessions", content=json.dumps(ACCOUNT), headers={"content-type": kind})
    assert answer.status_code == 422 and "session" not in client.cookies


def test_personal_answers_are_never_cached(person):
    answer = person.get("/me")
    assert answer.headers["cache-control"] == "no-store" and "hash" not in answer.text
    cookie = person.post("/sessions", json=ACCOUNT).headers["set-cookie"]
    assert all(rule in cookie for rule in ("HttpOnly", "Secure", "SameSite=lax", "Path=/"))


@pytest.mark.parametrize("path", ["/me", "/me/export", "/progress", "/me/reminder"])
def test_everything_personal_needs_login(client, path):
    assert client.get(path).status_code == 401


def test_change_the_password(client):
    sign_up(client)
    other = client.cookies["session"]
    client.cookies.clear()
    client.post("/sessions", json=ACCOUNT)
    change = {"current": ACCOUNT["password"], "password": "outra-senha-456"}
    assert client.put("/me/password", json=change | {"current": "errada-123"}).status_code == 401
    assert client.put("/me/password", json=change | {"password": "12345678"}).status_code == 422
    assert client.put("/me/password", json=change).status_code == 204
    assert client.get("/me").status_code == 200  # this device stays in
    client.cookies.clear()
    client.cookies.set("session", other)
    assert client.get("/me").status_code == 401  # and the others leave
    assert client.post("/sessions", json=ACCOUNT).status_code == 401
    assert client.post("/sessions", json=ACCOUNT | {"password": "outra-senha-456"}).status_code == 201


def test_who_only_uses_google_has_no_password_to_change(client, conn):
    sign_up(client)
    conn.execute("update users set password_hash = null")
    assert client.put("/me/password", json={"current": "", "password": "outra-senha-456"}).status_code == 409


def test_export_then_delete_everything(person, conn):
    first = person.get("/me").json()["days"][0]["exercises"][0]["exercise_id"]
    today = person.get("/me").json()["today"]["date"]
    done = {"exercise_id": first, "number": 1, "weight_kg": 40, "reps": 10}
    assert person.put(f"/workouts/{today}", json={"day": 0, "sets": [done], "finished": True}).status_code == 204
    mine = conn.execute("select max(id) as id from workouts").fetchone()["id"]
    data = person.get("/me/export").json()
    assert data["sets"][0]["reps"] == 10 and data["profile"] and data["plans"]
    assert "password" not in str(data)
    assert person.post("/me/delete", json={"typed": "errada-123"}).status_code == 401
    assert person.post("/me/delete", json={"typed": ACCOUNT["password"]}).status_code == 204
    assert person.get("/me").status_code == 401
    assert conn.execute("select count(*) as n from workout_sets where workout_id = %s", [mine]).fetchone()["n"] == 0


# Forgotten password


@pytest.fixture
def mailbox(monkeypatch):
    sent = []
    monkeypatch.setenv("RESEND_API_KEY", "chave-de-teste")
    monkeypatch.setenv("MAIL_FROM", "Consta <oi@consta.test>")

    def post(url, **request):
        sent.append(request["json"])
        return httpx2.Response(200, json={}, request=httpx2.Request("POST", url))

    monkeypatch.setattr(mail.httpx2, "post", post)
    return sent


def test_forgotten_password(client, mailbox, conn):
    sign_up(client)
    thief = dict(client.cookies)
    client.cookies.clear()
    ask = lambda email: client.post("/password-resets", json={"email": email})
    known, unknown = ask(ACCOUNT["email"]), ask("ninguem@consta.app")
    assert (known.status_code, known.text) == (unknown.status_code, unknown.text) == (202, '{"ok":true}')
    ask(ACCOUNT["email"])  # twice in a row sends one e-mail: the free plan has 100 a day
    assert [m["to"] for m in mailbox] == [ACCOUNT["email"]]

    token = mailbox[0]["text"].split("https://consta.test/senha#")[1].split()[0]
    new = {"token": token, "password": "outra-senha-boa"}
    assert client.put("/password-resets", json=new | {"password": "12345678"}).status_code == 422
    assert client.put("/password-resets", json=new).status_code == 200
    assert client.get("/me").status_code == 200  # already inside
    assert client.put("/password-resets", json=new).status_code == 410  # works once
    client.cookies.clear()
    client.cookies.update(thief)
    assert client.get("/me").status_code == 401  # whoever was inside with the old one is out
    assert client.post("/sessions", json=ACCOUNT).status_code == 401
    assert client.post("/sessions", json=ACCOUNT | {"password": "outra-senha-boa"}).status_code == 201


def test_reset_link_expires(client, mailbox, conn):
    sign_up(client)
    client.post("/password-resets", json={"email": ACCOUNT["email"]})
    conn.execute("update password_resets set created_at = now() - interval '61 minutes'")
    token = mailbox[0]["text"].split("#")[1].split()[0]
    assert client.put("/password-resets", json={"token": token, "password": "outra-senha-boa"}).status_code == 410


def test_says_so_when_the_mail_is_not_set_up(client):
    assert client.post("/password-resets", json={"email": ACCOUNT["email"]}).status_code == 503


# Google


@pytest.fixture
def with_google(client, monkeypatch):
    """Goes to a pretend Google and comes back as this person."""
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "consta")
    monkeypatch.setenv("GOOGLE_CLIENT_SECRET", "segredo")

    def go(change=None, state=None, **person):
        person = {"aud": "consta", "sub": "g1", "email": "Ana@consta.app", "email_verified": True} | person

        def post(url, data, **_):
            assert google._public(data["code_verifier"]) == sent["code_challenge"][0]
            middle = urlsafe_b64encode(json.dumps(person).encode()).decode().rstrip("=")
            return httpx2.Response(200, json={"id_token": f"a.{middle}.c"}, request=httpx2.Request("POST", url))

        monkeypatch.setattr(google.httpx2, "post", post)
        there = client.get("/google", follow_redirects=False)
        sent = parse_qs(urlsplit(there.headers["location"]).query)
        if change:
            change()
        query = {"code": "codigo", "state": state or sent["state"][0]}
        return client.get("/google/callback", params=query, follow_redirects=False).headers["location"]

    return go


def test_google_creates_the_account_and_comes_back_to_the_same_one(client, with_google):
    assert with_google() == "https://consta.test/app#entrou"
    assert client.get("/me").json() == {"email": "ana@consta.app", "has_password": False, "food_open": True, "answers": None}
    save(client, new_draft(client))
    client.cookies.clear()
    with_google(email="novo@consta.app")  # they changed the e-mail at Google
    assert client.get("/me").json()["answers"]
    assert client.post("/me/delete", json={"typed": "outro@consta.app"}).status_code == 401
    assert client.post("/me/delete", json={"typed": "Ana@consta.app"}).status_code == 204


def test_google_takes_over_an_account_nobody_proved_to_own(client, with_google):
    sign_up(client)
    stranger = dict(client.cookies)
    client.cookies.clear()
    with_google()
    client.cookies.clear()
    client.cookies.update(stranger)
    assert client.get("/me").status_code == 401
    assert client.post("/sessions", json=ACCOUNT).status_code == 401


@pytest.mark.parametrize("wrong", [{"state": "inventado"}, {"aud": "outro-site"}, {"email_verified": False}])
def test_refuses_a_wrong_answer_from_google(client, with_google, wrong):
    assert with_google(**wrong) == "https://consta.test/entrar#google"
    assert client.get("/me").status_code == 401


def test_google_answer_only_works_in_the_browser_that_asked(client, with_google):
    assert with_google(change=client.cookies.clear) == "https://consta.test/entrar#google"


@pytest.mark.parametrize(("start", "page"), [("/google", "entrar"), ("/google?newcomer=true", "cadastro")])
def test_google_that_fails_goes_back_to_the_page_the_person_was_on(client, monkeypatch, start, page):
    def back(path):
        return client.get(path, follow_redirects=False).headers["location"]

    assert back(start) == f"https://consta.test/{page}#google"  # not set up
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "consta")
    monkeypatch.setenv("GOOGLE_CLIENT_SECRET", "segredo")
    assert back(start).startswith("https://accounts.google.com/")
    assert back("/google/callback?error=access_denied") == f"https://consta.test/{page}#google"  # gave up there
