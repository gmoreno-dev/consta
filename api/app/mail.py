"""Sends e-mail through Resend, free up to 100 a day."""

import os

import httpx2


def ready() -> bool:
    return bool(os.getenv("RESEND_API_KEY") and os.getenv("MAIL_FROM"))


def send_reset(email: str, token: str, minutes: int) -> None:
    # After the #, so the token stays out of every server's logs.
    link = f"{os.getenv('SITE_URL', 'http://localhost:5173')}/senha#{token}"
    text = (
        f"Alguém pediu pra trocar a senha da sua conta na Consta.\n\nPra escolher uma nova, abre este link:\n{link}\n\n"
        f"Ele vale por {minutes} minutos e só funciona uma vez. Se não foi você, é só ignorar: nada muda."
    )
    try:
        httpx2.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {os.environ['RESEND_API_KEY']}"},
            json={"from": os.environ["MAIL_FROM"], "to": email, "subject": "Sua senha da Consta", "text": text},
            timeout=15,
        ).raise_for_status()
    except httpx2.HTTPError as error:
        print("Resend falhou:", type(error).__name__, getattr(getattr(error, "response", None), "status_code", ""))
