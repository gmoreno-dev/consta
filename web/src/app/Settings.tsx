import { useRef, useState, type FormEvent } from 'react'
import { api, type ApiError } from '../api'
import { Field } from '../parts/fields'
import { FOODS, GEAR, HABITS, MUSCLES, PAINS, br, join, sentence, type Equipment, type Exercise, type Habit, type PlanDay } from './data'
import { AvoidSheet } from './Meals'
import { Sheet, type Notice } from './parts'
import { questionsFor, type Question } from './Questions'
import { ReminderSheet, saveSettings, turnOff } from './Reminders'
import { clear, forget, savePlan, useStore } from './store'
import { RestPicker } from './Train'

type Props = { byId: Map<number, Exercise>; go: (to: string) => void; say: (notice?: Notice) => void }

export function Settings({ byId, go, say }: Props) {
  const { draft, settings, account } = useStore()
  const [open, setOpen] = useState<'reminders' | 'rest' | 'avoid'>()
  const close = () => setOpen(undefined)
  const { answers, refused, cleared } = draft!

  const text: Record<Question, [name: string, value: string]> = {
    goal: ['Objetivo', { muscle: 'Ganhar músculo', strength: 'Ficar mais forte', health: 'Cuidar da saúde' }[answers.goal]],
    focus: ['Foco', answers.focus.length ? join(answers.focus.map((m) => MUSCLES[m])) : 'Tudo por igual'],
    level: ['Experiência', { new: 'Nunca treinei', returning: 'Tô voltando', trained: 'Treino direto' }[answers.level]],
    days: ['Vezes por semana', String(answers.days)],
    place: [
      'Onde treina',
      answers.place === 'home_dumbbells'
        ? 'Em casa, com halteres'
        : answers.missing_equipment.length
          ? `Academia sem ${answers.missing_equipment.map((k) => GEAR[k].name).join(' nem ')}`
          : 'Academia completa',
    ],
    body: ['Idade e peso', `${answers.age} anos, ${br(answers.weight_kg)} kg`],
    pain: ['O que dói', answers.pain_areas.length ? join(answers.pain_areas.map((p) => PAINS[p])) : 'Nada'],
    health: ['Saúde', answers.health_alert ? (cleared ? 'Liberado por um médico' : 'Falta a liberação do médico') : 'Nenhum alerta'],
  }

  async function bringBack(change: { missing_equipment?: Equipment[]; refused?: typeof refused }) {
    const now = { ...answers, missing_equipment: change.missing_equipment ?? answers.missing_equipment }
    const left = change.refused ?? refused
    try {
      const fresh = await api<{ days: PlanDay[]; rules: number }>('POST', '/plans/preview', { answers: now, refused: left })
      savePlan({ answers: now, refused: left, cleared, ...fresh })
      say({ text: 'Voltou. A ficha se refez.', undo: () => savePlan(draft!) })
    } catch (error) {
      say({ text: (error as ApiError).message })
    }
  }

  const gone = [
    ...answers.missing_equipment.map((kind) => ({
      name: `Tudo de ${GEAR[kind].name}`,
      back: () => bringBack({ missing_equipment: answers.missing_equipment.filter((k) => k !== kind) }),
    })),
    ...Object.keys(refused).map((id) => ({
      name: byId.get(Number(id))?.name ?? '',
      back: () => bringBack({ refused: Object.fromEntries(Object.entries(refused).filter(([key]) => key !== id)) }),
    })),
  ]
  const called = [
    settings.remind_hour !== null && `treino às ${settings.remind_hour}h`,
    ...settings.remind.filter((h) => !settings.hidden.includes(h)).map((h) => (h === 'protein' ? 'refeições' : HABITS[h].toLowerCase())),
  ].filter((x) => x !== false)

  return (
    <main className="settings enter">
      <h1 tabIndex={-1}>Ajustes</h1>
      <p className="lead">Muda uma coisa e a ficha se refaz sozinha. Suas cargas continuam.</p>
      <ul className="lines">
        {questionsFor(answers).map((question) => (
          <Line key={question} name={text[question][0]} value={text[question][1]} onClick={() => go(`mudar-${question}`)} />
        ))}
      </ul>
      <section className="day-settings">
        <h2>Seu dia</h2>
        <ul className="lines">
          <Line name="Lembretes e horas" value={called.length ? sentence(join(called)) : 'Desligados'} onClick={() => setOpen('reminders')} />
          <Line name="Descanso entre as séries" value={`${br(settings.rest_seconds / 60)} min, ${settings.sound ? 'com' : 'sem'} som`} onClick={() => setOpen('rest')} />
          {!settings.hidden.includes('protein') && (
            <Line name="O que você não come" value={settings.avoid.length ? join(settings.avoid.map((food) => FOODS[food])) : 'Como de tudo'} onClick={() => setOpen('avoid')} />
          )}
        </ul>
      </section>

      {gone.length > 0 && (
        <section>
          <h2>O que você tirou</h2>
          <p>Toca pra trazer de volta.</p>
          <div className="chips">
            {gone.map(({ name, back }) => (
              <button key={name} type="button" className="chip" onClick={() => void back()}>
                {name}
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2>O que aparece no dia</h2>
        {(Object.entries(HABITS) as [Habit, string][]).map(([habit, name]) => (
          <label key={habit} className="switch">
            <span>{name}</span>
            <input
              type="checkbox"
              role="switch"
              checked={!settings.hidden.includes(habit)}
              onChange={(event) =>
                saveSettings({ hidden: event.target.checked ? settings.hidden.filter((h) => h !== habit) : [...settings.hidden, habit] })
              }
            />
          </label>
        ))}
        <label className="switch">
          <span>Cardio</span>
          <input
            type="checkbox"
            role="switch"
            checked={settings.cardio ?? answers.goal === 'health'}
            onChange={(event) => saveSettings({ cardio: event.target.checked })}
          />
        </label>
      </section>

      {account && <Account email={account.email} hasPassword={account.has_password} />}
      {open === 'reminders' && <ReminderSheet onClose={close} say={say} />}
      {open === 'avoid' && <AvoidSheet onClose={close} />}
      {open === 'rest' && (
        <Sheet title="Descanso entre as séries" onClose={close}>
          <RestPicker seconds={settings.rest_seconds} sound={settings.sound} onPick={(rest_seconds, sound) => saveSettings({ rest_seconds, sound })} />
        </Sheet>
      )}
    </main>
  )
}

function Line({ name, value, onClick }: { name: string; value: string; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick}>
        <span>
          <small>{name}</small>
          <b>{value}</b>
        </span>
        <i>Mudar</i>
      </button>
    </li>
  )
}

function Account({ email, hasPassword }: { email: string; hasPassword: boolean }) {
  const form = useRef<HTMLFormElement>(null)
  const [problem, setProblem] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [busy, setBusy] = useState(false)

  async function logOut() {
    try {
      await forget()
      await turnOff().catch(() => {})
      location.replace('/')
    } catch (error) {
      const { status, message } = error as ApiError
      setProblem(status === 0 ? 'Sem internet agora. Sai depois, pra não perder o que ainda não foi salvo.' : message)
    }
  }

  async function deleteAccount(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const typed = String(new FormData(form.current!).get('typed'))
    if (!typed) return setDeleteError(hasPassword ? 'Escreve sua senha pra confirmar.' : 'Escreve seu e-mail pra confirmar.')
    setBusy(true)
    setDeleteError('')
    try {
      await api('POST', '/me/delete', { typed })
      await turnOff().catch(() => {})
      clear()
      location.replace('/')
    } catch (error) {
      setDeleteError((error as ApiError).message)
      setBusy(false)
    }
  }

  return (
    <section className="account">
      <h2>Sua conta</h2>
      <p>{email}</p>
      <div className="row">
        <a className="outlined" href="/api/me/export" download="consta-meus-dados.json">
          Baixar meus dados
        </a>
        <button type="button" className="outlined" onClick={() => void logOut()}>
          Sair
        </button>
      </div>
      <p className="warning" role="alert">
        {problem}
      </p>
      <details>
        <summary>Apagar minha conta</summary>
        <p>Apaga na hora sua conta, suas fichas e seus treinos. Não dá pra desfazer.</p>
        <form ref={form} method="post" noValidate onSubmit={deleteAccount}>
          {hasPassword ? (
            <Field name="typed" label="Sua senha" type="password" autoComplete="current-password" maxLength={128} error={deleteError || undefined} />
          ) : (
            <Field name="typed" label="Seu e-mail, pra confirmar" type="email" autoComplete="off" maxLength={254} error={deleteError || undefined} />
          )}
          <button type="submit" className="danger" aria-disabled={busy}>
            {busy ? 'Apagando...' : 'Apagar tudo'}
          </button>
        </form>
      </details>
      <p>
        <a href="/termos">Termos e privacidade</a>
      </p>
    </section>
  )
}
