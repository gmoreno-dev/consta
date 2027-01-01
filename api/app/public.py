"""What changes when this server is public: it only answers to our site, each visitor has a limit, and the food waits for a nutritionist."""

import os
import re
import time
from ipaddress import ip_address, ip_network
from secrets import compare_digest
from threading import Lock

from fastapi import Depends, HTTPException, Request

AI_A_DAY = 20  # for each visitor, out of the 100 the free plan gives to everyone. A draft
_counts: dict[tuple[str, str, int], int] = {}  # shortcut: lives in one process, move to the database with two servers
_counting = Lock()


def live() -> bool:
    """Vercel adds this secret to everything that comes from the site. On a PC there is no secret, and no limit either."""
    return bool(os.getenv("ORIGIN_SECRET"))


def from_site(request: Request) -> bool:
    return not live() or compare_digest(request.headers.get("x-origin-secret", "").encode(), os.environ["ORIGIN_SECRET"].encode())


def _visitor(request: Request) -> str:
    # Vercel writes this header from scratch, so nobody lies in the first address. The ones after it are of the road here.
    first = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    try:
        # One home has a whole block of the new, long addresses.
        return first if ip_address(first).version == 4 else str(ip_network(f"{first}/64", strict=False))
    except ValueError:
        return ""


def within(request: Request, what: str, times: int, seconds: int) -> bool:
    """One more from this visitor. False: too many. A phone company puts many people behind one address, so be generous."""
    if not live():
        return True
    key = (what, _visitor(request), int(time.time() // seconds))
    with _counting:
        if len(_counts) > 50_000:
            _counts.clear()
        _counts[key] = _counts.get(key, 0) + 1
        return _counts[key] <= times


def limit(what: str, times: int, seconds: int):
    def check(request: Request):
        if not within(request, what, times, seconds):
            raise HTTPException(429, "Muitos pedidos seguidos daí. Espera um pouco e tenta de novo.")

    return Depends(check)


def food_open(email: str) -> bool:
    """In Brazil a diet needs a nutritionist behind it. FOOD_FOR has the e-mails that may use this part, or "todos" for everyone."""
    allowed = os.getenv("FOOD_FOR") or ("" if live() else "todos")
    return allowed.strip().lower() == "todos" or email in re.split(r"[\s,;]+", allowed.lower())
