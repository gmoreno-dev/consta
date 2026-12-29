"""Asks Groq to choose from a closed list. Any problem gives None, and the caller goes on with the rules."""

import json
import os
from threading import BoundedSemaphore

import httpx2

MODEL = "openai/gpt-oss-120b"
RULES = """Você escolhe o substituto de um exercício que a pessoa não vai fazer.
Escolha um id da lista "opcoes". Siga esta ordem:
1. Se alguma opção tem "mesmo_movimento" verdadeiro, escolha entre elas. Entre elas, prefira a mesma posição do corpo.
2. Depois disso, escolha a melhor nota, nesta ordem: venceu, empatou, cresceu, sem estudo. Se o objetivo for força, prefira o que \
aceita mais carga."""
# Only the id: when it also wrote the reason, it said wrong things that sounded right.
SCHEMA = {"type": "object", "properties": {"id": {"type": "integer"}}, "required": ["id"], "additionalProperties": False}

# shortcut: each question holds a database connection while it waits, so only 2 at a time.
# The others get the rules' answer. Ask outside the transaction if the paid plan ever makes this common.
_turn = BoundedSemaphore(2)


MEAL_RULES = """Você escolhe outra refeição no lugar de uma que a pessoa não quer.
Escolha um id da lista "opcoes". Prefira a que muda o alimento principal, mas é comum no Brasil, fácil de achar e combina com a \
hora do dia. Entre as parecidas, prefira a mais barata."""


def question(old: dict, options: list[dict], goal: str) -> str:
    """Everything that leaves the app. Nothing here says who the person is."""
    gear = {"barbell": "barra", "dumbbell": "halter", "cable": "polia", "machine": "máquina"}
    grades = {"won": "venceu", "tied": "empatou", "grew": "cresceu", "none": "sem estudo"}
    goals = {"muscle": "massa", "strength": "força", "health": "saúde"}

    def show(e: dict) -> dict:
        return {"nome": e["name"], "aparelho": gear[e["equipment"]]}

    return json.dumps(
        {
            "sai": show(old),
            "objetivo": goals[goal],
            "opcoes": [
                {
                    "id": e["id"],
                    **show(e),
                    "mesmo_movimento": e["movement"] == old["movement"],
                    "nota": grades[e["grade"]],
                    "sobre": e["why"],
                }
                for e in options
            ],
        },
        ensure_ascii=False,
    )


def meal_question(old: dict, options: list[dict], slot: str) -> str:
    """Only the names of the meals. What the person avoids already left the list."""
    when = {"breakfast": "café da manhã", "lunch": "almoço", "snack": "lanche", "dinner": "jantar"}
    choices = [{"id": m["id"], "nome": m["name"]} for m in options]
    return json.dumps({"sai": old["name"], "hora": when[slot], "opcoes": choices}, ensure_ascii=False)


def ask(text: str, allowed_ids: list[int], rules: str = RULES) -> int | None:
    key = os.getenv("GROQ_API_KEY")
    if not key or not _turn.acquire(blocking=False):
        return None
    try:
        answer = httpx2.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={"Authorization": f"Bearer {key}"},
            json={
                "model": MODEL,
                "messages": [{"role": "system", "content": rules}, {"role": "user", "content": text}],
                "response_format": {
                    "type": "json_schema",
                    "json_schema": {"name": "troca", "strict": True, "schema": SCHEMA},
                },
                "reasoning_effort": "low",
                "temperature": 0,
                "max_completion_tokens": 1024,
            },
            timeout=8,
        )
        answer.raise_for_status()
        chosen = json.loads(answer.json()["choices"][0]["message"]["content"])["id"]
    except (httpx2.HTTPError, ValueError, KeyError, IndexError, TypeError) as error:
        print("Groq falhou:", type(error).__name__, getattr(getattr(error, "response", None), "status_code", ""))
        return None
    finally:
        _turn.release()
    return next((n for n in allowed_ids if n == chosen), None)
