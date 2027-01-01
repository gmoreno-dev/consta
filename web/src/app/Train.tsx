import { useEffect, useState } from 'react'
import { KINDS, br, join, letter, longDate, toNumber, type Exercise, type PlanExercise } from './data'
import { BarWith } from '../parts/Loader'
import { Close } from './Body'
import { DayBar } from './DayBar'
import { About } from './Plan'
import { Sheet, type Notice } from './parts'
import { AskReminder, saveSettings } from './Reminders'
import { ringAt, silence } from './sound'
import { getStore, refresh, saveWorkout, summary, update, useStore, type SetDone, type Workout } from './store'
import { dayPlates } from './Today'
import { Studies, Why } from './why'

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

/** A workout of another day is over when the person leaves it. It does not touch the one of today, nor the line: the server puts each in its place. */
export function closePast(byId: Map<number, Exercise>, say: Props['say']) {
  const { workout: past, history } = getStore()
  if (!past?.past) return
  const { before, ...workout } = past
  const done = summary(workout, byId)
  if (done) {
    const workouts = [...history!.workouts.filter((w) => w.date !== past.date), done]
    saveWorkout({ ...workout, finished: true }, { history: { ...history!, workouts } })
    say({ text: `Treino de ${longDate(past.date)} anotado.` })
  }
  update({ workout: before })
  void refresh().catch(() => {})
}

