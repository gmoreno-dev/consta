import { useEffect, useState } from 'react'
import type { ApiError } from '../api'
import { Body, Close } from './Body'
import {
  CARDIO_TARGET,
  KINDS,
  MUSCLES,
  addDays,
  br,
  join,
  letter,
  localDate,
  longDate,
  proteinDone,
  proteinTarget,
  sentence,
  setsByMuscle,
  toNumber,
  waterTarget,
  type Exercise,
  type Muscle,
} from './data'
import { Choice, Sheet, type Notice } from './parts'
import {
  NOTHING,
  getStore,
  refreshHistory,
  savePastDay,
  savePlan,
  summary,
  todayLog,
  update,
  useStore,
  type DayLog,
  type History as Past,
  type Point,
} from './store'

const EMPTY: Past = { loads: [], weights: [], days: [], workouts: [] }
const WEEKS = 4 // the server keeps this much at hand
const short = (date: string) => new Date(`${date}T12:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '')
const month = (date: string) => new Date(`${date}T12:00`).toLocaleDateString('pt-BR', { month: 'long' })
const weekday = (date: string) => new Date(`${date}T12:00`).toLocaleDateString('pt-BR', { weekday: 'short' }).slice(0, 3)

type Props = { byId: Map<number, Exercise>; go: (to: string) => void; say: (notice?: Notice) => void }

export function Progress({ byId, go, say }: Props) {
  const { history, workout } = useStore()
  const [problem, setProblem] = useState('')
  useEffect(() => {
    refreshHistory()
      .then(() => setProblem(''))
      .catch((error: ApiError) => setProblem(error.status ? error.message : 'Sem internet: o que aparece aqui é da última vez que você abriu.'))
  }, [workout?.finished])

  const { loads, weights } = history ?? EMPTY
  return (
    <main className="progress enter">
      <h1 tabIndex={-1}>Seu progresso</h1>
      {(problem || !history) && <p className="lead">{problem || 'Buscando seu histórico...'}</p>}
      <div className="columns">
        <div>
          <Week byId={byId} go={go} />
          <Weight weights={weights} say={say} />
        </div>
        <Loads loads={loads} byId={byId} />
      </div>
    </main>
  )
}

/** Seven days ending today, or in one of the weeks before. */
function Week({ byId, go }: { byId: Map<number, Exercise>; go: (to: string) => void }) {
  const store = useStore()
  const { draft, settings, history = EMPTY } = store
  const { answers, days: plan } = draft!
  const [back, setBack] = useState(0)
  const [open, setOpen] = useState<string>()
  const today = localDate()
  const fresh = history.asOf === today
  const dates = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6 - 7 * back))
  const cardio = settings.cardio ?? answers.goal === 'health'
  const logOf = (date: string): DayLog => (date === today ? todayLog(store) : { ...NOTHING, date, ...history.days.find((day) => day.date === date) })
  const workoutOf = (date: string) => {
    if (store.workout?.date === date) return summary(store.workout, byId) // it may not be in the server yet
    return history.workouts.find((w) => w.date === date)
  }

  const habits = [
    { key: 'protein', name: 'proteína', done: (log: DayLog) => proteinDone(log.protein_g, answers.weight_kg) },
    { key: 'water', name: 'água', done: (log: DayLog) => log.water_ml >= waterTarget(answers.sex) },
    { key: 'sleep', name: 'sono', done: (log: DayLog) => log.slept_enough === true },
  ].filter(({ key }) => !(settings.hidden as string[]).includes(key))

  const week = dates.map((date) => {
    const log = logOf(date)
    return { date, log, trained: !!workoutOf(date), done: habits.filter((habit) => habit.done(log)).map((habit) => habit.key) }
  })
  const trained = week.filter((day) => day.trained).length
  const minutes = week.reduce((sum, day) => sum + day.log.cardio_min, 0)

  const planned = setsByMuscle(plan, byId)
  const sets: Partial<Record<Muscle, number>> = {}
  for (const date of dates) {
    for (const [muscle, count] of Object.entries(workoutOf(date)?.sets ?? {}) as [Muscle, number][]) sets[muscle] = (sets[muscle] ?? 0) + count
  }
  const paint = Object.fromEntries(Object.entries(sets).map(([m, count]) => [m, 0.25 + 0.75 * Math.min(1, count / (planned[m as Muscle] ?? count))]))

  return (
    <>
      <section className="tint green">
        <div className="week-title">
          <h2>{back ? `${short(dates[0]!)} a ${short(dates[6]!)}` : 'Últimos 7 dias'}</h2>
          <button type="button" className="outlined" aria-label="Semana anterior" disabled={back === WEEKS - 1} onClick={() => setBack(back + 1)}>
            ←
          </button>
          <button type="button" className="outlined" aria-label="Semana seguinte" disabled={!back} onClick={() => setBack(back - 1)}>
            →
          </button>
        </div>
        <dl className="figures">
          <div className="workout">
            <dt>
              {trained === 1 ? 'treino' : 'treinos'} de {answers.days}
            </dt>
            <dd>{trained}</dd>
          </div>
          {habits.map(({ key, name }) => (
            <div key={key} className={key}>
              <dt>dias de {name}</dt>
              <dd>{week.filter((day) => day.done.includes(key)).length}</dd>
            </div>
          ))}
          {cardio && (
            <div>
              <dt>de {CARDIO_TARGET} min de cardio</dt>
              <dd>{minutes}</dd>
            </div>
          )}
        </dl>
        <ol className="week">
          {week.map(({ date, trained, done }) => {
            const names = [...(trained ? ['treino'] : []), ...habits.filter((h) => done.includes(h.key)).map((h) => h.name)]
            return (
              <li key={date}>
                <button type="button" disabled={date !== today && !fresh} onClick={() => (date === today ? go('hoje') : setOpen(date))}>
                  <span>{date === today ? 'hoje' : weekday(date)} </span>
                  <svg viewBox="0 0 40 64" aria-hidden="true">
                    <rect className="steel" x="18" y="0" width="4" height="64" rx="2" />
                    {['workout', ...habits.map((h) => h.key)].toReversed().map((key, i) => {
                      const on = key === 'workout' ? trained : done.includes(key)
                      const width = { sleep: 20, water: 25, protein: 30, workout: 36 }[key]!
                      return (
                        <rect key={key} className={on ? `on ${key}` : undefined} x={20 - width / 2} y={8 + i * 13} width={width} height="10" rx="3" />
                      )
                    })}
                  </svg>
                  <span>
                    {Number(date.slice(8))}
                    <span className="hidden">
                      {' '}
                      de {month(date)}: {names.length ? join(names) : 'nada anotado'}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
        <p className="fine">{fresh ? 'Esqueceu de anotar? Toca no dia.' : 'Pra anotar um dia que passou, precisa de internet.'}</p>
      </section>

      <section className="tint pale muscles">
        <h2>Séries por músculo</h2>
        <p>O que você fez {back ? 'nessa semana' : 'nos últimos 7 dias'}, perto do que a ficha pede.</p>
        <div>
          <Body paint={paint} />
          <ul>
            {(Object.keys(MUSCLES) as Muscle[])
              .filter((muscle) => planned[muscle] || sets[muscle])
              .map((muscle) => (
                <li key={muscle}>
                  <div>
                    <span>{MUSCLES[muscle]}</span>
                    <b>
                      {sets[muscle] ?? 0} de {planned[muscle] ?? 0}
                    </b>
                    <progress max={planned[muscle] || 1} value={Math.min(sets[muscle] ?? 0, planned[muscle] || 1)} aria-hidden="true" />
                  </div>
                </li>
              ))}
          </ul>
        </div>
      </section>
      {open && <DaySheet key={open} log={logOf(open)} workout={workoutOf(open)} cardio={cardio} go={go} onClose={() => setOpen(undefined)} />}
    </>
  )
}

type DayProps = { log: DayLog; workout?: Past['workouts'][number]; cardio: boolean; go: (to: string) => void; onClose: () => void }

/** A day that already went by, to write down what was forgotten. */
function DaySheet({ log, workout, cardio, go, onClose }: DayProps) {
  const { draft, settings, next, workout: current } = useStore()
  const [day, setDay] = useState(next % draft!.days.length)
  const busy = !!current && !current.finished && !current.past && current.date === localDate()
  const locked = draft!.answers.health_alert && !draft!.cleared
  const { date } = log
  const change = (now: Partial<DayLog>) => savePastDay({ ...log, ...now })
  const count = Object.values(workout?.sets ?? {}).reduce((sum, n) => sum + n, 0)

  return (
    <Sheet title={sentence(longDate(date))} onClose={onClose}>
      {workout ? (
        <p>
          <b>Treino anotado:</b> {workout.kind && `${KINDS[workout.kind]}, `}
          {count} {count === 1 ? 'série' : 'séries'}.
        </p>
      ) : locked ? null : busy ? (
        <p>Pra anotar um treino desse dia, termina antes o de hoje.</p>
      ) : (
        <>
          <h3>Treinou nesse dia?</h3>
          <div className="letters" role="group" aria-label="Qual treino">
            {draft!.days.map((d, i) => (
              <button key={i} type="button" aria-pressed={i === day} aria-label={`Treino ${letter(i)}, ${KINDS[d.kind]}`} onClick={() => setDay(i)}>
                {letter(i)}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="button"
            onClick={() => {
              const list = draft!.days[day]!.exercises
              update({ workout: { date, day, list, at: 0, done: {}, kg: {}, found: [], finished: false, restUntil: 0, past: true, before: current } })
              go('treino')
            }}
          >
            Anotar o treino {letter(day)}
          </button>
        </>
      )}
      <div className="numbers three">
        {!settings.hidden.includes('protein') && (
          <Amount label="Proteína, em g" value={log.protein_g} max={1000} onType={(protein_g) => change({ protein_g })} />
        )}
        {!settings.hidden.includes('water') && (
          <Amount label="Água, em litros" value={log.water_ml / 1000} max={20} onType={(litres) => change({ water_ml: Math.round(litres * 1000) })} />
        )}
        {cardio && (
          <Amount label="Cardio, em min" value={log.cardio_min} max={1440} onType={(cardio_min) => change({ cardio_min: Math.round(cardio_min) })} />
        )}
      </div>
      {!settings.hidden.includes('sleep') && (
        <div className="sleep">
          <h3>Dormiu 7 horas ou mais?</h3>
          <div className="row">
            <Choice on={log.slept_enough === true} onClick={() => change({ slept_enough: true })}>
              Sim
            </Choice>
            <Choice on={log.slept_enough === false} onClick={() => change({ slept_enough: false })}>
              Não
            </Choice>
          </div>
        </div>
      )}
    </Sheet>
  )
}

/** Saves by itself when the person leaves it. */
function Amount({ label, value, max, onType }: { label: string; value: number; max: number; onType: (value: number) => void }) {
  const [typed, setTyped] = useState<string>()
  return (
    <label>
      {label}
      <input
        inputMode="decimal"
        autoComplete="off"
        maxLength={5}
        value={typed ?? (value ? br(value) : '')}
        placeholder="0"
        onChange={(event) => setTyped(event.target.value)}
        onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
        onBlur={() => {
          if (typed === undefined) return
          setTyped(undefined)
          onType(Math.min(Math.max(0, toNumber(typed)), max))
        }}
      />
    </label>
  )
}

function Weight({ weights, say }: { weights: Past['weights']; say: Props['say'] }) {
  const { draft } = useStore()
  const [open, setOpen] = useState(false)
  const [warning, setWarning] = useState('')
  const now = draft!.answers.weight_kg

  function save(kg: number) {
    if (!(kg >= 30 && kg <= 300)) return setWarning('Confere o peso, em quilos.')
    const undo = draft!
    savePlan({ ...draft!, answers: { ...draft!.answers, weight_kg: kg } })
    const history = getStore().history ?? EMPTY
    const today = localDate()
    update({ history: { ...history, weights: [...history.weights.filter((w) => w.date !== today), { date: today, kg }] } })
    setOpen(false)
    say({
      text: `Anotado. Sua proteína agora é ${proteinTarget(kg)} g por dia.`,
      undo: () => savePlan({ ...getStore().draft!, answers: undo.answers }),
    })
  }

  return (
    <section className="tint dark weight">
      <div className="week-title">
        <h2>Seu peso</h2>
        <span className="kg">{br(now)} kg</span>
        <button type="button" className="outlined" onClick={() => setOpen(true)}>
          Anotar
        </button>
      </div>
      <p>Só se você quiser. Ele serve pra acertar sua proteína.</p>
      {weights.length > 1 && <Line points={weights} />}
      {open && (
        <Sheet title="Quanto você tá pesando?" onClose={() => setOpen(false)}>
          <form
            className="numbers"
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              save(toNumber(String(new FormData(event.currentTarget).get('kg'))))
            }}
          >
            <label>
              Peso, em kg
              <input name="kg" inputMode="decimal" autoComplete="off" maxLength={5} placeholder={br(now)} autoFocus onChange={() => setWarning('')} />
            </label>
            <button type="submit" className="button">
              Anotar
            </button>
          </form>
          <p className="warning" role="alert">
            {warning}
          </p>
        </Sheet>
      )}
    </section>
  )
}

function Loads({ loads, byId }: { loads: Point[]; byId: Map<number, Exercise> }) {
  const { last } = useStore()
  const [open, setOpen] = useState<number>()
  const [all, setAll] = useState(false)
  const groups = new Map<number, Point[]>()
  for (const point of loads) groups.set(point.exercise_id, [...(groups.get(point.exercise_id) ?? []), point])
  const rows = [...groups.values()].sort((a, b) => b.at(-1)!.date.localeCompare(a.at(-1)!.date))
  const more = (row: Point[]) => row.at(-1)!.kg - row[0]!.kg
  const best = rows.filter((row) => more(row) > 0).sort((a, b) => more(b) - more(a))[0]
  const grown = rows.filter((row) => more(row) > 0).length

  return (
    <section className="tint dark loads">
      <h2>Suas cargas</h2>
      {best && (
        <p className="best">
          <b>+{br(more(best))} kg</b> {byId.get(best[0]!.exercise_id)?.name}, sua maior subida
        </p>
      )}
      <p>
        {rows.length === 0
          ? 'Faz o primeiro treino e elas entram sozinhas.'
          : `${grown === 0 ? '' : grown === 1 ? '1 exercício ficou mais pesado. ' : `${grown} exercícios ficaram mais pesados. `}Toca num deles pra ver a história.`}
      </p>
      <ul className="exercises">
        {(all ? rows : rows.slice(0, 6)).map((row) => {
          const id = row[0]!.exercise_id
          const now = row.at(-1)!
          return (
            <li key={id}>
              <button type="button" className="exercise history" aria-expanded={open === id} onClick={() => setOpen(open === id ? undefined : id)}>
                {byId.has(id) && <Close muscle={byId.get(id)!.muscle} />}
                <span>
                  <b>{byId.get(id)?.name}</b>
                  <small>
                    {now.reps.join(', ')} repetições{more(row) > 0 && `, subiu ${br(more(row))} kg`}
                  </small>
                  {last[id]?.stuck && <small className="stuck-load">Parado há três treinos</small>}
                </span>
                <span className="kg">
                  {br(now.kg)} kg
                  <Spark row={row} />
                </span>
              </button>
              {open === id && <Story row={row} />}
            </li>
          )
        })}
      </ul>
      {!all && rows.length > 6 && (
        <button type="button" className="outlined" onClick={() => setAll(true)}>
          Ver os {rows.length} exercícios
        </button>
      )}
    </section>
  )
}

/** Only the shape of the way up. The story has the numbers. */
function Spark({ row }: { row: Point[] }) {
  const kilos = row.slice(-8).map((point) => point.kg)
  const low = Math.min(...kilos)
  const high = Math.max(...kilos)
  if (high === low) return null
  return (
    <svg className="spark" viewBox="0 0 56 28" aria-hidden="true">
      <polyline points={kilos.map((kg, i) => `${3 + (i * 50) / (kilos.length - 1)},${25 - ((kg - low) * 22) / (high - low)}`).join(' ')} />
    </svg>
  )
}

/** The load of each workout. The numbers are also there as text, for who cannot see the line. */
function Story({ row }: { row: Point[] }) {
  const shown = row.slice(-12)
  return (
    <div className="chart">
      {shown.length > 1 && <Line points={shown} />}
      <table>
        <thead>
          <tr>
            <th scope="col">Dia</th>
            <th scope="col">Carga</th>
            <th scope="col">Repetições</th>
          </tr>
        </thead>
        <tbody>
          {shown.toReversed().map((p) => (
            <tr key={p.date}>
              <td>{short(p.date)}</td>
              <td>{br(p.kg)} kg</td>
              <td>{p.reps.join(', ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const WIDTH = 320
const HEIGHT = 120

/** Each point where its day is, so a month without training shows as a gap. */
function Line({ points }: { points: { date: string; kg: number }[] }) {
  const first = points[0]!
  const last = points.at(-1)!
  const top = Math.max(...points.map((p) => p.kg))
  const low = Math.min(...points.map((p) => p.kg))
  const time = (p: { date: string }) => Date.parse(p.date)
  const x = (p: { date: string }) => 12 + ((time(p) - time(first)) * (WIDTH - 24)) / (time(last) - time(first) || 1)
  const y = (kg: number) => (top === low ? HEIGHT / 2 : HEIGHT - 16 - ((kg - low) * (HEIGHT - 44)) / (top - low))
  return (
    <svg
      className="line-chart"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`De ${br(first.kg)} kg em ${short(first.date)} pra ${br(last.kg)} kg em ${short(last.date)}`}
    >
      <polyline points={points.map((p) => `${x(p)},${y(p.kg)}`).join(' ')} />
      {points.map((p) => (
        <circle key={p.date} cx={x(p)} cy={y(p.kg)} r={p === last ? 6 : 4} className={p === last ? 'last' : undefined}>
          <title>
            {short(p.date)}: {br(p.kg)} kg
          </title>
        </circle>
      ))}
      <text x={x(first)} y={y(first.kg) - 12}>
        {br(first.kg)} kg
      </text>
      <text x={x(last)} y={y(last.kg) - 12} textAnchor="end" className="last">
        {br(last.kg)} kg
      </text>
    </svg>
  )
}
