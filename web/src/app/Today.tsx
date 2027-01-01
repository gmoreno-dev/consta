import { useState } from 'react'
import { OneSide } from './Body'
import {
  CARDIO_TARGET,
  KINDS,
  br,
  letter,
  localDate,
  longDate,
  minutes,
  paintOf,
  proteinDone,
  proteinTarget,
  sentence,
  setsByMuscle,
  shorten,
  toNumber,
  waterTarget,
  type Exercise,
  type Habit,
} from './data'
import { DayBar } from './DayBar'
import { DayLine } from './Meals'
import { InstallCard, PlanNews } from './News'
import { Choice, type Notice } from './parts'
import { NotifyCard } from './Reminders'
import { getStore, saveLog, saveWorkout, todayLog, update, useStore, type Store } from './store'
import { Why } from './why'

const BOTTLE = 500
const BOTTLE_SHAPE = 'M15 14H29V20C29 25 41 27 41 37V72Q41 82 31 82H13Q3 82 3 72V37C3 27 15 25 15 20Z'
type Props = { byId: Map<number, Exercise>; go: (to: string) => void; say: (notice?: Notice) => void }

/** What the day asks for, and what is already done. */
export function dayPlates(store: Store) {
  const { draft, settings, workout } = store
  const { answers } = draft!
  const log = todayLog(store)
  const trained = workout?.date === localDate() && workout.finished
  const water = waterTarget(answers.sex)
  const day = workout?.date === localDate() ? workout.day : store.next % draft!.days.length
  return [
    { key: 'workout', big: letter(day), small: trained || log.due ? 'treino de hoje' : 'descanso', missing: 'o treino', on: trained || !log.due },
    {
      key: 'protein',
      big: `${proteinTarget(answers.weight_kg)} g`,
      small: 'proteína',
      missing: 'a proteína',
      on: proteinDone(log.protein_g, answers.weight_kg),
    },
    { key: 'water', big: `${br(water / 1000)} L`, small: 'água', missing: 'a água', on: log.water_ml >= water },
    { key: 'sleep', big: '7 h', small: 'sono', missing: 'o sono', on: log.slept_enough === true },
  ].filter(({ key }) => !settings.hidden.includes(key as Habit))
}

export function Today({ byId, go, say }: Props) {
  const store = useStore()
  const { draft, settings } = store
  const { answers, days, cleared } = draft!
  const log = todayLog(store)
  const workout = store.workout?.date === localDate() ? store.workout : undefined
  const trained = !!workout?.finished
  const started = !!workout && !trained && Object.values(workout.done).flat().length > 0
  const cardio = settings.cardio ?? answers.goal === 'health'
  const next = store.next % days.length
  const day = started ? workout.day : next
  const list = days[day]!.exercises
  const short = shorten(list, byId)
  const locked = answers.health_alert && !cleared

  const water = waterTarget(answers.sex)
  const plates = dayPlates(store)
  const left = plates.filter((plate) => !plate.on)
  const title =
    left.length === 0
      ? 'Barra fechada. Hoje consta tudo.'
      : left.length === 1
        ? `Falta só ${left[0]!.missing} pra fechar a barra`
        : `Faltam ${['', '', 'duas', 'três', 'quatro'][left.length]} anilhas pra fechar a barra`

  function start(chosen = list) {
    if (locked) return go('ficha')
    if (!started) {
      update({
        workout: { date: localDate(), day, list: chosen, at: 0, done: {}, kg: {}, found: [], finished: false, restUntil: 0 },
      })
    }
    go('treino')
  }

  return (
    <main className="today enter">
      <div className="hero">
        <p className="date">{sentence(longDate(localDate()))}</p>
        <h1 tabIndex={-1} aria-live="polite">
          {title}
        </h1>
        <DayBar plates={plates} lift={left.length === 0} />
      </div>
      <div className="today-next">
        <section className={`next tint green ${trained ? 'over' : ''}`}>
          <OneSide paint={paintOf(setsByMuscle([days[day]!], byId))} />
          <p>
            {started
              ? 'Você parou no meio'
              : trained
                ? 'Hoje já consta. O próximo é'
                : log.due
                  ? 'Seu treino de hoje'
                  : 'Hoje é descanso. Se quiser adiantar'}
          </p>
          <h2>
            Treino&nbsp;{letter(day)}: {KINDS[days[day]!.kind]}
            <small>
              {list.length} exercícios{!trained && !started && `, uns ${minutes(list, settings.rest_seconds)} min`}
            </small>
          </h2>
          <ul className="preview">
            {list.slice(0, 6).map(({ exercise_id, sets, min_reps, max_reps }) => (
              <li key={exercise_id}>
                <b>{byId.get(exercise_id)!.name}</b> {sets} x {min_reps} a {max_reps}
              </li>
            ))}
          </ul>
          {trained ? (
            <button type="button" className="button done" onClick={() => go('progresso')}>
              Ver suas cargas
            </button>
          ) : (
            <button type="button" className="button" onClick={() => start()}>
              {locked ? 'Ver o que falta' : started ? 'Continuar' : 'Começar'}
            </button>
          )}
          {!trained && !locked && !started && short.length < list.length && (
            <button type="button" className="quiet" onClick={() => start(short)}>
              Tô com pouco tempo: uns {minutes(short, settings.rest_seconds)} min
            </button>
          )}
          {started && (
            <button
              type="button"
              className="quiet"
              onClick={() => {
                saveWorkout({ ...getStore().workout!, finished: true }, { next: (day + 1) % days.length })
                go('fim')
              }}
            >
              Encerrar por hoje
            </button>
          )}
        </section>
        <PlanNews say={say} />
        <NotifyCard say={say} />
        <InstallCard />
      </div>

      {!settings.hidden.includes('protein') && (
        <DayLine go={go} say={say} day={trained ? workout.day : day} trained={trained} onStart={() => start()} />
      )}
      <div className="habits">
        {!settings.hidden.includes('water') && (
          <section className="tint yellow">
            <h3>
              Água
              <small aria-live="polite">
                <b>{br(log.water_ml / 1000)}</b> de{' '}
                <Why
                  question={`Por que ${br(water / 1000)} litros?`}
                  answer="É a quantidade adequada pra um adulto num dia comum. Com muito calor ou treino longo, bebe mais."
                  topics={['water']}
                >
                  {br(water / 1000)} litros
                </Why>
              </small>
            </h3>
            <div className="bottles">
              {Array.from({ length: water / BOTTLE }, (_, i) => {
                const full = (i + 1) * BOTTLE
                return (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={log.water_ml >= full}
                    aria-label={`${i + 1}ª garrafa de 500 ml`}
                    onClick={() => saveLog({ water_ml: log.water_ml === full ? full - BOTTLE : full })}
                  >
                    <svg viewBox="0 0 44 84" aria-hidden="true">
                      <path className="glass" d={BOTTLE_SHAPE} />
                      <path className="water" d={BOTTLE_SHAPE} />
                      <rect x="13" y="2" width="18" height="9" rx="3" />
                    </svg>
                  </button>
                )
              })}
            </div>
            <p>Um toque por garrafa de 500 ml.</p>
          </section>
        )}
        {!settings.hidden.includes('sleep') && (
          <section className="tint sage sleep">
            <h3>
              <span>
                Dormiu{' '}
                <Why
                  question="Por que 7 horas?"
                  answer={answers.age > 60 ? 'O estudo vai até os 60 anos. Depois disso, as 7 horas valem como referência.' : undefined}
                  topics={['sleep']}
                >
                  7 horas
                </Why>{' '}
                ou mais?
              </span>
            </h3>
            <div className="row">
              <Choice on={log.slept_enough === true} onClick={() => saveLog({ slept_enough: true })}>
                Sim
              </Choice>
              <Choice on={log.slept_enough === false} onClick={() => saveLog({ slept_enough: false })}>
                Não
              </Choice>
            </div>
          </section>
        )}
        {cardio && <Cardio say={say} />}
      </div>
    </main>
  )
}

