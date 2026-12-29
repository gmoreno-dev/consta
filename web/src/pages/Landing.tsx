import { useState } from 'react'
import { BarEnd } from '../parts/BarEnd'
import { Loader } from '../parts/Loader'
import { Logo } from '../parts/Logo'

const SAMPLE = [
  {
    name: 'Supino reto',
    detail: '3 séries de 8 a 12',
    value: '60 kg',
    question: 'Por que 3 séries?',
    answer: 'Com o treino de quinta, seu peito fecha umas 10 séries na semana, a faixa indicada pra ganhar músculo.',
    source: 'ACSM, 2026',
  },
  {
    name: 'Crucifixo na polia',
    detail: '2 séries de 12 a 15',
    value: '15 kg',
    question: 'Por que peito de novo na quinta?',
    answer: 'A recomendação é treinar cada músculo grande pelo menos duas vezes por semana.',
    source: 'ACSM, 2026',
  },
  {
    name: 'Proteína',
    detail: 'meta do dia',
    value: '112 g',
    question: 'Por que 112 g?',
    answer: 'São 1,6 g por quilo pra quem pesa 70 kg. É uma boa meta. Ficar um pouco abaixo ou acima quase não muda o resultado.',
    source: 'Morton e colegas, 2018',
  },
  {
    name: 'Água',
    detail: 'meta do dia',
    value: '2,5 L',
    question: 'Por que 2,5 litros?',
    answer: 'É a quantidade adequada pra um homem adulto, contando a água que vem na comida.',
    source: 'EFSA, 2010',
  },
]

const STEPS = [
  {
    title: 'Você responde sete perguntas',
    text: 'Objetivo, experiência, dias livres, equipamento, idade e peso, onde dói e como anda a saúde.',
  },
  {
    title: 'As regras fazem a conta',
    text: 'Séries, proteína e água saem de estudos. Exercício que pega na sua dor já sai da lista.',
  },
  {
    title: 'A IA escolhe os exercícios',
    text: 'Só dentro do que as regras liberaram. Ela não inventa exercício nem mexe na conta.',
  },
  { title: 'Tudo é conferido', text: 'Se algo passar do limite, a ficha é refeita antes de chegar em você.' },
]

const REMINDERS = [
  { time: '7h', title: 'Água', text: 'Primeiro copo do dia, antes do café.' },
  { time: '12h30', title: 'Almoço', text: 'Faltam 80 g de proteína até a noite.' },
  { time: '18h', title: 'Treino', text: 'Peito e tríceps. Ainda não consta nada hoje.' },
  { time: '23h', title: 'Sono', text: 'Hora de dormir. Amanhã tem costas.' },
]

const SOURCES = [
  {
    text: 'Umas 10 séries por músculo na semana pra ganhar massa.',
    source: 'Diretriz de treino de força do ACSM, 2026',
    url: 'https://doi.org/10.1249/mss.0000000000003897',
  },
  {
    text: 'Cada músculo grande treinado pelo menos duas vezes na semana.',
    source: 'Diretriz de treino de força do ACSM, 2026',
    url: 'https://doi.org/10.1249/mss.0000000000003897',
  },
  {
    text: '1,6 g de proteína por quilo por dia. É uma boa meta. Ficar um pouco abaixo ou acima quase não muda o resultado.',
    source: 'Morton e colegas, British Journal of Sports Medicine, 2018',
    url: 'https://doi.org/10.1136/bjsports-2017-097608',
  },
  {
    text: 'Água: 2 litros por dia pra mulheres e 2,5 pra homens, contando a que vem na comida.',
    source: 'Autoridade Europeia para a Segurança dos Alimentos, 2010',
    url: 'https://doi.org/10.2903/j.efsa.2010.1459',
  },
]

const QUESTIONS = [
  {
    question: 'Substitui personal, nutricionista ou médico?',
    answer:
      'Não. A Consta é uma ferramenta educativa: ela organiza seu treino e mostra de onde veio cada número. Pra tratar lesão, doença ou montar dieta, procura um profissional.',
  },
  {
    question: 'E se eu tiver dor ou lesão?',
    answer:
      'Você marca onde dói e os exercícios que pegam ali saem da ficha. É um cuidado nosso, não um tratamento. Dor que não passa é assunto pra médico ou fisioterapeuta.',
  },
  {
    question: 'A IA pode inventar alguma coisa?',
    answer: 'Ela só escolhe dentro de uma lista já liberada e não escreve as fontes. Cada fonte é escrita à mão, com link pro estudo.',
  },
  {
    question: 'Funciona no celular?',
    answer: 'Funciona, é um site. No iPhone, adiciona à Tela de Início pra receber os lembretes.',
  },
]

