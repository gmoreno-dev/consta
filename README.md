# Consta

Treino com fonte. Monta a ficha de academia em 11 toques, sem conta, monta a semana de comida com o que a pessoa come, avisa a hora e mostra de que estudo saiu cada número. Funciona no celular e no computador, e anota até sem internet.

![A página inicial: uma barra em 3D com um número em cada anilha](docs/inicio.webp)

![O app no celular: o dia, um exercício com desenho e fonte, a comida e o progresso](docs/telas.webp)

Feita com React, TypeScript, three.js, FastAPI e Postgres, sem nenhum serviço pago. Pra pôr no ar, siga [docs/subir.md](docs/subir.md).

As regras e as fontes estão em [docs/regras-e-fontes.md](docs/regras-e-fontes.md). Os estudos sobre cada exercício, em [docs/exercicios-e-fontes.md](docs/exercicios-e-fontes.md). Os de comida, em [docs/comida-e-fontes.md](docs/comida-e-fontes.md).

## Rodar no Windows

Precisa do Python 3.13 e do Node 22 ou mais novo. Copie `api/.env.example` para `api/.env` e preencha a `DATABASE_URL`. Esse arquivo guarda os segredos e nunca vai pro GitHub. O resto é opcional, e sem cada parte só ela fica desligada:

| Variável | Liga | Onde pegar |
|---|---|---|
| `GROQ_API_KEY` | A IA nas trocas e em ler o que a pessoa escreve que come. Sem ela, as regras escolhem e a pessoa marca na lista | console.groq.com |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Entrar com o Google | console.cloud.google.com, em Clientes, tipo Aplicativo da Web, com o redirecionamento `SITE_URL/api/google/callback` |
| `RESEND_API_KEY`, `MAIL_FROM` | "Esqueci a senha" por e-mail | resend.com, com um domínio confirmado |
| `VAPID_PRIVATE_KEY` | Lembretes no celular | O Render cria sozinho. No PC fica vazia: dois servidores no mesmo banco disputariam os avisos |
| `SITE_URL` | O endereço do site nos links. No PC não precisa | O endereço da Vercel |
| `FOOD_FOR` | Quem usa a parte de comida: e-mails, ou `todos`. Vazia, no PC é todo mundo e na internet é ninguém | [docs/subir.md](docs/subir.md) explica por quê |
| `ORIGIN_SECRET` | O servidor só responde ao site e limita cada visitante. No PC fica vazia | O Render cria sozinho |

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
| `api/app/engine` | As regras do treino e da comida, em Python puro: sem banco, sem internet e sem IA |
| `api/app/ai.py` | A pergunta pra IA (gpt-oss-120b, na Groq) e a conferência da resposta |
| `api/db` | O banco, em SQL. Cada arquivo roda uma vez, em ordem de nome |
| `api/tests` | Os testes |
| `api/app/public.py` | O que muda quando o servidor está na internet: só atende o site, limita cada visitante e fecha a comida |
| `api/app/push.py` | Os lembretes: de hora em hora, vê quem tem algo pra lembrar e avisa o celular |
| `web` | O site em React. Cada página é um HTML próprio, montado no build, e abre antes do JavaScript |
| `web/src/app` | O app: perguntas, ficha, trocas, treino, dia, refeições, progresso e ajustes |
| `web/src/app/moves.ts` | O desenho de cada exercício: a posição do corpo no começo e no fim. O caminho entre elas é calculado |
| `web/src/app/store.ts` | O que fica guardado no celular e a caixa de saída, que manda tudo quando a internet volta |
| `web/vercel.ts` | Os endereços, os cabeçalhos de segurança e o caminho até a API |
| `web/public/sw.js` | Abre o app sem internet e mostra os lembretes |
| `web/src/scene` | A barra em 3D da página inicial, do cadastro e do app, desenhada em código com three.js. Carrega depois do texto, baixa a qualidade sozinha em aparelho fraco e vira um desenho onde não tem 3D |

## Como funciona por dentro

- **Ficha antes da conta.** Montar e trocar são contas puras: a API recebe as respostas e a ficha, devolve a ficha nova e não guarda nada. Por isso o mesmo código serve pra quem tem conta e pra quem não tem.
- **O celular é o dono.** O app abre com o que está guardado nele e manda as mudanças depois. Cada envio leva o estado inteiro daquele treino ou daquele dia, então repetir não duplica nem soma errado.
- **Treinos em fila.** O próximo é o que vem depois do último feito, em qualquer dia da semana.
- **A ficha sabe com que regras foi feita.** Quando o motor melhora, sobe o número `RULES` em `api/app/engine/plan.py`. Quem tem uma ficha antiga vê o que mudaria e decide. Nada muda sozinho.

