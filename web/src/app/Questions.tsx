import { useState } from 'react'
import { api, type ApiError } from '../api'
import { MUSCLES, PAINS, join, proteinTarget, toggle, toNumber, type Answers, type Equipment, type Muscle, type Pain, type PlanDay } from './data'
import { Choice } from './parts'
import { savePlan, update, useStore } from './store'

export type Question = 'goal' | 'focus' | 'level' | 'days' | 'place' | 'body' | 'pain' | 'health'
const TEXT: Record<Question, [title: string, help: string]> = {
  goal: ['O que você quer do treino?', 'Um toque e já passa pra próxima.'],
  focus: ['Quer caprichar em alguma parte?', 'Até três. Elas ganham mais séries.'],
  level: ['Já treinou com peso?', 'Pra começar no ritmo certo.'],
  days: ['Quantas vezes por semana?', 'Faltou um dia? O treino espera você.'],
  place: ['Onde você vai treinar?', 'A ficha só usa o que tem lá.'],
  body: ['Falta pouco', 'Pra calcular suas metas de proteína e água.'],
  pain: ['Alguma parte dói?', 'O que pega aí sai da ficha.'],
  health: ['Algum desses é o seu caso?', 'São perguntas de segurança, como as que toda academia faz.'],
}
// Changing these makes another plan. The weight and the age only change the targets.
const CHANGES_PLAN: Question[] = ['goal', 'focus', 'level', 'days', 'place', 'pain']

type Option<T> = [value: T, title: string, text: string]
const GOALS: Option<Answers['goal']>[] = [
  ['muscle', 'Ganhar músculo', 'Ficar maior e mais definido'],
  ['strength', 'Ficar mais forte', 'Levantar mais peso'],
  ['health', 'Cuidar da saúde', 'Ter energia e disposição'],
]
const LEVELS: Option<Answers['level']>[] = [
  ['new', 'Nunca treinei', 'Ou foi pouquinho'],
  ['returning', 'Já treinei e tô voltando', 'Parei por um tempo'],
  ['trained', 'Treino direto', 'Já é rotina'],
]
const DAYS: Option<number>[] = [
  [2, 'vezes', 'Corpo todo nas duas'],
  [3, 'vezes', 'Corpo todo nas três'],
  [4, 'vezes', 'Parte de cima e pernas, duas de cada'],
  [5, 'vezes', 'Um pouco de cada por dia'],
  [6, 'vezes', 'Só um dia de folga'],
]
const HEALTH = [
  'Tenho problema no coração',
  'Sinto dor no peito quando me esforço',
  'Tive dor no peito no último mês',
  'Já desmaiei ou caí por tontura',
  'Tenho problema em osso ou articulação que o exercício pode piorar',
  'Tomo remédio pra pressão ou coração',
  'Sei de outro motivo pra não treinar',
]

export const questionsFor = (answers: Partial<Answers>) =>
  (Object.keys(TEXT) as Question[]).filter((q) => q !== 'focus' || answers.goal !== 'health')

type Props = {
  question: Question
  /** Only this answer is changing: the plan already exists. */
  editing: boolean
  go: (to: string) => void
  back: () => void
  onDone: (text: string) => void
}

