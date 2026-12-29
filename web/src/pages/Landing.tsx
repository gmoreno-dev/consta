import { useState } from 'react'
import { BarEnd } from '../parts/BarEnd'
import { Day } from '../parts/Day'
import { Loader } from '../parts/Loader'
import { Logo } from '../parts/Logo'
import { Plate } from '../parts/Plate'
import { Story } from '../parts/Story'

const ACSM = 'https://doi.org/10.1249/mss.0000000000003897'

// Workout A of a 5 day plan for muscle. A test compares it with what the API answers.
const SAMPLE = [
  {
    name: 'Supino reto',
    detail: '4 séries de 8 a 12',
    value: '60 kg',
    question: 'Por que 4 séries?',
    answer: 'Com o treino D, seu peito fecha 10 séries na semana, o mínimo indicado pra ganhar músculo.',
    source: 'ACSM, 2026',
    url: ACSM,
  },
  {
    name: 'Crucifixo com halteres',
    detail: '4 séries de 12 a 15',
    value: '14 kg',
    question: 'Por que peito de novo no treino D?',
    answer: 'A recomendação é treinar cada músculo grande pelo menos duas vezes por semana.',
    source: 'ACSM, 2026',
    url: ACSM,
  },
  {
    name: 'Tríceps na polia acima da cabeça',
    detail: '4 séries de 12 a 15',
    value: '20 kg',
    question: 'Por que acima da cabeça?',
    answer: 'Num estudo com 21 pessoas, o tríceps cresceu mais assim do que com o braço ao lado do corpo.',
    source: 'Maeo e colegas, 2023',
    url: 'https://doi.org/10.1080/17461391.2022.2100279',
  },
  {
    name: 'Tríceps na polia',
    detail: '3 séries de 12 a 15',
    value: '25 kg',
    question: 'Por que só 3 séries?',
    answer: 'O supino também trabalha o tríceps. Na conta da semana, cada série dele vale meia.',
    source: 'Pelland e colegas, 2026',
    url: 'https://doi.org/10.1007/s40279-025-02344-w',
  },
  {
    name: 'Proteína',
    detail: 'meta do dia',
    value: '112 g',
    question: 'Por que 112 g?',
    answer: 'São 1,6 g por quilo pra quem pesa 70 kg. É uma boa meta. Ficar um pouco abaixo ou acima quase não muda o resultado.',
    source: 'Morton e colegas, 2018',
    url: 'https://doi.org/10.1136/bjsports-2017-097608',
  },
  {
    name: 'Água',
    detail: 'meta do dia',
    value: '2,5 L',
    question: 'Por que 2,5 litros?',
    answer: 'É a quantidade adequada pra um homem adulto, contando a água que vem na comida.',
    source: 'EFSA, 2010',
    url: 'https://doi.org/10.2903/j.efsa.2010.1459',
  },
]

const STEPS = [
  {
    title: 'Você responde oito perguntas',
    text: 'Quase todas com um toque. A ficha aparece antes de criar conta.',
  },
  {
    title: 'As regras fazem a conta',
    text: 'Séries, proteína e água saem de estudos, e a comida da semana sai só do que você marcou que come. Exercício que pega na sua dor já sai da lista.',
  },
  {
    title: 'Não tem, ou não quer? Troca',
    text: 'Você avisa com um toque e a IA escolhe outro, só dentro do que as regras liberaram.',
  },
  { title: 'A ficha aprende com você', text: 'Cada série anotada diz a carga da próxima vez. Faltou um dia? O treino espera.' },
]