## Rotas

Com a API no ar, a lista completa e testável fica em `/docs`.

| Rota | O que faz |
|---|---|
| `GET /health` | Diz que está no ar e o que está ligado, sem tocar no banco |
| `GET /catalog` | O que é igual pra todo mundo: exercícios com estudo e passo a passo, fontes das regras, comidas e a versão das regras |
| `POST /plans/preview` | A ficha pra essas respostas, sem guardar nada, e a versão das regras que fez ela |
| `POST /plans/swap` | Um toque: tira o exercício e a IA põe outro no lugar. Serve pra um só ou pra tudo que usa polia, barra, halter ou máquina |
| `POST /food/menu` | Uma semana de comida pra essas respostas, sem guardar nada. Pede conta |
| `POST /food/taste` | O que a pessoa escreveu que come, marcado na lista pela IA |
| `POST /users`, `POST /sessions`, `DELETE /sessions` | Cria a conta, entra e sai |
| `GET /google`, `GET /google/callback` | Entra com o Google |
| `POST /password-resets`, `PUT /password-resets` | Manda o link por e-mail e troca a senha |
| `GET /me` | Tudo que o app precisa, numa viagem só |
| `PUT /me/plan`, `PUT /me/food`, `PUT /me/settings` | Guarda as respostas com a ficha, as de comida com a semana, e os ajustes |
| `PUT /workouts/{dia}`, `PUT /days/{dia}` | O treino e os hábitos de um dia, inteiros. Serve pra dias que já passaram |
| `GET /progress` | As cargas e os pesos do último ano, e os dias e treinos das últimas 4 semanas |
| `PUT /me/password` | Troca a senha e tira os outros aparelhos |
| `GET /push-key`, `PUT /me/push`, `GET /me/reminder` | Liga os lembretes e diz o que mostrar |
| `GET /me/export`, `POST /me/delete` | Baixa e apaga tudo |

## Segurança

- **Senha:** Argon2id na configuração mínima da OWASP. As mais comuns são recusadas.
- **Só pelo site:** a Vercel põe um segredo em cada pedido, e o servidor recusa o que vem sem ele.
- **Limite por visitante:** contado pelo endereço de IP, só na memória. Vale pro cadastro, pro login, pro e-mail de senha, pra IA e pro total de pedidos. Quem passa do limite da IA recebe a escolha das regras, sem erro.
- **Login:** 10 tentativas por e-mail a cada 15 minutos, mesmo que cheguem todas juntas. E-mail que não existe responde igual e no mesmo tempo.
- **Sessão:** cookie que o JavaScript não lê e que só anda em HTTPS. O banco guarda só o hash dele, e sair apaga.
- **Google:** tudo acontece no servidor, com state e PKCE, e nenhum script deles roda no site. Se já existe uma conta com senha no mesmo e-mail, a senha antiga e as sessões abertas caem, porque só agora alguém provou ser o dono.
- **Link de trocar a senha:** funciona uma vez, vale uma hora, e o banco só tem o hash. A resposta é a mesma pra e-mail que existe e que não existe.
- **Lembretes:** o aviso sai vazio, e o app busca o texto. O Google e a Apple não leem nada. O servidor só chama os endereços das empresas de navegador.
- **Site:** nada vem de fora, nem fonte, e a política de segurança bloqueia qualquer script que não seja nosso.
- **Aparelho dividido:** sair apaga tudo do navegador, e o que uma pessoa deixou nunca entra na conta de outra.
- **IA:** só recebe nomes de exercícios com o objetivo, ou o que a pessoa escreveu que come, nunca quem ela é. Ela escolhe itens de uma lista fechada, e a resposta é conferida antes de aparecer. O texto não fica guardado. Cada troca é perguntada uma vez e guardada, porque o plano grátis da Groq permite 100 por dia pro app inteiro.
- **Servidor:** pedidos de até 64 KB, no máximo 10 conexões com o banco e memória estável com 150 pessoas entrando ao mesmo tempo.

O que ainda falta, de propósito:

- **O cadastro avisa quando o e-mail já tem conta.** Esconder isso exige confirmar cada e-mail antes de entrar, um passo a mais pra todo mundo. O limite por visitante impede testar uma lista.
- **Os limites somem quando o servidor reinicia.** Eles moram na memória de um processo só. Com dois servidores, vão pro banco.

## Subir

O passo a passo, do banco ao domínio, está em [docs/subir.md](docs/subir.md). Nenhum arquivo precisa ser editado: tudo entra por variável.
