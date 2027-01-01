"""Sign in with Google, all on the server: the site loads no script from anyone else."""

import json
import os
import secrets
from base64 import urlsafe_b64decode, urlsafe_b64encode
from hashlib import sha256
from typing import Annotated
from urllib.parse import urlencode

import httpx2
from fastapi import APIRouter, Cookie
from fastapi.responses import RedirectResponse

from app.account import start_session
from app.db import Db

router = APIRouter()
_COOKIE = {"httponly": True, "secure": True, "samesite": "lax"}


def _site() -> str:
    return os.getenv("SITE_URL", "http://localhost:5173")


def ready() -> bool:
    return bool(os.getenv("GOOGLE_CLIENT_ID") and os.getenv("GOOGLE_CLIENT_SECRET"))


def _public(secret: str) -> str:
    return urlsafe_b64encode(sha256(secret.encode()).digest()).decode().rstrip("=")


_NEW = ".new"  # at the end of the secret: this person came from the sign up


def _failed(secret: str) -> RedirectResponse:
    page = "cadastro" if secret.endswith(_NEW) else "entrar"
    answer = RedirectResponse(f"{_site()}/{page}#google", 303)
    answer.delete_cookie("google", **_COOKIE)
    return answer


@router.get("/google")
def go_to_google(newcomer: bool = False):
    secret = secrets.token_urlsafe(48) + _NEW * newcomer
    if not ready():
        return _failed(secret)
    # One secret, kept in this browser, proves two things: that it was the one that left (state) and that the
    # code Google gives back was meant for it (PKCE). Only its hash travels.
    query = {
        "client_id": os.environ["GOOGLE_CLIENT_ID"],
        "redirect_uri": f"{_site()}/api/google/callback",
        "response_type": "code",
        "scope": "openid email",
        "state": _public("state" + secret),
        "code_challenge": _public(secret),
        "code_challenge_method": "S256",
        "prompt": "select_account",
    }
    answer = RedirectResponse(f"https://accounts.google.com/o/oauth2/v2/auth?{urlencode(query)}", 303)
    answer.set_cookie("google", secret, max_age=600, **_COOKIE)
    return answer


@router.get("/google/callback")
def back_from_google(db: Db, state: str = "", code: str = "", google: Annotated[str, Cookie()] = ""):
    if not google or not code or not secrets.compare_digest(state.encode(), _public("state" + google).encode()):
        return _failed(google)
    person = _ask_google(code, google)
    if not person:
        return _failed(google)

    email = person["email"].lower()
    user = db.execute("select id from users where google_id = %s", [person["sub"]]).fetchone()
    if not user:
        # The same e-mail with a password: nobody ever proved to own it, and Google just did.
        # So the old password and whoever is logged in with it stop working.
        user = db.execute(
            """insert into users (email, google_id) values (%s, %s)
               on conflict (lower(email)) do update set google_id = excluded.google_id, password_hash = null
               returning id""",
            [email, person["sub"]],
        ).fetchone()
        db.execute("delete from sessions where user_id = %s", [user["id"]])
    answer = RedirectResponse(f"{_site()}/app#entrou", 303)
    answer.delete_cookie("google", **_COOKIE)
    start_session(db, answer, user["id"])
    return answer


def _ask_google(code: str, secret: str) -> dict | None:
    try:
        answer = httpx2.post(
            "https://oauth2.googleapis.com/token",
            data={
                "client_id": os.environ["GOOGLE_CLIENT_ID"],
                "client_secret": os.environ["GOOGLE_CLIENT_SECRET"],
                "redirect_uri": f"{_site()}/api/google/callback",
                "grant_type": "authorization_code",
                "code": code,
                "code_verifier": secret,
            },
            timeout=10,
        )
        answer.raise_for_status()
        # It comes straight from Google over HTTPS, so the signature proves nothing new (OpenID Connect, 3.1.3.7).
        middle = answer.json()["id_token"].split(".")[1]
        person = json.loads(urlsafe_b64decode(middle + "=" * (-len(middle) % 4)))
    except (httpx2.HTTPError, ValueError, KeyError, IndexError) as error:
        print("Google falhou:", type(error).__name__, getattr(getattr(error, "response", None), "status_code", ""))
        return None
    ours = person.get("aud") == os.environ["GOOGLE_CLIENT_ID"]
    return person if ours and person.get("email_verified") is True and person.get("sub") and person.get("email") else None
