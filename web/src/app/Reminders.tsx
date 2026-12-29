import { useEffect, useState } from 'react'
import { api, ApiError } from '../api'
import { SLOTS, type Habit, type Slot } from './data'
import { Sheet, type Notice } from './parts'
import { getStore, send, update, useStore, type Settings } from './store'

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

/** The hours of the day and which ones should call the person. */
export function ReminderSheet({ onClose, say }: { onClose: () => void; say: (notice?: Notice) => void }) {
  const { settings, menu } = useStore()
  const { on, sheet } = useTurnOn(say)
  if (sheet) return sheet
  const slots = (Object.keys(SLOTS) as Slot[]).filter((slot) => (menu ? menu.options[slot] : slot !== 'morning' && slot !== 'supper'))
  const { hours, hidden, remind, remind_hour } = settings

  function change(now: Partial<Settings>) {
    const before = asksSomething(settings)
    saveSettings(now)
    if (!before && asksSomething({ ...settings, ...now })) void on('Avisos ligados.')
  }
  const calls = (habit: Habit, text: string) =>
    !hidden.includes(habit) && (
      <label className="switch">
        <span>{text}</span>
        <input
          type="checkbox"
          role="switch"
          checked={remind.includes(habit)}
          onChange={(event) => change({ remind: event.target.checked ? [...remind, habit] : remind.filter((h) => h !== habit) })}
        />
      </label>
    )
  return (
    <Sheet title="As horas do seu dia" onClose={onClose}>
      <h3>Treino</h3>
      <div className="hours">
        {HOURS.map(([hour, name]) => (
          <button key={hour} type="button" aria-pressed={remind_hour === hour} onClick={() => change({ remind_hour: hour })}>
            <b>{hour}h</b>
            <small>{name}</small>
          </button>
        ))}
      </div>
      <Hour label="Outra hora pro treino" value={remind_hour} none="Não me chama" onPick={(hour) => change({ remind_hour: hour })} />
      {!hidden.includes('protein') && (
        <>
          <h3>Refeições</h3>
          {slots.map((slot) => (
            <Hour key={slot} label={SLOTS[slot]} value={hours[slot]} onPick={(hour) => saveSettings({ hours: { ...hours, [slot]: hour! } })} />
          ))}
          {calls('protein', 'Me lembra de comer')}
        </>
      )}
      {!hidden.includes('sleep') && (
        <>
          <h3>Sono</h3>
          <Hour label="Hora de ir desligando" value={hours.sleep} onPick={(hour) => saveSettings({ hours: { ...hours, sleep: hour! } })} />
          {calls('sleep', 'Me lembra de dormir')}
        </>
      )}
      {!hidden.includes('water') && (
        <>
          <h3>Água</h3>
          {calls('water', 'Me lembra às 10h')}
        </>
      )}
    </Sheet>
  )
}

type HourProps = { label: string; value: number | null; none?: string; onPick: (hour: number | null) => void }

function Hour({ label, value, none, onPick }: HourProps) {
  return (
    <label className="pick">
      {label}
      <select value={value ?? ''} onChange={(event) => onPick(event.target.value === '' ? null : Number(event.target.value))}>
        {none && <option value="">{none}</option>}
        {Array.from({ length: 24 }, (_, hour) => (
          <option key={hour} value={hour}>
            {hour}h
          </option>
        ))}
      </select>
    </label>
  )
}