export function Questions({ question, editing, go, back, onDone }: Props) {
  const store = useStore()
  const answers: Partial<Answers> = editing ? store.draft!.answers : store.partial
  const [draft, setDraft] = useState(answers)
  const [age, setAge] = useState(String(answers.age ?? ''))
  const [weight, setWeight] = useState(String(answers.weight_kg ?? '').replace('.', ','))
  const [small, setSmall] = useState(false) // the second half of the question about the place
  const [health, setHealth] = useState<string[]>([])
  const [warning, setWarning] = useState('')
  const [busy, setBusy] = useState(false)
  const questions = questionsFor(answers)
  const step = questions.indexOf(question)
  const [title, help] = small ? ['O que tem lá?', 'Toca no que você viu na academia.'] : TEXT[question]
  const focus = draft.focus ?? []
  const pains = draft.pain_areas ?? []
  const missing = draft.missing_equipment ?? []

  async function answer(change: Partial<Answers>) {
    if (busy) return
    const now = { ...answers, ...change }
    if (!editing) update({ partial: now })
    const next = questions[step + 1]
    if (!editing && next) return go(`pergunta-${step + 2}`)

    const defaults = { focus: [], missing_equipment: [], pain_areas: [], sex: null }
    const full = { ...defaults, ...now, ...(now.goal === 'health' && { focus: [] }) } as Answers
    const old = store.draft
    // What the gym did not have says nothing about home, and the other way around.
    const refused = Object.fromEntries(
      Object.entries(old?.refused ?? {}).filter(([, why]) => why === 'unwanted' || full.place === old!.answers.place),
    )
    const cleared = full.health_alert && !!old?.cleared
    if (editing && !CHANGES_PLAN.includes(question)) {
      savePlan({ ...old!, answers: full, cleared })
      return onDone('Pronto, mudei. Sua ficha continua a mesma.')
    }
    setBusy(true)
    setWarning('')
    try {
      const fresh = await api<{ days: PlanDay[]; rules: number }>('POST', '/plans/preview', { answers: full, refused })
      savePlan({ answers: full, refused, cleared, ...fresh }, { partial: full }) // to go back and change something
      onDone(editing ? 'Ficha refeita. Suas cargas continuam.' : '')
    } catch (error) {
      setWarning((error as ApiError).message)
      setBusy(false)
    }
  }

  function answerBody() {
    const years = toNumber(age)
    const kilos = toNumber(weight)
    if (!years) return setWarning('Falta a idade.')
    if (years < 18) return setWarning('Por enquanto a Consta é só pra maiores de 18.')
    if (years > 120) return setWarning('Confere a idade.')
    if (kilos < 30 || kilos > 300) return setWarning('Confere o peso, em quilos.')
    void answer({ sex: draft.sex ?? null, age: Math.floor(years), weight_kg: Math.round(kilos * 10) / 10 })
  }

  const list = <K extends keyof Answers>(key: K, options: Option<Answers[K]>[]) => (
    <div className="stack">
      {options.map(([value, name, text]) => (
        <Choice key={name + text} on={answers[key] === value} onClick={() => void answer({ [key]: value })} className="wide">
          {typeof value === 'number' && <span className="big">{value}</span>}
          <span>
            <b>{name}</b>
            <small>{text}</small>
          </span>
        </Choice>
      ))}
    </div>
  )

  const button: Partial<Record<Question, [label: string, run: () => void]>> = {
    focus: [
      focus.length ? `Focar em ${join(focus.map((m) => MUSCLES[m].toLowerCase()))}` : 'Tudo por igual',
      () => void answer({ focus }),
    ],
    body: ['Continuar', answerBody],
    pain: [pains.length ? 'Continuar' : 'Nada dói', () => void answer({ pain_areas: pains })],
    health: [health.length ? 'Continuar' : 'Nenhum desses', () => void answer({ health_alert: health.length > 0 })],
    ...(small && { place: ['Pronto', () => void answer({ place: 'gym', missing_equipment: missing })] }),
  }
  const [label, run] = button[question] ?? []

  return (
    <div className="questions-page">
      <header>
        {(step > 0 || small || editing) && (
          <button type="button" className="quiet" onClick={() => (small ? setSmall(false) : back())}>
            Voltar
          </button>
        )}
        <Progress step={editing ? questions.length : step} total={questions.length} />
        <span className="count">{editing ? '' : `${step + 1} de ${questions.length}`}</span>
      </header>
      <main key={question + small} className="enter">
        <h1 tabIndex={-1}>{title}</h1>
        <p className="lead">{help}</p>
        {question === 'goal' && list('goal', GOALS)}
        {question === 'level' && list('level', LEVELS)}
        {question === 'days' && list('days', DAYS)}
        {question === 'place' && !small && (
          <div className="stack">
            {(
              [
                ['gym', 'Academia completa', 'Tem de tudo'],
                ['small', 'Academia pequena', 'A do prédio, por exemplo'],
                ['home_dumbbells', 'Em casa, com halteres', 'E um banco ou algo parecido'],
              ] as const
            ).map(([value, name, text]) => {
              const now = answers.place === 'gym' && answers.missing_equipment?.length ? 'small' : answers.place
              return (
                <Choice
                  key={value}
                  className="wide"
                  on={now === value}
                  onClick={() => {
                    if (value !== 'small') return void answer({ place: value, missing_equipment: [] })
                    if (now !== 'small') setDraft({ ...draft, missing_equipment: ['barbell', 'cable', 'machine'] })
                    setSmall(true)
                  }}
                >
                  <span>
                    <b>{name}</b>
                    <small>{text}</small>
                  </span>
                </Choice>
              )
            })}
          </div>
        )}
        {small && (
          <div className="pairs">
            <Choice on onClick={() => setWarning('Sem halter não dá pra montar uma ficha boa.')}>
              Halteres
            </Choice>
            {(
              [
                ['barbell', 'Barra e anilhas'],
                ['cable', 'Polia'],
                ['machine', 'Máquinas'],
              ] as [Equipment, string][]
            ).map(([value, name]) => (
              <Choice
                key={value}
                on={!missing.includes(value)}
                onClick={() => setDraft({ ...draft, missing_equipment: toggle(missing, value) })}
              >
                {name}
              </Choice>
            ))}
          </div>
        )}
        {question === 'focus' && (
          <div className="pairs">
            {(Object.entries(MUSCLES) as [Muscle, string][]).map(([value, name]) => (
              <Choice
                key={value}
                on={focus.includes(value)}
                onClick={() => {
                  const full = focus.length === 3 && !focus.includes(value)
                  setWarning(full ? 'São no máximo três. Tira um pra trocar.' : '')
                  if (!full) setDraft({ ...draft, focus: toggle(focus, value) })
                }}
              >
                {name}
              </Choice>
            ))}
          </div>
        )}
        {question === 'pain' && (
          <div className="pairs">
            {(Object.entries(PAINS) as [Pain, string][]).map(([value, name]) => (
              <Choice key={value} on={pains.includes(value)} onClick={() => setDraft({ ...draft, pain_areas: toggle(pains, value) })}>
                {name}
              </Choice>
            ))}
          </div>
        )}
        {question === 'body' && (
          <form
            id="body"
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              answerBody()
            }}
          >
            <div className="row" role="group" aria-label="Sexo">
              {(
                [
                  ['male', 'Homem'],
                  ['female', 'Mulher'],
                  [null, 'Prefiro não dizer'],
                ] as const
              ).map(([value, name]) => (
                <Choice key={name} on={draft.sex === value} onClick={() => setDraft({ ...draft, sex: value })}>
                  {name}
                </Choice>
              ))}
            </div>
            <div className="numbers">
              <label>
                Idade
                <input name="age" inputMode="numeric" autoComplete="off" maxLength={3} placeholder="25" value={age} onChange={(e) => (setAge(e.target.value), setWarning(''))} />
              </label>
              <label>
                Peso, em kg
                <input name="weight" inputMode="decimal" autoComplete="off" maxLength={5} placeholder="70" value={weight} onChange={(e) => (setWeight(e.target.value), setWarning(''))} />
              </label>
            </div>
            {!warning && toNumber(weight) >= 30 && toNumber(weight) <= 300 && (
              <p className="tip">Sua proteína: {proteinTarget(toNumber(weight))} g por dia.</p>
            )}
          </form>
        )}
        {question === 'health' && (
          <div className="checks">
            {[...HEALTH, ...(answers.sex === 'male' ? [] : ['Estou grávida'])].map((name) => (
              <label key={name}>
                <input type="checkbox" checked={health.includes(name)} onChange={() => setHealth(toggle(health, name))} />
                {name}
              </label>
            ))}
          </div>
        )}
        <p className="warning" role="alert">
          {warning}
        </p>
        {busy && !label && <p role="status">Montando sua ficha...</p>}
      </main>
      {label && (
        <footer>
          {question === 'pain' && (
            <p>Dor e saúde são dados sensíveis. Ao continuar, você autoriza a Consta a usar o que marcar só pra montar sua ficha.</p>
          )}
          <button type={question === 'body' ? 'submit' : 'button'} form={question === 'body' ? 'body' : undefined} className="button" aria-disabled={busy} onClick={question === 'body' ? undefined : run}>
            {busy ? 'Montando sua ficha...' : label}
          </button>
        </footer>
      )}
    </div>
  )
}

/** A bar that gets a plate for each answer. */
function Progress({ step, total }: { step: number; total: number }) {
  return (
    <div className="loading-bar" role="img" aria-label={`Pergunta ${Math.min(step + 1, total)} de ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={i < step ? 'on' : undefined} />
      ))}
    </div>
  )
}
