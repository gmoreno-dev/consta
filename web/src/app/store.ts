import { useSyncExternalStore } from 'react'
import { api, ApiError, mayBeLoggedIn, rememberLogin } from '../api'
import { addDays, localDate, setsByMuscle, type Answers, type Catalog, type Draft, type Exercise, type Food, type Habit, type Kind, type Menu, type Muscle, type PlanExercise, type Slot } from './data'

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
  past?: boolean // forgotten, and written down some days later
  before?: Workout // the one of today, which comes back when the past one is over
}
/** What the person did in a day, besides the workout. */
export type DayLog = {
  date: string
  protein_g: number
  water_ml: number
  slept_enough: boolean | null
  eaten: Partial<Record<Slot, number>> // the meals already marked, and the protein each one added
  cardio_min: number
}
type Log = DayLog & { due: boolean; protein_yesterday_g: number; cardio_before: number }
export type Settings = {
  hidden: Habit[]
  remind_hour: number | null
  remind: Habit[]
  hours: Record<Slot | 'sleep', number>
  rest_seconds: number
  sound: boolean
  cardio: boolean | null // null: only for who chose health
  avoid: Food[]
  meals: Menu | null // null: what the app suggests
}
export type Point = { exercise_id: number; date: string; kg: number; reps: number[] }
export type History = {
  asOf?: string // the day it came. An older one may miss something, and must not write over it
  loads: Point[]
  weights: { date: string; kg: number }[]
  days: DayLog[]
  workouts: { date: string; kind: Kind | null; sets: Partial<Record<Muscle, number>> }[]
}
type Account = { email: string; has_password: boolean }

/**
 * Everything the app shows lives in the phone, so it opens at once and works without internet.
 * What changes also goes to the outbox, which is emptied when there is a signal.
 */
export type Store = {
  partial: Partial<Answers>
  draft?: Draft
  account?: Account
  catalog?: Catalog
  next: number
  last: Record<number, { kg: number; reps: number[]; next_kg: number; stuck?: boolean }>
  workouts: number // how many so far
  history?: History
  log?: Log
  workout?: Workout
  settings: Settings
  askedReminder: boolean
  dismissed: string[] // the news they do not want to see again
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
  rules: number
  workouts: number
}

const KEY = 'consta.app'
const EMPTY: Store = {
  partial: {},
  next: 0,
  last: {},
  workouts: 0,
  settings: {
    hidden: [],
    remind_hour: null,
    remind: [],
    hours: { breakfast: 7, lunch: 12, snack: 16, dinner: 20, sleep: 22 },
    rest_seconds: 120,
    sound: true,
    cardio: null,
    avoid: [],
    meals: null,
  },
  askedReminder: false,
  dismissed: [],
  outbox: {},
}

function read(): Store {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return { ...EMPTY, ...kept, settings: { ...EMPTY.settings, ...kept.settings } } // an older version may have kept less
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
      replace({ ...EMPTY, catalog: store.catalog }) // what another person left here must not end up in this account
    }
    update({ account: { email: me.email, has_password: me.has_password } })
    // The plan made before the account. An account that already has one keeps its own.
    if (!me.answers && store.draft && !store.outbox['/me/plan']) send('/me/plan', planBody(store.draft))
    if (before === sent && !Object.keys(store.outbox).length) break // nothing changed here while it was coming
    await flush()
  }
  if (!me.answers) return
  update({
    draft: { answers: me.answers, refused: me.refused, cleared: me.cleared, days: me.days, rules: me.rules },
    next: me.next,
    last: me.last,
    workouts: me.workouts,
    settings: me.settings,
    log: me.today,
    workout: mergeWorkout(me),
    partial: {},
  })
}

/** Today's workout, if it was started here or in another device. */
function mergeWorkout({ workout, days }: Me): Workout | undefined {
  if (store.workout?.past && !store.workout.finished) return store.workout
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
  if (log?.date === date) return { ...NOTHING, ...log }
  const yesterday = log?.date === addDays(date, -1)
  return {
    ...NOTHING,
    date,
    due: true,
    protein_yesterday_g: yesterday ? log.protein_g : 0,
    cardio_before: yesterday ? log.cardio_before + log.cardio_min : 0,
  }
}
export const NOTHING = { protein_g: 0, water_ml: 0, slept_enough: null, eaten: {}, cardio_min: 0, cardio_before: 0 }

export function saveLog(change: Partial<Log>) {
  const log = { ...todayLog(store), ...change }
  sendDay(log, { log })
}
function sendDay({ date, protein_g, water_ml, slept_enough, eaten, cardio_min }: DayLog, change: Partial<Store>) {
  send(`/days/${date}`, { protein_g, water_ml, slept_enough, eaten, cardio_min }, change)
}

/** Fixes a day that already went by. */
export function savePastDay(day: DayLog) {
  const history = store.history!
  const days = [...history.days.filter((d) => d.date !== day.date), day].sort((a, b) => a.date.localeCompare(b.date))
  sendDay(day, { history: { ...history, days } })
}

/** A workout the way the progress shows it. */
export function summary({ date, day, done }: Workout, byId: Map<number, Exercise>): History['workouts'][number] | undefined {
  const exercises = Object.entries(done).flatMap(([id, { length }]) => (length ? [{ exercise_id: Number(id), sets: length }] : []))
  return exercises.length ? { date, kind: store.draft!.days[day]?.kind ?? null, sets: setsByMuscle([{ exercises }], byId) } : undefined
}

/** Throws ApiError. What was already here stays on the screen meanwhile. */
export async function refreshHistory() {
  await flush()
  update({ history: { ...(await api<History>('GET', '/progress')), asOf: localDate() } })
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