/** Minutes of the last 7 days. Hard ones count twice, as in the guideline. */
function Cardio({ say }: { say: Props['say'] }) {
  const log = todayLog(useStore())
  const [hard, setHard] = useState(false)
  const [typing, setTyping] = useState(false)
  const week = log.cardio_before + log.cardio_min

  function add(minutes: number) {
    const before = log.cardio_min
    const count = hard ? minutes * 2 : minutes
    saveLog({ cardio_min: Math.min(before + count, 1440) })
    setTyping(false)
    say({ text: `Mais ${count} minutos de cardio.`, undo: () => saveLog({ cardio_min: before }) })
  }

  return (
    <section className="tint dark">
      <h3>
        Cardio
        <small aria-live="polite">
          <b>{week}</b> de{' '}
          <Why
            question={`Por que ${CARDIO_TARGET} minutos?`}
            answer="A conta é dos últimos 7 dias. Moderado é quando dá pra conversar, mas não pra cantar. Se for no mesmo dia da musculação, faz o peso primeiro."
            topics={['cardio', 'cardio_and_weights']}
          >
            {CARDIO_TARGET} minutos
          </Why>
        </small>
      </h3>
      <progress max={CARDIO_TARGET} value={Math.min(week, CARDIO_TARGET)} aria-label="Cardio dos últimos 7 dias" />
      <div className="chips">
        {[10, 20, 30].map((minutes) => (
          <button key={minutes} type="button" className="chip" onClick={() => add(minutes)}>
            +{minutes} min
          </button>
        ))}
        <button type="button" className="chip" aria-expanded={typing} onClick={() => setTyping(!typing)}>
          Outro
        </button>
      </div>
      {typing && (
        <form
          className="numbers"
          onSubmit={(event) => {
            event.preventDefault()
            const minutes = Math.round(toNumber(String(new FormData(event.currentTarget).get('minutes'))))
            if (minutes > 0 && minutes <= 600) add(minutes)
          }}
        >
          <label>
            Minutos
            <input name="minutes" inputMode="numeric" autoComplete="off" maxLength={3} autoFocus />
          </label>
          <button type="submit" className="button">
            Somar
          </button>
        </form>
      )}
      <label className="switch">
        <span>Foi puxado, nem dava pra conversar (vale o dobro)</span>
        <input type="checkbox" role="switch" checked={hard} onChange={(event) => setHard(event.target.checked)} />
      </label>
    </section>
  )
}
