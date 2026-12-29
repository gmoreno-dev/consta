from dotenv import load_dotenv
from fastapi import FastAPI

from app import account, plans, workouts
from app.engine.sources import SOURCES

load_dotenv()
app = FastAPI(title="Consta")
app.include_router(account.router)
app.include_router(plans.router)
app.include_router(workouts.router)


@app.get("/health")
def health():
    # Never touch the database here: UptimeRobot calls this all day and would burn Neon's free hours.
    return {"ok": True}


@app.get("/sources")
def sources():
    return SOURCES
