import hashlib
import secrets
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from threading import Lock
from typing import Annotated

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, BackgroundTasks, Cookie, Depends, HTTPException, Response
from pydantic import BaseModel, Field, StringConstraints

from app import mail
from app.db import Db
from app.public import limit

router = APIRouter()
SESSION_DAYS = 30
RESET_MINUTES = 60
MAX_FAILURES, FAILURE_WINDOW = 10, 15 * 60
_failures: dict[str, list[float]] = {}  # shortcut: lives in one process, move to the database with two servers
_counting = Lock()


# OWASP's first choice, at its 19 MB setting. The free server has 512 MB and a tenth of a processor.
_hasher = PasswordHasher(time_cost=2, memory_cost=19 * 1024, parallelism=1)
# Two threads of its own: a crowd logging in waits in line. In the server's 40 threads, each one would keep its 19 MB.
_hashing = ThreadPoolExecutor(2)


def hash_password(password: str) -> str:
    return _hashing.submit(_hasher.hash, password).result()


def check_password(password: str, stored: str) -> bool:
    try:
        return _hashing.submit(_hasher.verify, stored, password).result()
    except VerifyMismatchError:
        return False


_NOBODY = hash_password(secrets.token_hex())  # an unknown e-mail takes as long as a wrong password


def _check_login(email: str, password: str, stored: str | None) -> None:
    now = time.monotonic()
    with _counting:
        recent = [t for t in _failures.get(email, []) if now - t < FAILURE_WINDOW]
        if len(recent) >= MAX_FAILURES:
            raise HTTPException(429, "Muitas tentativas. Espera 15 minutos e tenta de novo.")
        if len(_failures) > 10_000:  # someone is flooding random e-mails
            _failures.clear()
        # Counted before the check: guesses sent all at once must not slip through while it runs.
        _failures[email] = [*recent, now]
    if not (check_password(password, stored or _NOBODY) and stored):
        raise HTTPException(401, "E-mail ou senha não conferem.")
    _failures.pop(email, None)


# The favorites of whoever guesses passwords. Ten tries every 15 minutes would get to them.
_COMMON = set(
    ["12345678", "123456789", "1234567890", "0123456789", "987654321", "87654321", "password", "password1", "password123", "qwertyui", "qwertyuiop", "qwerty123", "asdfghjkl", "1q2w3e4r", "1q2w3e4r5t", "abc12345", "abcd1234", "senha123", "senha1234", "senha12345", "senha123456", "minhasenha", "mudar123", "brasil123", "flamengo", "corinthians", "palmeiras", "saopaulo", "vascodagama", "internet", "iloveyou", "sunshine", "princesa", "familia123", "deusefiel", "jesuscristo", "jesus123", "gabriel123", "academia", "academia123", "consta123"]
)


def _easy_to_guess(password: str, email: str) -> bool:
    typed = password.lower()
    return typed in _COMMON or len(set(typed)) < 4 or typed in (email, email.split("@")[0])


def _token_hash(token: str) -> bytes:
    return hashlib.sha256(token.encode()).digest()


def start_session(db: Db, response: Response, user_id: int) -> None:
    token = secrets.token_urlsafe(32)
    db.execute("delete from sessions where expires_at < now()")
    db.execute(
        "insert into sessions values (%s, %s, now() + make_interval(days => %s))",
        [_token_hash(token), user_id, SESSION_DAYS],
    )
    response.set_cookie(
        "session", token, max_age=SESSION_DAYS * 86400, httponly=True, secure=True, samesite="lax"
    )


def current_user(db: Db, session: Annotated[str, Cookie()] = "") -> dict:
    user = db.execute(
        """select u.*, (now() at time zone u.timezone)::date as today
           from sessions s join users u on u.id = s.user_id
           where s.token_hash = %s and s.expires_at > now()""",
        [_token_hash(session)],
    ).fetchone()
    if not user:
        raise HTTPException(401, "Entra na sua conta pra continuar.")
    return user


User = Annotated[dict, Depends(current_user)]
Email = Annotated[
    str,
    # \p{C} is every invisible character: the database refuses some, and the others make two e-mails look the same.
    StringConstraints(
        strip_whitespace=True, to_lower=True, max_length=254, pattern=r"^[^@\s\p{C}]+@[^@\s\p{C}]+\.[^@\s\p{C}]+$"
    ),
]
Password = Annotated[str, Field(min_length=8, max_length=128)]


class NewUser(BaseModel):
    model_config = {"json_schema_extra": {"examples": [{"email": "voce@email.com", "password": "uma-senha-boa"}]}}

    email: Email
    password: Password


class Login(BaseModel):
    email: Email
    password: Annotated[str, Field(max_length=128)]


class Confirm(BaseModel):
    typed: Annotated[str, Field(max_length=254)]  # the password, or the e-mail for who only uses Google


class ChangePassword(BaseModel):
    current: Annotated[str, Field(max_length=128)]
    password: Password


class Forgot(BaseModel):
    email: Email


class NewPassword(BaseModel):
    token: Annotated[str, Field(max_length=100)]
    password: Password


def _refuse_easy(password: str, email: str) -> None:
    if _easy_to_guess(password, email):
        raise HTTPException(422, "Essa senha é fácil de adivinhar. Escolhe outra.")


