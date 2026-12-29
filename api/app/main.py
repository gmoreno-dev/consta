from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app import account, plans, swaps, workouts
from app.engine.sources import SOURCES

load_dotenv()
app = FastAPI(title="Consta", max_body_size=64 * 1024)  # nothing sent here is bigger, and a huge body fills the memory
app.include_router(account.router)
app.include_router(plans.router)
app.include_router(swaps.router)
app.include_router(workouts.router)


@app.middleware("http")
async def headers(request: Request, call_next):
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
    # Never touch the database here: UptimeRobot calls this all day and would burn Neon's free hours.
    return {"ok": True}


@app.get("/sources")
def sources():
    return SOURCES
