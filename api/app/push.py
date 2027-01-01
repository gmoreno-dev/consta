"""Reminders on the phone. The push itself goes empty: when it arrives, the app asks here what to say."""

import json
import os
import time
from base64 import urlsafe_b64decode, urlsafe_b64encode
from datetime import datetime
from threading import Thread
from typing import Annotated
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

import httpx2
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from fastapi import APIRouter, HTTPException
from pydantic import AfterValidator, BaseModel, Field

from app.account import User
from app.db import Db, transaction
from app.me import is_due, next_in_line, plan_days
from app.public import food_open

router = APIRouter()
WATER_HOUR = 10
_MEALS = {
    "breakfast": "Café da manhã", "morning": "Lanche da manhã", "lunch": "Almoço", "snack": "Lanche da tarde", "dinner": "Jantar",
    "supper": "Ceia",
}  # fmt: skip
_KINDS = {
    "full": "corpo todo", "upper": "parte de cima", "lower": "pernas", "legs": "pernas", "legs_shoulders": "pernas e ombros",
    "chest_triceps": "peito e tríceps", "back_biceps": "costas e bíceps", "push": "peito, ombros e tríceps", "pull": "costas e bíceps",
}  # fmt: skip
# The companies that deliver to Chrome, Firefox, Safari and Edge. Anything else could aim this server at someone.
_SERVICES = ("fcm.googleapis.com", ".push.services.mozilla.com", ".push.apple.com", ".notify.windows.com")


def _b64(data: bytes) -> str:
    return urlsafe_b64encode(data).decode().rstrip("=")


def _key() -> ec.EllipticCurvePrivateKey | None:
    text = os.getenv("VAPID_PRIVATE_KEY", "").replace("+", "-").replace("/", "_")  # Render makes it in plain base64
    if not text:
        return None
    return ec.derive_private_key(int.from_bytes(urlsafe_b64decode(text + "=" * (-len(text) % 4))), ec.SECP256R1())


def _public(key: ec.EllipticCurvePrivateKey) -> str:
    return _b64(key.public_key().public_bytes(Encoding.X962, PublicFormat.UncompressedPoint))


def _authorization(key: ec.EllipticCurvePrivateKey, endpoint: str) -> str:
    """Who is sending, signed (RFC 8292)."""
    where = urlsplit(endpoint)
    claims = {
        "aud": f"{where.scheme}://{where.netloc}",
        "exp": int(time.time()) + 3600,
        "sub": "https://github.com/gmoreno-dev/consta",
    }
    head = _b64(json.dumps({"typ": "JWT", "alg": "ES256"}).encode()) + "." + _b64(json.dumps(claims).encode())
    r, s = decode_dss_signature(key.sign(head.encode(), ec.ECDSA(hashes.SHA256())))
    return f"vapid t={head}.{_b64(r.to_bytes(32) + s.to_bytes(32))}, k={_public(key)}"


def _known_service(endpoint: str) -> str:
    where = urlsplit(endpoint)
    if where.scheme != "https" or where.port or where.username or not (where.hostname or "").endswith(_SERVICES):
        raise ValueError("serviço de notificação desconhecido")
    return endpoint


class Subscription(BaseModel):
    endpoint: Annotated[str, Field(max_length=1000), AfterValidator(_known_service)]


@router.get("/push-key")
def push_key():
    if not (key := _key()):
        raise HTTPException(503, "Os lembretes ainda não tão ligados.")
    return {"key": _public(key)}


@router.put("/me/push", status_code=204)
def subscribe(new: Subscription, user: User, db: Db):
    # The same phone can change accounts: the reminders follow whoever is logged in.
    db.execute(
        """insert into push_subscriptions (endpoint, user_id) values (%s, %s)
           on conflict (endpoint) do update set user_id = excluded.user_id""",
        [new.endpoint, user["id"]],
    )


