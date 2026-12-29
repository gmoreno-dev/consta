import hashlib
import hmac
import secrets
import time
from datetime import date
from typing import Annotated, Literal
from zoneinfo import available_timezones

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response
from pydantic import AfterValidator, BaseModel, Field, StringConstraints

from app.db import Db

router = APIRouter()
SESSION_DAYS = 30
MAX_FAILURES, FAILURE_WINDOW = 10, 15 * 60
_failures: dict[str, list[float]] = {}  # shortcut: lives in one process, move to the database with two servers


def _scrypt(password: str, salt: bytes) -> bytes:
    # OWASP's 16 MB setting: the free server has little memory.
    return hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=5, maxmem=64 * 1024 * 1024)


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    return f"{salt.hex()}:{_scrypt(password, salt).hex()}"


def check_password(password: str, stored: str) -> bool:
    salt, digest = stored.split(":")
    return hmac.compare_digest(_scrypt(password, bytes.fromhex(salt)), bytes.fromhex(digest))


_NOBODY = hash_password(secrets.token_hex())  # an unknown e-mail takes as long as a wrong password


def _check_login(email: str, password: str, stored: str | None) -> None:
    now = time.monotonic()
    recent = [t for t in _failures.get(email, []) if now - t < FAILURE_WINDOW]
    if len(recent) >= MAX_FAILURES:
        raise HTTPException(429, "Muitas tentativas. Espera 15 minutos e tenta de novo.")
    if check_password(password, stored or _NOBODY) and stored:
        _failures.pop(email, None)
        return
    if len(_failures) > 10_000:  # someone is flooding random e-mails
        _failures.clear()
    _failures[email] = [*recent, now]
    raise HTTPException(401, "E-mail ou senha não conferem.")


def _token_hash(token: str) -> bytes:
    return hashlib.sha256(token.encode()).digest()


def _start_session(db: Db, response: Response, user_id: int) -> None:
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
    str, StringConstraints(strip_whitespace=True, to_lower=True, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
]
Password = Annotated[str, Field(min_length=8, max_length=128)]


def _known_timezone(name: str) -> str:
    if name not in available_timezones():
        raise ValueError("fuso horário desconhecido")
    return name


class NewUser(BaseModel):
    model_config = {"json_schema_extra": {"examples": [
        {"name": "Seu nome", "email": "voce@email.com", "password": "uma-senha-boa", "consent": True}
    ]}}  # fmt: skip

    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
    email: Email
    password: Password
    timezone: Annotated[str, AfterValidator(_known_timezone)] = "America/Sao_Paulo"
    consent: Literal[True]  # LGPD: the person agreed to the use of their health data


class Login(BaseModel):
    email: Email
    password: Annotated[str, Field(max_length=128)]


class Confirm(BaseModel):
    password: Annotated[str, Field(max_length=128)]


@router.post("/users", status_code=201)
def sign_up(new: NewUser, db: Db, response: Response):
    user = db.execute(
        """insert into users (name, email, password_hash, timezone) values (%s, %s, %s, %s)
           on conflict (lower(email)) do nothing returning id""",
        [new.name, new.email, hash_password(new.password), new.timezone],
    ).fetchone()
    if not user:
        raise HTTPException(409, "Já existe uma conta com esse e-mail.")
    _start_session(db, response, user["id"])
    return {"name": new.name, "email": new.email}


@router.post("/sessions", status_code=201)
def log_in(login: Login, db: Db, response: Response):
    user = db.execute("select * from users where lower(email) = %s", [login.email]).fetchone()
    _check_login(login.email, login.password, user and user["password_hash"])
    _start_session(db, response, user["id"])
    return {"name": user["name"], "email": user["email"]}


@router.delete("/sessions", status_code=204)
def log_out(db: Db, response: Response, session: Annotated[str, Cookie()] = ""):
    db.execute("delete from sessions where token_hash = %s", [_token_hash(session)])
    response.delete_cookie("session", httponly=True, secure=True, samesite="lax")


@router.get("/me")
def me(user: User, db: Db):
    profile = db.execute("select * from profiles where user_id = %s", [user["id"]]).fetchone()
    return {"name": user["name"], "email": user["email"], "timezone": user["timezone"], "profile": profile}


@router.get("/me/export")
def export(user: User, db: Db):
    def rows(sql: str) -> list[dict]:
        return db.execute(sql, [user["id"]]).fetchall()

    return {
        "account": {k: user[k] for k in ("name", "email", "timezone", "created_at", "consented_at")},
        "profile": rows("select * from profiles where user_id = %s"),
        "plans": rows(
            """select p.created_at, p.made_by, p.active, d.weekday, d.kind, e.name, x.sets, x.min_reps, x.max_reps
               from plans p join plan_days d on d.plan_id = p.id join plan_exercises x on x.plan_day_id = d.id
               join exercises e on e.id = x.exercise_id
               where p.user_id = %s order by p.id, d.weekday, x.position"""
        ),
        "workouts": rows("select local_date, finished_at from workouts where user_id = %s order by local_date"),
        "sets": rows(
            """select w.local_date, e.name, s.set_number, s.weight_kg, s.reps, s.reps_left
               from workouts w join workout_sets s on s.workout_id = w.id join exercises e on e.id = s.exercise_id
               where w.user_id = %s order by w.local_date, e.name, s.set_number"""
        ),
        "days": rows("select local_date, protein_g, water_ml, slept_enough from daily_logs where user_id = %s order by 1"),
        "exported_on": date.today(),
    }


# POST and not DELETE: the password goes in the body, and some proxies drop the body of a DELETE.
@router.post("/me/delete", status_code=204)
def delete_account(confirm: Confirm, user: User, db: Db, response: Response):
    _check_login(user["email"], confirm.password, user["password_hash"])
    db.execute("delete from users where id = %s", [user["id"]])
    response.delete_cookie("session", httponly=True, secure=True, samesite="lax")