export function Train({ byId, swap, swapping, go, say }: Props) {
  const { workout, last, draft, settings } = useStore()
  const [help, setHelp] = useState(false)
  const [list, setList] = useState(false)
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
  // A lighter set before the first one of each muscle, with 80% of the load (Viveiros 2024).
  const cold = !w.past && !w.list.some((e) => byId.get(e.exercise_id)!.muscle === exercise.muscle && w.done[e.exercise_id]?.length)
  const warmKg = kg && Math.floor((kg * 0.8) / step) * step
  const warmup = cold && before && warmKg && warmKg >= (exercise.equipment === 'barbell' && exercise.compound ? 20 : step) ? warmKg : undefined
  const lighter = Math.max(step, Math.round(((before?.kg ?? 0) * 0.9) / step) * step)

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
      silence()
      if (w.past) {
        save({ done: all })
        return go('progresso')
      }
      const days = draft!.days.length
      saveWorkout({ ...w, done: all, finished: true, restUntil: 0 }, { next: (w.day + 1) % days })
      return go('fim')
    }
    const full = sets.length >= item.sets
    const at = full ? (open.find((i) => i > w.at) ?? open[0]!) : w.at
    const restUntil = w.past ? 0 : Date.now() + settings.rest_seconds * 1000
    save({ done: all, at, restUntil })
    if (settings.sound) ringAt(restUntil)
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
    silence()
    if (done.length) return save({ done: { ...w.done, [exercise.id]: done.slice(0, -1) }, restUntil: 0 })
    if (w.at === 0) return
    const id = w.list[w.at - 1]!.exercise_id
    save({ at: w.at - 1, done: { ...w.done, [id]: (w.done[id] ?? []).slice(0, -1) }, restUntil: 0 })
  }

  const curl = exercise.equipment === 'barbell' && !exercise.compound
  return (
    <div className="train">
      <header>
        <button type="button" className="quiet" onClick={() => go(w.past ? 'progresso' : 'hoje')}>
          {w.past ? 'Terminar' : 'Sair'}
        </button>
        {w.past ? <span>{longDate(w.date)}</span> : <Rest workout={w} />}
        <button type="button" className="quiet count" onClick={() => setList(true)}>
          Exercício {w.at + 1} de {w.list.length}
        </button>
      </header>
      <aside>
        <h2>
          Treino {letter(w.day)}
          <small>{KINDS[draft!.days[w.day]?.kind ?? 'full']}</small>
        </h2>
        <WorkoutList workout={w} byId={byId} onPick={() => say(undefined)} />
      </aside>
      <main key={exercise.id} className="enter">
        <div className="what-now">
          <Close muscle={exercise.muscle} />
          <h1 tabIndex={-1}>{exercise.name}</h1>
        </div>
        <p className="sub">
          {item.sets} séries de {item.min_reps} a {item.max_reps}.{before && ` Última vez: ${br(before.kg)} kg.`}{' '}
          <button type="button" className="link" aria-expanded={help} onClick={() => setHelp(!help)}>
            Como fazer
          </button>
        </p>
        {help && <About exercise={exercise} item={item} byId={byId} />}
        {before?.stuck && done.length === 0 && kg === before.kg && (
          <section className="paper-box">
            <h2>Faz três treinos nos {br(before.kg)} kg</h2>
            <p>E sem repetição a mais. Quer mudar alguma coisa? As duas saídas são ideia nossa, sem estudo por trás.</p>
            <div className="row">
              {lighter < before.kg && (
                <button type="button" className="dark" onClick={() => setKg(lighter)}>
                  Voltar pra {br(lighter)} kg e subir de novo
                </button>
              )}
              <button type="button" className="dark" onClick={() => swap(exercise)}>
                Trocar o exercício
              </button>
            </div>
          </section>
        )}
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
            <div className="tint green load-box">
              {exercise.equipment === 'barbell' && !curl && kg >= 20 && <BarWith load={kg} />}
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
            </div>
            {warmup && (
              <p className="warmup">
                <b>Aquece antes:</b> 5 repetições com{' '}
                <Why
                  question={`Por que aquecer com ${br(warmup)} kg?`}
                  answer="Uma série só, com uns 80% da carga, na primeira vez que cada músculo trabalha no dia. Ela não entra na conta das séries."
                  topics={['warmup']}
                >
                  {br(warmup)} kg
                </Why>
              </p>
            )}
            <h2>Quantas na {done.length + 1}ª série?</h2>
            <div className="reps">
              {Array.from({ length: 10 }, (_, i) => from + i).map((reps) => (
                <button
                  key={reps}
                  type="button"
                  aria-pressed={reps === lastReps}
                  aria-label={`${reps} repetições`}
                  onClick={() => log([...done, { kg, reps }])}
                >
                  {reps}
                </button>
              ))}
            </div>
            <p className="tip-row">
              <span>
                {heavier && kg > before!.kg ? (
                  <>
                    <Why
                      question="Por que a carga subiu?"
                      answer={`Da última vez você fez ${before!.reps.join(', ')} com ${br(before!.kg)} kg e fechou o topo da faixa em todas as séries.`}
                      topics={['load', 'load_limit']}
                    >
                      A carga subiu
                    </Why>
                    : {item.min_reps} ou mais já tá ótimo.
                  </>
                ) : lastReps !== undefined ? (
                  'O amarelo é o que você fez da última vez.'
                ) : (
                  'Toca no número e já fica anotado.'
                )}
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
      {list && (
        <Sheet title={`Treino ${letter(w.day)}`} onClose={() => setList(false)}>
          <WorkoutList workout={w} byId={byId} onPick={() => setList(false)} />
        </Sheet>
      )}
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

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

/** The rest: how much is left, and how long it should be. */
function Rest({ workout }: { workout: Workout }) {
  const { settings } = useStore()
  const until = workout.restUntil
  const [now, setNow] = useState(Date.now)
  const [open, setOpen] = useState(false)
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

  function restFor(seconds: number, sound = settings.sound) {
    const end = left > 0 ? until + (seconds - settings.rest_seconds) * 1000 : 0
    saveSettings({ rest_seconds: seconds, sound })
    update({ workout: { ...getStore().workout!, restUntil: end } })
    if (sound) ringAt(end)
    else silence()
  }

  return (
    <>
      {left > 0 && <progress className="rest-left" max={settings.rest_seconds} value={left} aria-hidden="true" />}
      <button type="button" className={left > 0 ? 'rest running' : 'rest'} onClick={() => setOpen(true)}>
        {left > 0 ? `Descansa ${clock(left)}` : `Descanso ${clock(settings.rest_seconds)}`}
      </button>
      {open && (
        <Sheet title="Descanso entre as séries" onClose={() => setOpen(false)}>
          <RestPicker seconds={settings.rest_seconds} sound={settings.sound} onPick={restFor} />
          {left > 0 && (
            <button
              type="button"
              className="button"
              onClick={() => {
                silence()
                update({ workout: { ...getStore().workout!, restUntil: 0 } })
                setOpen(false)
              }}
            >
              Pular esse descanso
            </button>
          )}
        </Sheet>
      )}
    </>
  )
}

export function RestPicker({ seconds, sound, onPick }: { seconds: number; sound: boolean; onPick: (seconds: number, sound: boolean) => void }) {
  return (
    <>
      <div className="hours">
        {[60, 90, 120, 180].map((option) => (
          <button key={option} type="button" aria-pressed={option === seconds} onClick={() => onPick(option, sound)}>
            <b>{clock(option)}</b>
          </button>
        ))}
      </div>
      <label className="switch">
        <span>Tocar um som no fim</span>
        <input type="checkbox" role="switch" checked={sound} onChange={(event) => onPick(seconds, event.target.checked)} />
      </label>
      <Studies topics={['rest']} />
    </>
  )
}

/** Everything of this workout, to jump around: beside it on a computer, in a sheet on a phone. */
function WorkoutList({ workout, byId, onPick }: { workout: Workout; byId: Map<number, Exercise>; onPick: () => void }) {
  return (
    <ol className="workout-list">
      {workout.list.map((item, i) => {
        const done = workout.done[item.exercise_id]?.length ?? 0
        return (
          <li key={item.exercise_id}>
            <button
              type="button"
              aria-current={i === workout.at ? 'step' : undefined}
              onClick={() => {
                update({ workout: { ...workout, at: i } })
                onPick()
              }}
            >
              <b>{byId.get(item.exercise_id)!.name}</b>
              <small>{done >= item.sets ? 'Feito' : done ? `${done} de ${item.sets} séries` : `${item.sets} séries`}</small>
            </button>
          </li>
        )
      })}
    </ol>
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

const kilosLifted = (workout: Workout, byId: Map<number, Exercise>) =>
  Object.entries(workout.done).reduce((sum, [id, sets]) => {
    const hands = byId.get(Number(id))!.equipment === 'dumbbell' ? 2 : 1 // the load is of each one
    return sum + sets.reduce((all, { kg, reps }) => all + kg * reps * hands, 0)
  }, 0)

export function Finished({ byId, go, say }: { byId: Map<number, Exercise>; go: (to: string) => void; say: (notice?: Notice) => void }) {
  const store = useStore()
  const { workout, draft, next, last, settings, askedReminder } = store
  const [landed, setLanded] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setLanded(true), 700) // so the plate of the workout is seen going in
    return () => clearTimeout(timer)
  }, [])
  const plates = dayPlates(store).map((plate) => (plate.key === 'workout' ? { ...plate, on: landed } : plate))
  const done = Object.entries(workout!.done).filter(([, sets]) => sets.length)
  const count = done.reduce((sum, [, sets]) => sum + sets.length, 0)
  const up = done.filter(([id, sets]) => last[Number(id)] && Math.max(...sets.map((s) => s.kg)) > last[Number(id)]!.kg)
  const day = next % draft!.days.length
  return (
    <main className="finished enter">
      <h1 tabIndex={-1}>Treino anotado. Agora consta.</h1>
      <DayBar plates={plates} lift={landed} />
      <dl className="stats tint green">
        <div>
          <dt>{count === 1 ? 'série' : 'séries'}</dt>
          <dd>{count}</dd>
        </div>
        <div>
          <dt>quilos levantados</dt>
          <dd>
            <CountUp to={Math.round(kilosLifted(workout!, byId))} />
          </dd>
        </div>
        <div>
          <dt>{up.length === 0 ? (done.length === 1 ? 'exercício' : 'exercícios') : up.length === 1 ? 'carga subiu' : 'cargas subiram'}</dt>
          <dd>{up.length || done.length}</dd>
        </div>
      </dl>
      {up.length > 0 && <p className="up">Mais peso em {join(up.map(([id]) => byId.get(Number(id))!.name.toLowerCase()))}.</p>}
      <p className="lead">
        O próximo é o treino {letter(day)}, {KINDS[draft!.days[day]!.kind]}.
      </p>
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

function CountUp({ to }: { to: number }) {
  const [shown, setShown] = useState(to)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const start = performance.now()
    let request = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - start) / 1100)
      setShown(Math.round(to * (1 - (1 - t) ** 3)))
      if (t < 1) request = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(request)
  }, [to])
  return br(shown)
}