const SOURCES = [
  { text: 'Umas 10 séries por músculo na semana pra ganhar massa.', source: 'Diretriz do ACSM, 2026', url: ACSM },
  {
    text: '1,6 g de proteína por quilo por dia, com folga pra cima e pra baixo.',
    source: 'Morton e colegas, 2018',
    url: 'https://doi.org/10.1136/bjsports-2017-097608',
  },
  {
    text: '2 litros de água por dia pra mulheres e 2,5 pra homens, contando a da comida.',
    source: 'EFSA, 2010',
    url: 'https://doi.org/10.2903/j.efsa.2010.1459',
  },
  {
    text: '7 horas de sono ou mais, dos 18 aos 60 anos.',
    source: 'AASM e SRS, 2015',
    url: 'https://doi.org/10.5665/sleep.4716',
  },
  { text: 'Cada músculo grande treinado pelo menos duas vezes na semana.', source: 'Diretriz do ACSM, 2026', url: ACSM },
  {
    text: 'De 8 a 12 repetições: a faixa mais prática pra massa, não a única que funciona.',
    source: 'Schoenfeld e colegas, 2021',
    url: 'https://doi.org/10.3390/sports9020032',
  },
  {
    text: 'A carga sobe quando você fecha o topo da faixa em todas as séries.',
    source: 'Kassiano e colegas, 2026',
    url: 'https://doi.org/10.1249/mss.0000000000003968',
  },
  {
    text: 'Cada aumento de carga fica em até 10%.',
    source: 'Diretriz do ACSM, 2009',
    url: 'https://doi.org/10.1249/mss.0b013e3181915670',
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
    answer: 'Funciona, é um site, e o treino anota até sem internet. No iPhone, adiciona à Tela de Início pra receber os lembretes.',
  },
]

export default function Landing() {
  const [open, setOpen] = useState(0)

  return (
    <>
      <a className="skip" href="#topo">
        Pular pro conteúdo
      </a>
      <header className="top">
        <div>
          <a href="/" aria-label="Consta, início">
            <Logo height={30} />
          </a>
          <nav aria-label="Seções">
            <a href="#como">Como funciona</a>
            <a href="#barra">Monte a barra</a>
            <a href="#fontes">Fontes</a>
            <a href="#duvidas">Dúvidas</a>
          </nav>
          <div className="top-actions">
            <a href="/entrar">Entrar</a>
            <a href="/app" className="small button">
              Montar ficha
            </a>
          </div>
        </div>
      </header>

      <main>
        <Story />

        <div className="ribbon" aria-hidden="true">
          <div>
            {[...SOURCES, ...SOURCES].map((item, i) => (
              <span key={i}>
                {item.source} <Plate />
              </span>
            ))}
          </div>
        </div>

        <section id="como" className="panel paper">
          <h2>Quem decide é a regra. A IA só ajuda a trocar.</h2>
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
        </section>

        <section className="wrap sample">
          <div className="sample-text">
            <h2>Toque num número. Ele se explica.</h2>
            <p>Esse é o treino A de uma ficha de cinco dias, com as metas do dia. Nada aparece só porque sim: cada linha abre o motivo dela.</p>
          </div>
          <div className="card">
            <p className="card-day">Treino A</p>
            <h3>Peito e tríceps</h3>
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
                  <h4>{item.question}</h4>
                  <p>{item.answer}</p>
                  <cite>
                    <a href={item.url}>{item.source}</a>
                  </cite>
                </div>
              ))}
            </div>
          </div>
        </section>

        <Loader />
        <Day />

        <div className="panel white">
          <section id="fontes">
            <h2>Tá na ficha? Consta aqui.</h2>
            <ol className="sources">
              {SOURCES.map((item, i) => (
                <li key={item.text}>
                  <a href={item.url}>
                    <span className="mark" aria-hidden="true">
                      {i + 1}
                    </span>
                    <b>{item.text}</b>
                    <span>{item.source}</span>
                  </a>
                </li>
              ))}
            </ol>
          </section>
          <section id="duvidas" className="questions">
            <h2>Dúvidas</h2>
            <div>
              {QUESTIONS.map((item, i) => (
                <details key={item.question} name="duvidas" open={i === 0}>
                  <summary>
                    {item.question} <Plate />
                  </summary>
                  <p>{item.answer}</p>
                </details>
              ))}
            </div>
          </section>
        </div>

        <section className="wrap closing">
          <h2>Todo mundo começa com a barra vazia.</h2>
          <div className="closing-bar" aria-hidden="true">
            <BarEnd plates={4} className="on-dark" />
            <BarEnd plates={4} className="on-dark mirrored" />
          </div>
          <a href="/app" className="button">
            Montar minha ficha <Plate />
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
