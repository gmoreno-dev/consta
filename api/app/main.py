from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app import account, food, google, mail, me, plans, public, push, workouts

load_dotenv()


@asynccontextmanager
async def lifespan(_: FastAPI):
    push.start()
    yield


# Nothing sent here is bigger than 64 KB, and a huge body fills the memory.
app = FastAPI(title="Consta", max_body_size=64 * 1024, lifespan=lifespan)
for part in (account, food, google, me, plans, push, workouts):
    app.include_router(part.router)


@app.middleware("http")
async def door(request: Request, call_next):
    # The health check comes from Render and UptimeRobot, not from the site.
    if request.url.path == "/health":
        response = await call_next(request)
    elif not public.from_site(request):
        response = JSONResponse({"detail": "Entra pelo site da Consta."}, 403)
    elif not public.within(request, "anything", 300, 60):
        response = JSONResponse({"detail": "Muitos pedidos seguidos daí. Espera um minuto."}, 429)
    else:
        response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"  # personal data must not stay in a shared computer's cache
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@app.exception_handler(RequestValidationError)
async def invalid(_: Request, error: RequestValidationError):
    # The default answer repeats what was typed, password included.
    return JSONResponse({"detail": [{"loc": e["loc"], "msg": e["msg"]} for e in error.errors()]}, 422)


@app.get("/health")
def health():
    """It is up, and which of the optional parts are on."""
    # Never touch the database here: UptimeRobot calls this all day and would burn Neon's free hours.
    return {"ok": True, "google": google.ready(), "mail": mail.ready()}