export default function Landing() {
  const [open, setOpen] = useState(0)

  return (
    <>
      <a className="skip" href="#topo">
        Pular pro conteúdo
      </a>
      <header className="wrap top">
        <a href="/" aria-label="Consta, início">
          <Logo height={34} />
        </a>
        <nav aria-label="Seções">
          <a href="#como">Como funciona</a>
          <a href="#barra">Monte a barra</a>
          <a href="#fontes">Fontes</a>
          <a href="#duvidas">Dúvidas</a>
        </nav>
        <div className="top-actions">
          <a href="/entrar">Entrar</a>
          <a href="/cadastro" className="outlined">
            Criar conta
          </a>
        </div>
      </header>

      <main>
        <section id="topo" className="wrap hero">
          <div className="hero-text">
            <h1>
              Cada série da sua ficha tem um estudo por trás.
              <a href="#fontes" aria-label="1, ver as fontes" className="mark">
                1
              </a>
            </h1>
            <p>
              A Consta monta seu treino, calcula sua meta de proteína e te lembra de beber água, comer e treinar. E mostra de
              onde tirou cada número.
            </p>
            <div className="hero-action">
              <a href="/cadastro" className="button">
                Montar minha ficha
              </a>
              <span>Sete perguntas e ela sai.</span>
            </div>
          </div>

          <div className="card">
            <p className="card-day">Segunda</p>
            <h2>Peito e tríceps</h2>
            {SAMPLE.map((item, i) => (
              <button key={item.name} type="button" className="card-row" aria-pressed={i === open} onClick={() => setOpen(i)}>
                <span className="card-number">{i + 1}</span>
                <span className="card-name">
                  <b>{item.name}</b>
                  <small>{item.detail}</small>
                </span>
                <span className="card-value">{item.value}</span>
              </button>
            ))}
            <div className="note" aria-live="polite">
              {SAMPLE.map((item, i) => (
                <div key={item.name} className={i === open ? undefined : 'away'}>
                  <h3>{item.question}</h3>
                  <p>{item.answer}</p>
                  <cite>{item.source}</cite>
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="wrap footnote">
          <BarEnd plates={4} className="on-dark" />
          <div className="footnote-bar">
            <p>
              <b>1</b> Toque nos números amarelos da ficha pra ver a fonte de cada um.
            </p>
          </div>
          <BarEnd plates={4} className="on-dark mirrored" />
        </div>

        <section id="como" className="paper">
          <div className="wrap section">
            <h2>Quem decide é a regra. A IA só ajuda a escolher.</h2>
            <ol className="steps">
              {STEPS.map((step, i) => (
                <li key={step.title}>
                  <BarEnd plates={i + 1} className="on-paper" />
                  <div>
                    <h3>{step.title}</h3>
                    <p>{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <Loader />

        <section id="lembretes" className="wrap section split reminders">
          <div>
            <h2>Você treina. Ela lembra do resto.</h2>
            <p>Os avisos chegam no celular, nos horários que você escolher.</p>
          </div>
          <ul>
            {REMINDERS.map((item) => (
              <li key={item.time}>
                <span className="time">{item.time}</span>
                <div>
                  <b>{item.title}</b>
                  <p>{item.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <div className="white">
          <div className="wrap section">
            <section id="fontes">
              <h2>Tá na ficha? Consta aqui.</h2>
              <ol className="sources">
                {SOURCES.map((item, i) => (
                  <li key={item.text}>
                    <span className="mark" aria-hidden="true">
                      {i + 1}
                    </span>
                    <div>
                      <p>{item.text}</p>
                      <a href={item.url}>{item.source}</a>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
            <section id="duvidas" className="questions">
              <h2>Dúvidas</h2>
              <div>
                {QUESTIONS.map((item, i) => (
                  <details key={item.question} open={i === 0}>
                    <summary>{item.question}</summary>
                    <p>{item.answer}</p>
                  </details>
                ))}
              </div>
            </section>
          </div>
        </div>

        <section className="wrap closing">
          <h2>Todo mundo começa com a barra vazia.</h2>
          <a href="/cadastro" className="button">
            Montar minha ficha
          </a>
        </section>
      </main>

      <footer className="wrap bottom">
        <div>
          <Logo height={30} />
          <p>Ferramenta educativa. Não substitui profissional de educação física, nutricionista ou médico.</p>
          <a href="/termos">Termos e privacidade</a>
        </div>
      </footer>
    </>
  )
}
