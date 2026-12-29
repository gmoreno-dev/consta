import { useEffect, useState } from 'react'
import { br, letter, KINDS, join, toNumber, type Exercise, type PlanExercise } from './data'
import { About } from './Plan'
import type { Notice } from './parts'
import { AskReminder } from './Reminders'
import { getStore, saveWorkout, update, useStore, type SetDone, type Workout } from './store'

const REST_SECONDS = 120
// Weights to start with, from light to heavy. The first one is what most people can handle.
const FIRST = {
  barbell: [20, 25, 30, 40, 50, 60],
  curl: [6, 8, 10, 12, 15, 20], // the small bars, that come with the weight already on
  dumbbell: [4, 6, 8, 10, 12, 16],
  cable: [10, 15, 20, 25, 30, 40],
  machine: [10, 20, 30, 40, 50, 60],
}

type Props = {
  byId: Map<number, Exercise>
  swap: (exercise: Exercise) => void
  swapping: boolean
  go: (to: string) => void
  say: (notice?: Notice) => void
}

export function Train({ byId, swap, swapping, go, say }: Props) {
  const { workout, last, draft } = useStore()
  const [help, setHelp] = useState(false)
  const [other, setOther] = useState(false)
  useAwake()
  const w = workout!
  const item = w.list[w.at]!
  const exercise = byId.get(item.exercise_id)!
  const done = w.done[exercise.id] ?? []
  const before = last[exercise.id]
  const kg = w.kg[exercise.id] ?? before?.next_kg
  const firstTime = !before
  // Until the load is right, each set asks how it was. Not after the last one: there is nothing left to fix.
  const asking = firstTime && done.length > 0 && done.at(-1)!.left === undefined && !w.found.includes(exercise.id)
  const heavier = !!before && before.next_kg > before.kg
  const lastReps = before && !heavier && kg === before.kg ? (before.reps[done.length] ?? before.reps.at(-1)) : undefined
  const canRepeat = done.length === 0 && !!before && !heavier && kg === before.kg && before.reps.length >= item.sets
  const from = Math.max(1, item.min_reps - 3)
  const step = exercise.step_kg

  useEffect(() => {
    setHelp(false)
    setOther(false)
  }, [exercise.id])

  const save = (change: Partial<Workout>) => saveWorkout({ ...w, ...change })
  const setKg = (value: number) => update({ workout: { ...w, kg: { ...w.kg, [exercise.id]: Math.min(Math.max(value, 0), 500) } } })

  function log(sets: SetDone[]) {
    say(undefined)
    setOther(false)
    const all = { ...w.done, [exercise.id]: sets }
    const open = w.list.flatMap((e, i) => ((all[e.exercise_id]?.length ?? 0) < e.sets ? [i] : []))
    if (!open.length) {
      const days = draft!.days.length
      saveWorkout({ ...w, done: all, finished: true, restUntil: 0 }, { next: (w.day + 1) % days })
      return go('fim')
    }
    const full = sets.length >= item.sets
    const at = full ? (open.find((i) => i > w.at) ?? open[0]!) : w.at
    save({ done: all, at, restUntil: Date.now() + REST_SECONDS * 1000 })
  }

  function howWasIt(left: number) {
    const sets = [...done.slice(0, -1), { ...done.at(-1)!, left }]
    // About 10% up or down, in the steps this gear allows.
    const jump = Math.max(1, Math.round((kg! * 0.1) / step)) * step
    save({
      done: { ...w.done, [exercise.id]: sets },
      found: left === 2 ? [...w.found, exercise.id] : w.found,
      kg: { ...w.kg, [exercise.id]: Math.max(kg! + (left > 2 ? jump : left < 2 ? -jump : 0), step) },
    })
  }

  const isOpen = (e: PlanExercise) => (w.done[e.exercise_id]?.length ?? 0) < e.sets
  const others = w.list.filter((e) => e !== item && isOpen(e))
  function busy() {
    const list = [...w.list.filter((e) => e !== item), item]
    update({ workout: { ...w, list, at: list.indexOf(others.find((e) => w.list.indexOf(e) > w.at) ?? others[0]!) } })
    say({ text: `${exercise.name} ficou pro fim do treino.`, undo: () => update({ workout: { ...getStore().workout!, list: w.list, at: w.at } }) })
  }

  function undo() {
    say(undefined)
    if (done.length) return save({ done: { ...w.done, [exercise.id]: done.slice(0, -1) }, restUntil: 0 })
    if (w.at === 0) return
    const id = w.list[w.at - 1]!.exercise_id
    save({ at: w.at - 1, done: { ...w.done, [id]: (w.done[id] ?? []).slice(0, -1) }, restUntil: 0 })
  }

  const curl = exercise.equipment === 'barbell' && !exercise.compound
  return (
    <div className="train">
      <header>
        <button type="button" className="quiet" onClick={() => go('hoje')}>
          Sair
        </button>
        <Rest until={w.restUntil} />
        <span>
          Exercício {w.at + 1} de {w.list.length}
        </span>
      </header>
      <main key={exercise.id} className="enter">
        <h1 tabIndex={-1}>{exercise.name}</h1>
        <p className="sub">
          {item.sets} séries de {item.min_reps} a {item.max_reps}.{before && ` Última vez: ${br(before.kg)} kg.`}{' '}
          <button type="button" className="link" aria-expanded={help} onClick={() => setHelp(!help)}>
            Como fazer
          </button>
        </p>
        {help && <About exercise={exercise} />}
        <ol className="sets">
          {Array.from({ length: Math.max(item.sets, done.length) }, (_, i) => (
            <li key={i} className={i < done.length ? 'done' : i === done.length ? 'now' : undefined}>
              {i < done.length ? (
                <>
                  <span className="hidden">{i + 1}ª série, repetições:</span>
                  {done[i]!.reps}
                </>
              ) : (
                `${i + 1}ª`
              )}
            </li>
          ))}
        </ol>

        {kg === undefined ? (
          <section>
            <h2>Começa com quanto?</h2>
            <p>Escolhe um peso que parece leve. Depois a gente acerta.</p>
            <div className="weights">
              {FIRST[curl ? 'curl' : exercise.equipment].map((value) => (
                <button key={value} type="button" onClick={() => setKg(value)}>
                  {value === 20 && exercise.equipment === 'barbell' && !curl ? 'Só a barra' : `${value} kg`}
                </button>
              ))}
            </div>
            <label className="typed">
              Ou digita, em kg
              <WeightInput value="" onType={setKg} />
            </label>
          </section>
        ) : asking ? (
          <section>
            <h2>Como foi esse peso?</h2>
            <p>É pra achar sua carga. Depois eu não pergunto mais.</p>
            <div className="stack">
              {(
                [
                  ['Sobrava muito', 'Dava pra fazer 4 ou mais', 4],
                  ['No ponto', 'Dava pra fazer mais 2 ou 3', 2],
                  ['Quase não saiu', 'Não dava mais nenhuma, ou só uma', 0],
                ] as const
              ).map(([name, text, left]) => (
                <button key={name} type="button" className="choice wide" onClick={() => howWasIt(left)}>
                  <span>
                    <b>{name}</b>
                    <small>{text}</small>
                  </span>
                </button>
              ))}
            </div>
          </section>
        ) : (
          <section>
            <div className="load">
              <button type="button" aria-label={`Tirar ${br(step)} kg`} onClick={() => setKg(Math.max(kg - step, step))}>
                −
              </button>
              <div>
                <label>
                  <span className="hidden">Peso em quilos, toca pra digitar</span>
                  <WeightInput value={br(kg)} onType={setKg} /> kg
                </label>
                <small>{explain(exercise, kg, curl)}</small>
              </div>
              <button type="button" aria-label={`Pôr ${br(step)} kg`} onClick={() => setKg(kg + step)}>
                +
              </button>
            </div>
            <h2>Quantas na {done.length + 1}ª série?</h2>
            <div className="reps">
              {Array.from({ length: 10 }, (_, i) => from + i).map((reps) => (
                <button key={reps} type="button" aria-pressed={reps === lastReps} aria-label={`${reps} repetições`} onClick={() => log([...done, { kg, reps }])}>
                  {reps}
                </button>
              ))}
            </div>
            <p className="tip-row">
              <span>
                {heavier && kg > before!.kg
                  ? `A carga subiu: ${item.min_reps} ou mais já tá ótimo.`
                  : lastReps !== undefined
                    ? 'O amarelo é o que você fez da última vez.'
                    : 'Toca no número e já fica anotado.'}
              </span>
              <button type="button" className="link" onClick={() => setOther(!other)} aria-expanded={other}>
                Outro número
              </button>
            </p>
            {other && (
              <form
                className="numbers"
                onSubmit={(event) => {
                  event.preventDefault()
                  const reps = Math.round(toNumber(String(new FormData(event.currentTarget).get('reps'))))
                  if (reps >= 0 && reps <= 100) log([...done, { kg, reps }])
                }}
              >
                <label>
                  Repetições
                  <input name="reps" inputMode="numeric" autoComplete="off" maxLength={3} autoFocus required />
                </label>
                <button type="submit" className="button">
                  Anotar
                </button>
              </form>
            )}
            {canRepeat && (
              <button type="button" className="button light" onClick={() => log(before!.reps.slice(0, item.sets).map((reps) => ({ kg, reps })))}>
                Fiz todas iguais à última vez
              </button>
            )}
          </section>
        )}
      </main>
      <footer>
        <button type="button" onClick={busy} disabled={!others.length}>
          Tá ocupado
        </button>
        <button type="button" onClick={() => swap(exercise)}>
          {swapping ? 'Trocando...' : 'Trocar'}
        </button>
        <button type="button" onClick={undo} disabled={!done.length && w.at === 0}>
          Errei, voltar
        </button>
      </footer>
    </div>
  )
}