@router.post("/users", status_code=201, dependencies=[limit("users", 20, 3600)])
def sign_up(new: NewUser, db: Db, response: Response):
    _refuse_easy(new.password, new.email)
    user = db.execute(
        "insert into users (email, password_hash) values (%s, %s) on conflict (lower(email)) do nothing returning id",
        [new.email, hash_password(new.password)],
    ).fetchone()
    if not user:
        raise HTTPException(409, "Já existe uma conta com esse e-mail. Entra nela, ou usa outro.")
    start_session(db, response, user["id"])
    return {"email": new.email}


@router.post("/sessions", status_code=201, dependencies=[limit("sessions", 60, 15 * 60)])
def log_in(login: Login, db: Db, response: Response):
    user = db.execute("select * from users where lower(email) = %s", [login.email]).fetchone()
    _check_login(login.email, login.password, user and user["password_hash"])
    start_session(db, response, user["id"])
    return {"email": user["email"]}


@router.delete("/sessions", status_code=204)
def log_out(db: Db, response: Response, session: Annotated[str, Cookie()] = ""):
    db.execute("delete from sessions where token_hash = %s", [_token_hash(session)])
    response.delete_cookie("session", httponly=True, secure=True, samesite="lax")


@router.post("/password-resets", status_code=202, dependencies=[limit("resets", 10, 3600)])
def forgot_password(forgot: Forgot, db: Db, after: BackgroundTasks):
    """Always the same answer: it must not tell who has an account. The e-mail goes out after it."""
    if not mail.ready():
        raise HTTPException(503, "A recuperação por e-mail ainda não tá ligada.")
    token = secrets.token_urlsafe(32)
    sent = db.execute(
        """insert into password_resets (user_id, token_hash) select id, %s from users where lower(email) = %s
           on conflict (user_id) do update set token_hash = excluded.token_hash, created_at = now()
           where password_resets.created_at < now() - interval '2 minutes' returning user_id""",
        [_token_hash(token), forgot.email],
    ).fetchone()
    if sent:
        after.add_task(mail.send_reset, forgot.email, token, RESET_MINUTES)
    return {"ok": True}


@router.put("/password-resets")
def reset_password(new: NewPassword, db: Db, response: Response):
    user = db.execute(
        """select u.id, u.email from password_resets r join users u on u.id = r.user_id
           where r.token_hash = %s and r.created_at > now() - make_interval(mins => %s)""",
        [_token_hash(new.token), RESET_MINUTES],
    ).fetchone()
    if not user:
        raise HTTPException(410, "Esse link já foi usado ou venceu. Pede outro.")
    _refuse_easy(new.password, user["email"])
    db.execute("update users set password_hash = %s where id = %s", [hash_password(new.password), user["id"]])
    db.execute("delete from password_resets where user_id = %s", [user["id"]])
    db.execute("delete from sessions where user_id = %s", [user["id"]])  # whoever was inside with the old one leaves
    _failures.pop(user["email"], None)
    start_session(db, response, user["id"])
    return {"email": user["email"]}


@router.put("/me/password", status_code=204)
def change_password(change: ChangePassword, user: User, db: Db, response: Response):
    if not user["password_hash"]:
        raise HTTPException(409, "Sua conta entra pelo Google e não tem senha.")
    _check_login(user["email"], change.current, user["password_hash"])
    _refuse_easy(change.password, user["email"])
    db.execute("update users set password_hash = %s where id = %s", [hash_password(change.password), user["id"]])
    db.execute("delete from sessions where user_id = %s", [user["id"]])  # every other device has to log in again
    start_session(db, response, user["id"])


@router.get("/me/export")
def export(user: User, db: Db):
    def rows(sql: str) -> list[dict]:
        return db.execute(sql, [user["id"]]).fetchall()

    return {
        "account": {k: user[k] for k in ("email", "timezone", "created_at", "consented_at")},
        "profile": rows("select * from profiles where user_id = %s"),
        "plans": rows(
            """select p.created_at, p.made_by, p.active, d.position as day, d.kind, e.name, x.sets, x.min_reps, x.max_reps
               from plans p join plan_days d on d.plan_id = p.id join plan_exercises x on x.plan_day_id = d.id
               join exercises e on e.id = x.exercise_id
               where p.user_id = %s order by p.id, d.position, x.position"""
        ),
        "refused_exercises": rows(
            "select e.name, r.reason from refused_exercises r join exercises e on e.id = r.exercise_id where r.user_id = %s"
        ),
        "workouts": rows("select local_date, finished_at from workouts where user_id = %s order by local_date"),
        "sets": rows(
            """select w.local_date, e.name, s.set_number, s.weight_kg, s.reps, s.reps_left
               from workouts w join workout_sets s on s.workout_id = w.id join exercises e on e.id = s.exercise_id
               where w.user_id = %s order by w.local_date, e.name, s.set_number"""
        ),
        "weights": rows("select local_date, weight_kg from weights where user_id = %s order by 1"),
        "days": rows("select local_date, protein_g, water_ml, slept_enough, eaten, cardio_min from daily_logs where user_id = %s order by 1"),
        "exported_on": date.today(),
    }


# POST and not DELETE: what was typed goes in the body, and some proxies drop the body of a DELETE.
@router.post("/me/delete", status_code=204)
def delete_account(confirm: Confirm, user: User, db: Db, response: Response):
    if user["password_hash"]:
        _check_login(user["email"], confirm.typed, user["password_hash"])
    elif confirm.typed.strip().lower() != user["email"]:
        raise HTTPException(401, "O e-mail não confere.")
    db.execute("delete from users where id = %s", [user["id"]])
    response.delete_cookie("session", httponly=True, secure=True, samesite="lax")
