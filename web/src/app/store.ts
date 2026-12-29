import { useSyncExternalStore } from 'react'
import { api, ApiError, mayBeLoggedIn, rememberLogin } from '../api'
import { localDate, type Answers, type Draft, type Exercise, type Habit, type PlanExercise } from './data'

export type SetDone = { kg: number; reps: number; left?: number }
export type Workout = {
  date: string
  day: number // which one of the plan: 0 is A
  list: PlanExercise[] // in the order of today, which changes when a machine is busy
  at: number // the exercise on the screen
  done: Record<number, SetDone[]>
  kg: Record<number, number> // the load on the screen, when it is not the suggested one
  found: number[] // first time doing it, and the load is already right
  finished: boolean
  restUntil: number
}
type Log = { date: string; due: boolean; protein_g: number; water_ml: number; slept_enough: boolean | null; protein_yesterday_g: number }
export type Settings = { hidden: Habit[]; remind_hour: number | null; remind: Habit[] }
type Account = { email: string; has_password: boolean }

/**
 * Everything the app shows lives in the phone, so it opens at once and works without internet.
 * What changes also goes to the outbox, which is emptied when there is a signal.
 */
export type Store = {
  partial: Partial<Answers>
  draft?: Draft
  account?: Account
  exercises?: Exercise[]
  next: number
  last: Record<number, { kg: number; reps: number[]; next_kg: number }>
  log?: Log
  workout?: Workout
  settings: Settings
  askedReminder: boolean
  outbox: Record<string, object> // address: what to PUT there. Only the newest matters
}

type Me = Account & {
  answers: Answers | null
  cleared: boolean
  refused: Draft['refused']
  days: Draft['days']
  next: number
  last: Store['last']
  today: Log
  workout: { date: string; day: number; finished: boolean; sets: { exercise_id: number; weight_kg: number; reps: number; reps_left: number | null }[] } | null
  settings: Settings
}

const KEY = 'consta.app'
const EMPTY: Store = {
  partial: {},
  next: 0,
  last: {},
  settings: { hidden: [], remind_hour: null, remind: [] },
  askedReminder: false,
  outbox: {},
}

function read(): Store {
  try {
    return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return EMPTY // storage blocked or broken: it works until the page closes
  }
}

let store: Store = typeof window === 'undefined' ? EMPTY : read()
let sent = 0
const listeners = new Set<() => void>()

export const update = (change: Partial<Store>) => replace({ ...store, ...change })
function replace(all: Store) {
  store = all
  try {
    localStorage.setItem(KEY, JSON.stringify(store))
  } catch {}
  for (const listen of listeners) listen()
}
export const getStore = () => store
export function useStore() {
  return useSyncExternalStore(
    (listen) => {
      listeners.add(listen)
      return () => listeners.delete(listen)
    },
    () => store,
    () => EMPTY,
  )
}

/** Changes something here now, and on the server as soon as possible. */
export function send(path: string, body: object, change: Partial<Store> = {}) {
  sent++
  update({ ...change, outbox: { ...store.outbox, [path]: body } })
  if (store.account) void flush().catch(() => {}) // it stays in the outbox for the next chance
}

let flushing: Promise<void> | undefined
const flush = () => (flushing ??= empty().finally(() => (flushing = undefined)))

async function empty() {
  for (let entry; (entry = Object.entries(store.outbox)[0]); ) {
    const [path, body] = entry
    try {
      await api('PUT', path, body)
    } catch (error) {
      const { status } = error as ApiError
      if (status === 0 || status === 401 || status >= 500) throw error
      console.warn(`${path} recusado: ${(error as ApiError).message}`) // sending it again would not help
    }
    if (store.outbox[path] === body) {
      const { [path]: _, ...rest } = store.outbox
      update({ outbox: rest })
    }
  }
}

export const planBody = (draft: Draft) => ({ ...draft, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })

/** A new plan: here, and in the account if there is one. */
export function savePlan(draft: Draft, change: Partial<Store> = {}) {
  if (store.account) send('/me/plan', planBody(draft), { ...change, draft })
  else update({ ...change, draft })
}

/** Throws ApiError. A 401 means the login is over. */
export async function refresh() {
  if (!mayBeLoggedIn()) return
  let me: Me
  for (;;) {
    const before = sent
    me = await api<Me>('GET', '/me')
    if (store.account && store.account.email !== me.email) {
      replace({ ...EMPTY, exercises: store.exercises }) // what another person left here must not end up in this account
    }
    update({ account: { email: me.email, has_password: me.has_password } })
    // The plan made before the account. An account that already has one keeps its own.
    if (!me.answers && store.draft && !store.outbox['/me/plan']) send('/me/plan', planBody(store.draft))
    if (before === sent && !Object.keys(store.outbox).length) break // nothing changed here while it was coming
    await flush()
  }
  if (!me.answers) return
  update({
    draft: { answers: me.answers, refused: me.refused, cleared: me.cleared, days: me.days },
    next: me.next,
    last: me.last,
    settings: me.settings,
    log: me.today,
    workout: mergeWorkout(me),
    partial: {},
  })
}

/** Today's workout, if it was started here or in another device. */
function mergeWorkout({ workout, days }: Me): Workout | undefined {
  const here = store.workout?.date === localDate() ? store.workout : undefined
  if (!workout || workout.date !== localDate()) return here
  const count = Object.values(here?.done ?? {}).flat().length
  if (here && count >= workout.sets.length) return here
  const done: Workout['done'] = {}
  for (const { exercise_id, weight_kg, reps, reps_left } of workout.sets) {
    ;(done[exercise_id] ??= []).push({ kg: weight_kg, reps, left: reps_left ?? undefined })
  }
  const list = here?.list ?? days[workout.day]!.exercises
  const at = Math.max(0, list.findIndex((e) => (done[e.exercise_id]?.length ?? 0) < e.sets))
  return { date: workout.date, day: workout.day, list, at, done, kg: {}, found: [], finished: workout.finished, restUntil: 0 }
}

/** Today's numbers. After midnight they start from zero, even without internet. */
export function todayLog({ log }: Store): Log {
  const date = localDate()
  if (log?.date === date) return log
  const yesterday = localDate(new Date(Date.now() - 86_400_000))
  return {
    date,
    due: true,
    protein_g: 0,
    water_ml: 0,
    slept_enough: null,
    protein_yesterday_g: log?.date === yesterday ? log.protein_g : 0,
  }
}

export function saveLog(change: Partial<Log>) {
  const log = { ...todayLog(store), ...change }
  const { protein_g, water_ml, slept_enough } = log
  send(`/days/${log.date}`, { protein_g, water_ml, slept_enough }, { log })
}

export function saveWorkout(workout: Workout, change: Partial<Store> = {}) {
  const sets = Object.entries(workout.done).flatMap(([id, done]) =>
    done.map((set, i) => ({ exercise_id: Number(id), number: i + 1, weight_kg: set.kg, reps: set.reps, reps_left: set.left ?? null })),
  )
  send(`/workouts/${workout.date}`, { day: workout.day, sets, finished: workout.finished }, { ...change, workout })
}

/** Leaves nothing of this person behind. Throws when something still waits for the internet. */
export async function forget() {
  await flush()
  await api('DELETE', '/sessions')
  clear()
}
export function clear() {
  rememberLogin(false)
  store = EMPTY
  try {
    localStorage.removeItem(KEY)
  } catch {}
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== KEY) return
    store = read() // another tab changed it
    for (const listen of listeners) listen()
  })
}
