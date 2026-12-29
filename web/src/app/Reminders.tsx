import { useEffect, useState } from 'react'
import { api, ApiError } from '../api'
import { HABITS, type Habit } from './data'
import { Sheet, type Notice } from './parts'
import { getStore, send, update, useStore, type Settings } from './store'

/** Same hours as in the server, which is who sends them. */
const HABIT_HOURS: Record<Habit, number> = { water: 10, protein: 13, sleep: 22 }
const HOURS = [
  [7, 'Manhã'],
  [12, 'Almoço'],
  [18, 'Fim do dia'],
  [20, 'Noite'],
] as const

const canPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const isIphone = () => /iPhone|iPad/.test(navigator.userAgent)
const asksSomething = ({ remind_hour, remind }: Settings) => remind_hour !== null || remind.length > 0

export function saveSettings(change: Partial<Settings>) {
  const settings = { ...getStore().settings, ...change }
  send('/me/settings', settings, { settings })
}

/** Must run from a tap: phones only ask for permission then. Throws ApiError with what to tell the person. */
async function turnOn() {
  if (!canPush()) throw new ApiError(0, isIphone() ? 'iphone' : 'Esse navegador não recebe avisos. Tenta pelo Chrome.')
  if ((await Notification.requestPermission()) !== 'granted') {
    throw new ApiError(0, 'O aviso tá bloqueado. Libera as notificações da Consta nas configurações do navegador.')
  }
  const { key } = await api<{ key: string }>('GET', '/push-key')
  const worker = await navigator.serviceWorker.ready
  const push = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  await api('PUT', '/me/push', { endpoint: push.endpoint })
}

export async function turnOff() {
  const worker = await navigator.serviceWorker?.getRegistration()
  await (await worker?.pushManager?.getSubscription())?.unsubscribe()
}

function useTurnOn(say: (notice?: Notice) => void) {
  const [iphone, setIphone] = useState(false)
  async function on(good: string) {
    try {
      await turnOn()
      say({ text: good })
    } catch (error) {
      const { message } = error as Error
      if (message === 'iphone') setIphone(true)
      else say({ text: error instanceof ApiError ? message : 'Não deu pra ligar o aviso nesse navegador.' })
    }
  }
  const sheet = iphone && (
    <Sheet title="No iPhone falta um passo" onClose={() => setIphone(false)}>
      <p>A Apple só deixa um site avisar depois que ele vai pra Tela de Início.</p>
      <ol className="steps-list">
        <li>Abre a Consta no Safari e toca em Compartilhar, o quadrado com a seta pra cima.</li>
        <li>Escolhe Adicionar à Tela de Início.</li>
        <li>Abre a Consta pelo ícone novo e toca em Ligar avisos. Ele pode pedir pra você entrar de novo.</li>
      </ol>
    </Sheet>
  )
  return { on, sheet }
}

/** Right after the first workout, when it makes sense: one question, one tap. */
export function AskReminder({ go, say }: { go: (to: string) => void; say: (notice?: Notice) => void }) {
  const { on, sheet } = useTurnOn(say)
  const [chosen, setChosen] = useState<number>()
  if (chosen !== undefined) {
    return (
      <>
        <button type="button" className="button" onClick={() => go('hoje')}>
          Voltar pra hoje
        </button>
        {sheet}
      </>
    )
  }
  return (
    <section>
      <h2>Quer que eu te chame no próximo?</h2>
      <p>Que horas você costuma treinar? Só chamo em dia de treino.</p>
      <div className="hours">
        {HOURS.map(([hour, name]) => (
          <button
            key={hour}
            type="button"
            onClick={() => {
              setChosen(hour)
              saveSettings({ remind_hour: hour })
              void on(`Combinado. Eu te chamo às ${hour}h nos dias de treino.`)
            }}
          >
            <b>{hour}h</b>
            <small>{name}</small>
          </button>
        ))}
      </div>
      <button
        type="button"
        className="quiet"
        onClick={() => {
          update({ askedReminder: true })
          go('hoje')
        }}
      >
        Não precisa
      </button>
    </section>
  )
}

/** For who asked for reminders, but this device cannot show them yet. */
export function NotifyCard({ say }: { say: (notice?: Notice) => void }) {
  const { settings } = useStore()
  const { on, sheet } = useTurnOn(say)
  const [allowed, setAllowed] = useState(() => 'Notification' in window && Notification.permission !== 'default')
  // The address of this device changes from time to time, and with the account.
  useEffect(() => {
    if (canPush() && Notification.permission === 'granted' && asksSomething(settings)) void turnOn().catch(() => {})
  }, [])
  if (allowed || !asksSomething(settings)) return sheet || null
  return (
    <section className="notify">
      <p>Os lembretes ainda não chegam nesse aparelho.</p>
      <button type="button" className="outlined" onClick={() => void on('Avisos ligados.').then(() => setAllowed('Notification' in window && Notification.permission !== 'default'))}>
        Ligar avisos
      </button>
      {sheet}
    </section>
  )
}

/** The reminders, in the settings. */
export function ReminderSheet({ onClose, say }: { onClose: () => void; say: (notice?: Notice) => void }) {
  const { settings } = useStore()
  const { on, sheet } = useTurnOn(say)
  if (sheet) return sheet

  function change(now: Partial<Settings>) {
    const before = asksSomething(settings)
    saveSettings(now)
    if (!before && asksSomething({ ...settings, ...now })) void on('Avisos ligados.')
  }
  return (
    <Sheet title="Que horas te chamo?" onClose={onClose}>
      <div className="hours">
        {HOURS.map(([hour, name]) => (
          <button key={hour} type="button" aria-pressed={settings.remind_hour === hour} onClick={() => change({ remind_hour: hour })}>
            <b>{hour}h</b>
            <small>{name}</small>
          </button>
        ))}
      </div>
      <label className="pick">
        Outra hora pro treino
        <select
          value={settings.remind_hour ?? ''}
          onChange={(event) => change({ remind_hour: event.target.value === '' ? null : Number(event.target.value) })}
        >
          <option value="">Não me chama</option>
          {Array.from({ length: 24 }, (_, hour) => (
            <option key={hour} value={hour}>
              {hour}h
            </option>
          ))}
        </select>
      </label>
      {(Object.keys(HABIT_HOURS) as Habit[])
        .filter((habit) => !settings.hidden.includes(habit))
        .map((habit) => (
          <label key={habit} className="switch">
            <span>
              {HABITS[habit]}, às {HABIT_HOURS[habit]}h
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={settings.remind.includes(habit)}
              onChange={(event) =>
                change({ remind: event.target.checked ? [...settings.remind, habit] : settings.remind.filter((h) => h !== habit) })
              }
            />
          </label>
        ))}
    </Sheet>
  )
}