def _message(db: Db, person: dict, hours: tuple[int, ...]) -> dict | None:
    """What to say at one of these hours. None when there is nothing to remind."""
    if person["remind_hour"] in hours and is_due(db, person["id"], person["today"], person["days"]):
        days = plan_days(db, person["id"])
        if days:
            n = next_in_line(db, person["id"], person["today"], days)
            return {"title": "Hora do treino", "body": f"Hoje é o treino {'ABCDEF'[n]}: {_KINDS[days[n]['kind']]}."}
    wants = set(person["remind"]) - set(person["hidden"])
    today = person["menu"] and food_open(person["email"]) and person["menu"]["days"][person["today"].weekday()]
    for slot, title in _MEALS.items():
        # Who did not make a menu gets the four usual ones.
        if "protein" in wants and person["hours"][slot] in hours and slot in (today or ("breakfast", "lunch", "snack", "dinner")):
            name = person["menu"]["options"][slot][today[slot]]["name"] if today else "Hora de comer"
            return {"title": title, "body": f"{name}. Comeu? Marca com um toque."}
    if "water" in wants and WATER_HOUR in hours:
        return {"title": "Água", "body": "Já tomou a primeira garrafa? Marca lá."}
    if "sleep" in wants and person["hours"]["sleep"] in hours:
        return {"title": "Sono", "body": "Hora de ir desligando. 7 horas ou mais já conta."}
    return None


@router.get("/me/reminder")
def reminder(user: User, db: Db):
    profile = db.execute("select days, remind_hour, remind, hidden, hours, menu from profiles where user_id = %s", [user["id"]]).fetchone()
    hour = datetime.now(ZoneInfo(user["timezone"])).hour
    # The hour before too: a push can take a while to arrive.
    return (profile and _message(db, user | profile, (hour, (hour - 1) % 24))) or {"title": "Consta", "body": "Bora fechar a barra de hoje?"}


def send_due(key: ec.EllipticCurvePrivateKey) -> None:
    with transaction() as db:
        people = db.execute(
            """select u.id, u.email, u.timezone, (now() at time zone u.timezone)::date as today, p.days, p.remind_hour, p.remind,
                      p.hidden, p.hours, p.menu, s.endpoint, extract(hour from now() at time zone u.timezone)::int as hour
               from push_subscriptions s join users u on u.id = s.user_id join profiles p on p.user_id = u.id
               where (s.last_sent is null or s.last_sent < date_trunc('hour', now()))
                 and (p.remind_hour = extract(hour from now() at time zone u.timezone) or p.remind <> '{}')"""
        ).fetchall()
        endpoints = [p["endpoint"] for p in people if _message(db, p, (p["hour"],))]
        # Marked before sending: after a crash, one reminder less is better than the same one twice.
        db.execute("update push_subscriptions set last_sent = now() where endpoint = any(%s)", [endpoints])
    gone = []
    for endpoint in endpoints:  # shortcut: one at a time, use threads when it takes more than a few minutes
        try:
            answer = httpx2.post(endpoint, headers={"Authorization": _authorization(key, endpoint), "TTL": "3600"}, timeout=10)
            if answer.status_code in (404, 410):  # the person turned it off
                gone.append(endpoint)
            elif answer.is_error:
                print("push recusado:", answer.status_code, urlsplit(endpoint).hostname)
        except httpx2.HTTPError as error:
            print("push falhou:", type(error).__name__, urlsplit(endpoint).hostname)
    if gone:
        with transaction() as db:
            db.execute("delete from push_subscriptions where endpoint = any(%s)", [gone])


def start() -> None:
    """Once an hour, and not every minute: each visit wakes the free database up."""
    if not (key := _key()):
        return

    def run():
        while True:
            try:
                send_due(key)
            except Exception as error:  # the next hour must still come
                print("lembretes falharam:", type(error).__name__)
            time.sleep(3600 - time.time() % 3600 + 5)

    Thread(target=run, daemon=True).start()
