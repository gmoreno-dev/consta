# Consta

Treino com fonte. Monta a ficha de academia, avisa a hora e mostra de que estudo saiu cada número.

As regras e as fontes estão em [docs/regras-e-fontes.md](docs/regras-e-fontes.md).

## Rodar no Windows

Dois cliques em `rodar.bat` preparam o Python e ligam a API. Na mão:

```powershell
cd api
py -3.13 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m pytest
uvicorn app.main:app --reload
```

A API abre em http://localhost:8000/docs.

O arquivo `api/.env` guarda os segredos e nunca vai pro GitHub (copie do `.env.example`). Com `DATABASE_URL` preenchida, `python migrate.py` cria as tabelas. Os testes do banco só rodam com `TEST_DATABASE_URL`, que aponta para uma branch separada no Neon.

## Onde cada coisa mora

| Pasta | O que tem |
|---|---|
| `api/app/engine` | As regras do treino, em Python puro: sem banco, sem internet e sem IA |
| `api/db` | O banco, em SQL. Cada arquivo roda uma vez, em ordem de nome |
| `api/tests` | Os testes |
| `web` | O site em React (entra na etapa 7) |

## Etapas

- [x] 1. Base: projeto, tabelas e testes
- [x] 2. Motor de regras: semana, séries, escolha dos exercícios, dor, carga e metas
- [x] 3. Conta: cadastro, login, sair, baixar e apagar os dados
- [x] 4. Perguntas e ficha, só com regras
- [ ] 5. IA escolhendo os exercícios, com o validador e a ficha de regras de reserva
- [x] 6. Treino, dia e progresso
- [ ] 7. Site
- [ ] 8. Lembretes e conta de demonstração

## Rotas

Com a API no ar, a lista completa e testável fica em `/docs`.

| Rota | O que faz |
|---|---|
| `GET /health` | Diz que está no ar, sem tocar no banco |
| `GET /sources` | As fontes de cada número |
| `POST /users` | Cria a conta e já entra |
| `POST /sessions`, `DELETE /sessions` | Entra e sai |
| `GET /me`, `GET /me/export`, `POST /me/delete` | Mostra, baixa e apaga os dados |
| `PUT /me/profile`, `POST /me/clearance` | Respostas das perguntas e liberação do médico |
| `POST /plans`, `GET /plans/current` | Monta e mostra a ficha |
| `GET /exercises/{id}/swaps` | Outros exercícios do mesmo músculo |
| `POST /workouts`, `GET /workouts` | Começa o treino do dia e lista os treinos feitos |
| `PUT /workouts/{id}/sets/{exercise_id}/{number}` | Anota uma série. Repetir o envio não duplica |
| `POST /workouts/{id}/finish` | Fecha o treino |
| `GET /exercises/{id}/progress` | Histórico de carga |
| `GET /today`, `PATCH /today` | Proteína, água e sono do dia |

## Subir no Render

Root directory `api`, build `pip install -r requirements.txt && python migrate.py`, start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, com a variável `DATABASE_URL` do Neon. Crie os dois na mesma região (Virginia): o Render não tem São Paulo, e com o banco longe cada clique passa de 30 ms para quase 1 segundo.
