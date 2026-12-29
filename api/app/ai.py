"""Asks Groq to choose from a closed list. Any problem gives None, and the caller goes on with the rules."""

import json
import os
import re
from threading import BoundedSemaphore

import httpx2

MODEL = "openai/gpt-oss-120b"
RULES = """Você escolhe o substituto de um exercício que a academia da pessoa não tem.
Escolha um id da lista "opcoes". Siga esta ordem:
1. Se alguma opção tem "mesmo_movimento" verdadeiro, escolha entre elas. Entre elas, prefira a mesma posição do corpo.
2. Depois disso, escolha a melhor nota, nesta ordem: venceu, empatou, cresceu, sem estudo. Se o objetivo for força, prefira o que \
aceita mais carga.
Em "motivo", escreva uma frase curta, simples e informal, em português do Brasil, dizendo o que ele tem de parecido com o \
exercício que falta. Comece com letra maiúscula e termine com ponto. Escreva halter, não haltere. Nenhuma palavra em inglês. \
Não fale de estudo, de número nem de saúde."""
SCHEMA = {
    "type": "object",
    "properties": {"id": {"type": "integer"}, "motivo": {"type": "string"}},
    "required": ["id", "motivo"],
    "additionalProperties": False,
}

# shortcut: each question holds a database connection while it waits, so only 2 at a time.
# The others get the rules' answer. Ask outside the transaction if the paid plan ever makes this common.
_turn = BoundedSemaphore(2)

# Sources and numbers come only from the database, and the AI gives no health advice.
_NOT_ITS_JOB = re.compile(r"\d|http|estud|pesquis|\bci[eê]n|comprov|\bdor(es)?\b|les[aãõ]|m[eé]dic", re.IGNORECASE)


def question(missing: dict, options: list[dict], goal: str) -> str:
    """Everything that leaves the app. Nothing here says who the person is."""
    gear = {"barbell": "barra", "dumbbell": "halter", "cable": "polia", "machine": "máquina"}
    grades = {"won": "venceu", "tied": "empatou", "grew": "cresceu", "none": "sem estudo"}
    goals = {"muscle": "massa", "strength": "força", "health": "saúde"}

    def show(e: dict) -> dict:
        return {"nome": e["name"], "aparelho": gear[e["equipment"]]}

    return json.dumps(
        {
            "falta": show(missing),
            "objetivo": goals[goal],
            "opcoes": [
                {
                    "id": e["id"],
                    **show(e),
                    "mesmo_movimento": e["movement"] == missing["movement"],
                    "nota": grades[e["grade"]],
                    "sobre": e["why"],
                }
                for e in options
            ],
        },
        ensure_ascii=False,
    )


def ask(text: str, allowed_ids: set[int]) -> tuple[int, str] | None:
    """The chosen id and the reason. The reason comes empty when it says something it should not."""
    key = os.getenv("GROQ_API_KEY")
    if not key or not _turn.acquire(blocking=False):
        return None
    try:
        answer = httpx2.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={"Authorization": f"Bearer {key}"},
            json={
                "model": MODEL,
                "messages": [{"role": "system", "content": RULES}, {"role": "user", "content": text}],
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
        choice = json.loads(answer.json()["choices"][0]["message"]["content"])
        chosen, reason = choice["id"], choice["motivo"].strip()
    except (httpx2.HTTPError, ValueError, KeyError, IndexError, TypeError, AttributeError) as error:
        print("Groq falhou:", type(error).__name__, getattr(getattr(error, "response", None), "status_code", ""))
        return None
    finally:
        _turn.release()
    if chosen not in allowed_ids:
        return None
    return chosen, "" if len(reason) > 200 or _NOT_ITS_JOB.search(reason) else reason
