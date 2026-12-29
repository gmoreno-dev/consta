"""Takes an exercise out of the plan and puts another in its place. No database: it also serves who has no account yet."""

from collections.abc import Callable
from copy import deepcopy

from app.engine.plan import allowed, rank_swaps, same_gear


def _has(day: dict, exercise_id: int) -> bool:
    return any(e["exercise_id"] == exercise_id for e in day["exercises"])


def options(old: dict, draft: dict, exercises: list[dict], avoid_gear: bool = False) -> list[dict]:
    """The others for the same muscle that this person can do, best first. The refused ones come last."""
    answers = draft["answers"]
    same_day = {e["exercise_id"] for day in draft["days"] if _has(day, old["id"]) for e in day["exercises"]}
    others = [
        e
        | {
            "refused": e["id"] in draft["refused"] or e["equipment"] in answers["missing_equipment"],
            "same_day": e["id"] in same_day,
        }
        for e in allowed(exercises, answers["place"], answers["pain_areas"])
        if e["muscle"] == old["muscle"] and e["id"] != old["id"]
    ]
    return rank_swaps(old, others, avoid_gear)


def _best(old: dict, found: list[dict], missing: bool, choose: Callable) -> dict | None:
    found = [e for e in found if not e["refused"]]
    found = [e for e in found if not e["same_day"]] or found
    if missing:
        found = [e for e in found if not same_gear(old, e)] or found
    return choose(old, found) if len(found) > 1 else next(iter(found), None)


def _replace(day: dict, old: dict, new: dict) -> None:
    row = next(e for e in day["exercises"] if e["exercise_id"] == old["id"])
    if _has(day, new["id"]):  # it gets the sets of the old one, so the week keeps its total
        day["exercises"].remove(row)
        kept = next(e for e in day["exercises"] if e["exercise_id"] == new["id"])
        kept["sets"] = min(kept["sets"] + row["sets"], 10)
    else:
        row["exercise_id"] = new["id"]


def swap(draft: dict, change: dict, exercises: list[dict], choose: Callable) -> tuple[dict, list[dict]]:
    """The new draft and what changed. Raises LookupError when no exercise is left for that muscle."""
    draft = deepcopy(draft)
    answers, refused = draft["answers"], draft["refused"]
    by_id = {e["id"]: e for e in exercises}
    tapped = by_id[change["exercise_id"]]
    if change["all_equipment"]:  # the gym has nothing of this kind: no cables, no barbells
        answers["missing_equipment"] = sorted({*answers["missing_equipment"], tapped["equipment"]})
        in_plan = dict.fromkeys(e["exercise_id"] for day in draft["days"] for e in day["exercises"])
        leaving = [by_id[n] for n in in_plan if by_id[n]["equipment"] == tapped["equipment"]]
        choose = lambda _, found: found[0]
    else:
        refused[tapped["id"]] = change["reason"]
        leaving = [tapped]

    changes = []
    missing = change["reason"] == "missing"
    for old in leaving:
        found = options(old, draft, exercises, avoid_gear=missing)
        if change["new_exercise_id"] is None:
            new = _best(old, found, missing, choose)
        else:
            new = next((e for e in found if e["id"] == change["new_exercise_id"]), None)
        if not new:
            raise LookupError(old["name"])
        if new["refused"]:  # the person changed their mind about it
            refused.pop(new["id"], None)
            answers["missing_equipment"] = [k for k in answers["missing_equipment"] if k != new["equipment"]]
        for day in draft["days"]:
            if _has(day, old["id"]):
                _replace(day, old, new)
        changes.append({"old": old["id"], "new": new["id"]})
    return draft, changes
