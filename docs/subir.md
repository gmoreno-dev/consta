# Como pôr a Consta no ar

Tudo no plano grátis. O código já está pronto: daqui pra frente é criar conta, copiar e colar. Faça na ordem, porque um passo usa o endereço do outro.

Senhas e chaves só entram nos painéis de cada serviço e no `api/.env` do seu PC. Nunca no GitHub.

## 1. O endereço

Escolha antes de começar, porque três passos pedem ele. As duas opções são grátis:

- **Um subdomínio seu**, como `consta.gabrielmoreno.dev`.
- **O que a Vercel dá**, como `consta-treino.vercel.app`.

Daqui pra baixo, onde estiver `ENDERECO`, é ele.

## 2. Banco, no Neon

O banco que você usa no PC vai virar o de verdade. Pra não mexer nele sem querer:

1. No Neon, em **Branches**, crie uma chamada `pc`.
2. Copie a connection string dela e troque a `DATABASE_URL` do `api/.env` do seu PC.
3. Guarde a da branch principal pro passo 3.

## 3. Servidor, no Render

1. Entre em render.com com o GitHub.
2. **New**, **Blueprint**, escolha este repositório. Ele lê o `render.yaml` e pergunta quatro coisas:

| Variável | O que pôr |
|---|---|
| `DATABASE_URL` | A connection string da branch principal do Neon |
| `SITE_URL` | `https://ENDERECO` |
| `GROQ_API_KEY` | A mesma do seu `.env` |
| `FOOD_FOR` | Quem pode usar a parte de comida: seu e-mail, ou vários separados por vírgula. Veja "Antes de abrir pra todo mundo" |

3. **Apply**. Ele instala, atualiza o banco e liga. Leva uns minutos.
4. Abra o endereço que ele deu com `/health` no fim. Tem que aparecer `{"ok":true,...}`.
5. Em **Environment**, copie o valor da `ORIGIN_SECRET`, que o Render inventou sozinho.

Daqui pra frente, cada envio pro GitHub sobe sozinho, mas só depois que os testes passam.

## 4. Site, na Vercel

1. Entre em vercel.com com o GitHub. **Add New**, **Project**, escolha este repositório.
2. Em **Root Directory**, ponha `web`.
3. Em **Environment Variables**:

| Variável | O que pôr |
|---|---|
| `API_URL` | O endereço do Render, sem nada depois do `.com` |
| `ORIGIN_SECRET` | O que você copiou do Render |

4. **Deploy**. Se faltar uma variável, ele para e diz qual.
5. Em **Settings**, **Domains**, ponha o `ENDERECO`. Se for um subdomínio seu, a Vercel mostra o registro CNAME pra criar onde você cuida do domínio.

Se o endereço final ficou diferente do que você pôs na `SITE_URL`, acerte no Render.

## 5. Não deixar o servidor dormir, no UptimeRobot

O Render grátis dorme depois de 15 minutos sem visita e leva até um minuto pra acordar. Os lembretes dormem junto.

Crie um monitor do tipo HTTP em `https://ENDERECO-DO-RENDER/health`, a cada 5 minutos. As 750 horas grátis do mês dão pra um serviço ligado o tempo todo.

## 6. Entrar com o Google (opcional)

Sem isso, o botão nem aparece.

1. Em console.cloud.google.com, crie um projeto e preencha a tela de consentimento: nome Consta, tipo externo, e `https://ENDERECO/termos` nos termos.
2. Em **Clientes**, crie um do tipo **Aplicativo da Web**, com o redirecionamento `https://ENDERECO/api/google/callback`.
3. No Render, em **Environment**, adicione `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`.
4. Publique o app na tela de consentimento. Enquanto ele está em teste, só entra quem você puser na lista.

## 7. "Esqueci a senha" (opcional, precisa de um domínio seu)

Sem isso, o link nem aparece, e quem esquecer a senha não tem como voltar.

1. Em resend.com, adicione o domínio e crie os registros que ele mostrar.
2. Crie uma chave de API só de envio.
3. No Render, adicione `RESEND_API_KEY` e `MAIL_FROM`, no formato `Consta <consta@seudominio.dev>`.

## 8. Conferir

- [ ] `https://ENDERECO` abre, com cadeado
- [ ] Monta uma ficha sem conta, no celular
- [ ] Salva a ficha, sai e entra de novo
- [ ] Troca um exercício
- [ ] Instala pela tela de Ajustes e abre pelo ícone
- [ ] Liga um lembrete pra próxima hora, e ele chega
- [ ] No modo avião, abre e anota uma série. Desliga o modo avião, e ela aparece no PC
- [ ] `https://ENDERECO/qualquer-coisa` mostra a página 404
- [ ] `https://ENDERECO-DO-RENDER/catalog` responde "Entra pelo site da Consta."
- [ ] Apaga a conta de teste em Ajustes

## Antes de abrir pra todo mundo

A Consta mostra um estudo em cada número, mas quem montou as regras não tem registro profissional. No Brasil isso pesa:

- **Comida.** O guia de fiscalização do CFN, de novembro de 2026, trata como irregular a dieta feita só por um formulário, sem nutricionista. Por isso essa parte nasce fechada na internet: só os e-mails da `FOOD_FOR` veem. Quando um nutricionista revisar e assinar, ponha `todos`.
- **Treino.** Prescrever exercício é atividade de profissional de educação física (Lei 9.696/1998). Um app educativo é um caso menos claro. Vale a revisão de um, inclusive dos desenhos, e a opinião de um advogado.
- **Dados de saúde.** A LGPD pede um canal de contato. Hoje os termos apontam pras issues do GitHub, que são públicas. Um e-mail é melhor.

Pra mostrar como portfólio, dá pra subir e passar o endereço pra quem você quiser.

## Se der errado

| O que aparece | O que é |
|---|---|
| "Entra pelo site da Consta." em tudo | A `ORIGIN_SECRET` da Vercel e a do Render estão diferentes. Depois de mudar na Vercel, faça um novo deploy |
| "Não deu pra falar com a Consta" | A `API_URL` está errada, ou o Render caiu. Veja os logs dele |
| O primeiro acesso demora um minuto | O servidor estava dormindo. Passo 5 |
| O Google volta pro login com um aviso | O redirecionamento não está igual ao passo 6, ou a `SITE_URL` está errada |
| O lembrete não chega | No iPhone só chega com a Consta na Tela de Início. Nos logs do Render, procure "push" |
| A Vercel para com "Faltam API_URL e ORIGIN_SECRET" | Falta uma das duas em Environment Variables |