function explain(exercise: Exercise, kg: number, curl: boolean) {
  if (exercise.equipment === 'dumbbell') return 'cada halter'
  if (exercise.equipment !== 'barbell') return 'na pilha de pesos'
  if (curl || kg < 20) return 'no total, com a barra'
  return kg === 20 ? 'só a barra' : `a barra e ${br((kg - 20) / 2)} kg de cada lado`
}

/** Empties when touched, so nobody has to erase before typing. */
function WeightInput({ value, onType }: { value: string; onType: (kg: number) => void }) {
  const [typed, setTyped] = useState<string>()
  const text = typed ?? value
  return (
    <input
      inputMode="decimal"
      autoComplete="off"
      maxLength={6}
      size={Math.max(2, text.length)}
      value={text}
      onFocus={() => setTyped('')}
      onChange={(event) => setTyped(event.target.value)}
      onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
      onBlur={() => {
        const kg = Math.round(toNumber(typed ?? '') * 100) / 100
        setTyped(undefined)
        if (kg > 0 && kg <= 500) onType(kg)
      }}
    />
  )
}

function Rest({ until }: { until: number }) {
  const [now, setNow] = useState(Date.now)
  const left = Math.ceil((until - now) / 1000)
  useEffect(() => {
    if (until <= Date.now()) return
    const timer = setInterval(() => {
      setNow(Date.now())
      if (until > Date.now()) return
      clearInterval(timer)
      navigator.vibrate?.(400)
    }, 500)
    setNow(Date.now())
    return () => clearInterval(timer)
  }, [until])
  if (left <= 0) return null
  return (
    <span className="rest" role="timer">
      Descansa {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
    </span>
  )
}

/** Keeps the screen on during the workout, where the phone allows it. */
function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined
    let gone = false
    async function ask() {
      if (document.visibilityState !== 'visible') return
      try {
        lock = await navigator.wakeLock.request('screen')
        if (gone) void lock.release()
      } catch {} // low battery, or an old phone
    }
    void ask()
    document.addEventListener('visibilitychange', ask) // the phone lets go of it when the person leaves
    return () => {
      gone = true
      document.removeEventListener('visibilitychange', ask)
      void lock?.release()
    }
  }, [])
}

