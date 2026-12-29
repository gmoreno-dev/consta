# Consta

Treino com fonte. Monta a ficha de academia, avisa a hora e mostra de que estudo saiu cada número.

As regras e as fontes estão em [docs/regras-e-fontes.md](docs/regras-e-fontes.md). Os estudos sobre cada exercício, em [docs/exercicios-e-fontes.md](docs/exercicios-e-fontes.md).

## Rodar no Windows

Precisa do Python 3.13 e do Node 22 ou mais novo. Copie `api/.env.example` para `api/.env` e preencha a `DATABASE_URL`. A `GROQ_API_KEY` é opcional: sem ela, as regras escolhem as trocas no lugar da IA. Esse arquivo guarda os segredos e nunca vai pro GitHub.

Dois cliques em `rodar.bat` preparam tudo, atualizam o banco, ligam a API e abrem o site em http://localhost:5173. A documentação da API fica em http://localhost:8000/docs.

Na mão, a API:

```powershell
cd api
py -3.13 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python migrate.py
uvicorn app.main:app --reload
```

E o site, em outra janela:

```powershell
cd web
npm install
npm run dev
```

## Testes

| Onde | Como | O que confere |
|---|---|---|
| `api` | `python -m pytest` | Regras, banco, rotas, ataques e falhas da IA, que é imitada: os testes nunca gastam a cota. Os do banco só rodam com `TEST_DATABASE_URL`, que aponta para uma branch separada no Neon |
| `web` | `npx playwright install chromium webkit` e `npm test` | O site pronto, num navegador, ligado na API de verdade. Cria contas de teste e apaga no fim |

O GitHub roda tudo a cada envio, com Chrome no PC, Chrome no celular e o motor do Safari.

## Onde cada coisa mora

| Pasta | O que tem |
|---|---|
| `api/app/engine` | As regras do treino, em Python puro: sem banco, sem internet e sem IA |
| `api/app/ai.py` | A pergunta pra IA (gpt-oss-120b, na Groq) e a conferência da resposta |
| `api/db` | O banco, em SQL. Cada arquivo roda uma vez, em ordem de nome |
| `api/tests` | Os testes |
| `web` | O site em React. Cada página é um HTML próprio, montado no build, e abre antes do JavaScript |
| `web/src/scene` | A barra em 3D, desenhada em código com three.js. Carrega depois do texto, baixa a qualidade sozinha em aparelho fraco e vira uma imagem onde não tem 3D |

## Etapas

- [x] 1. Base: projeto, tabelas e testes
- [x] 2. Motor de regras: semana, séries, escolha dos exercícios, dor, carga e metas
- [x] 3. Conta: cadastro, login, sair, baixar e apagar os dados
- [x] 4. Perguntas e ficha, só com regras
- [ ] 5. IA: já recomenda o substituto quando a academia não tem a máquina, com as regras de reserva. Falta escolher a ficha inteira
- [x] 6. Treino, dia e progresso
- [ ] 7. Site: página inicial, cadastro, entrada e conta prontos. Faltam as perguntas e o app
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
| `GET /exercises/{id}/swaps` | Outros exercícios do mesmo músculo, do melhor pro pior, com o estudo de cada um |
| `POST /plans/current/swaps` | Um toque: tira o exercício, a IA põe outro no lugar e a ficha lembra o motivo. Serve pra um só ou pra tudo que usa polia, barra, halter ou máquina |
| `POST /plans/current/undo` | Desfaz a última troca |
| `POST /workouts`, `GET /workouts` | Começa o próximo treino da fila e lista os feitos. Quem faltou encontra o mesmo treino esperando |
| `PUT /workouts/{id}/sets/{exercise_id}/{number}` | Anota uma série. Repetir o envio não duplica |
| `POST /workouts/{id}/finish` | Fecha o treino |
| `GET /exercises/{id}/progress` | Histórico de carga |
| `GET /today`, `PATCH /today` | Proteína, água e sono do dia |

## Segurança

- **Senha:** Argon2id na configuração mínima da OWASP. As mais comuns são recusadas.
- **Login:** 10 tentativas por e-mail a cada 15 minutos, mesmo que cheguem todas juntas. E-mail que não existe responde igual e no mesmo tempo.
- **Sessão:** cookie que o JavaScript não lê e que só anda em HTTPS. O banco guarda só o hash dele, e sair apaga.
- **Site:** nada vem de fora, nem fonte, e a política de segurança bloqueia qualquer script que não seja nosso.
- **IA:** só recebe nomes de exercícios e o objetivo, nunca quem é a pessoa. Ela escolhe um item de uma lista fechada, e a resposta é conferida antes de aparecer. Cada pergunta é feita uma vez e guardada, porque o plano grátis da Groq permite 100 por dia pro app inteiro.
- **Servidor:** pedidos de até 64 KB, no máximo 10 conexões com o banco e memória estável com 150 pessoas entrando ao mesmo tempo.

O que ainda falta, de propósito:

- **Limite por endereço de IP.** Só dá pra acertar com a Vercel e o Render ligados, senão bloqueia todo mundo junto.
- **O cadastro avisa quando o e-mail já tem conta.** Esconder isso exige mandar e-mail, que entra com o "esqueci a senha".

## Subir

**API, no Render:** root directory `api`, build `pip install -r requirements.txt && python migrate.py`, start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, com a variável `DATABASE_URL` do Neon. Crie os dois na mesma região (Virginia): o Render não tem São Paulo, e com o banco longe cada clique fica muitas vezes mais lento.

**Site, na Vercel:** root directory `web`. Antes, troque em `web/vercel.json` o endereço que termina em `.invalid` pelo do Render.