export function Finished({ byId, go, say }: { byId: Map<number, Exercise>; go: (to: string) => void; say: (notice?: Notice) => void }) {
  const { workout, draft, next, last, settings, askedReminder } = useStore()
  const done = Object.entries(workout!.done).filter(([, sets]) => sets.length)
  const count = done.reduce((sum, [, sets]) => sum + sets.length, 0)
  const up = done.filter(([id, sets]) => last[Number(id)] && Math.max(...sets.map((s) => s.kg)) > last[Number(id)]!.kg)
  const day = next % draft!.days.length
  return (
    <main className="finished enter">
      <h1 tabIndex={-1}>Treino anotado. Agora consta.</h1>
      <p className="lead">
        {count} {count === 1 ? 'série' : 'séries'} em {done.length} {done.length === 1 ? 'exercício' : 'exercícios'}. O próximo é o treino {letter(day)},{' '}
        {KINDS[draft!.days[day]!.kind]}.
      </p>
      {up.length > 0 && <p className="up">A carga subiu: {join(up.map(([id]) => byId.get(Number(id))!.name.toLowerCase()))}.</p>}
      {settings.remind_hour === null && !askedReminder ? (
        <AskReminder go={go} say={say} />
      ) : (
        <button type="button" className="button" onClick={() => go('hoje')}>
          Voltar pra hoje
        </button>
      )}
    </main>
  )
}
