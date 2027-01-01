import { useState } from 'react'
import { Body, Close, OneSide } from './Body'
import { KINDS, MUSCLES, join, letter, minutes, paintOf, setsByMuscle, type Answers, type Exercise, type Muscle, type PlanExercise } from './data'
import { Move } from './Move'
import { PlanNews } from './News'
import { Sheet, type Notice } from './parts'
import { savePlan, useStore } from './store'
import { Studies } from './why'

type Props = {
  byId: Map<number, Exercise>
  swap: (exercise: Exercise) => void
  swapping?: number
  go: (to: string) => void
  say: (notice?: Notice) => void
}

export function Plan({ byId, swap, swapping, go, say }: Props) {
  const { draft, next, account, settings } = useStore()
  const [shown, setShown] = useState(account ? next % draft!.days.length : 0)
  const [open, setOpen] = useState<number>()
  const day = draft!.days[shown] ?? draft!.days[0]!
  const locked = draft!.answers.health_alert && !draft!.cleared

  return (
    <>
      <main className="plan enter">
        <div>
          <h1 tabIndex={-1}>{account ? 'Sua ficha' : 'Sua ficha tá pronta.'}</h1>
          <p className="lead">
            {account
              ? 'Toca no exercício pra ver como faz, por que ele tá aqui e de onde saiu cada número.'
              : 'Não gostou de algum exercício, ou não tem na sua academia? Toca em trocar.'}
          </p>
          {account && <PlanNews say={say} />}
          {locked && (
            <div className="paper-box">
              <p>
                <b>Fala com um médico antes de começar.</b> Pelo que você marcou, o treino só abre depois disso.
              </p>
              <button type="button" className="dark" onClick={() => savePlan({ ...draft!, cleared: true })}>
                Já fui liberado por um médico
              </button>
            </div>
          )}
          <div className="letters rack" role="group" aria-label="Treinos">
            {draft!.days.map((d, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={i === shown}
                aria-label={`Treino ${letter(i)}, ${KINDS[d.kind]}`}
                onClick={() => {
                  setShown(i)
                  setOpen(undefined)
                }}
              >
                {letter(i)}
              </button>
            ))}
          </div>
          <section className="tint green workout">
            <OneSide paint={paintOf(setsByMuscle([day], byId))} />
            <h2>
              Treino&nbsp;{letter(shown)}: {KINDS[day.kind]}
              <small>
                {day.exercises.length} exercícios, uns {minutes(day.exercises, settings.rest_seconds)} min
              </small>
            </h2>
            <ul key={shown} className="exercises arriving">
              {day.exercises.map((item) => {
                const exercise = byId.get(item.exercise_id)!
                return (
                  <li key={exercise.id}>
                    <div>
                      <button
                        type="button"
                        className="exercise"
                        aria-expanded={open === exercise.id}
                        onClick={() => setOpen(open === exercise.id ? undefined : exercise.id)}
                      >
                        <Close muscle={exercise.muscle} />
                        <span>
                          <b>{exercise.name}</b>
                          <small>
                            {item.sets} séries de {item.min_reps} a {item.max_reps}
                          </small>
                        </span>
                      </button>
                      <button type="button" className="outlined" aria-label={`Trocar ${exercise.name}`} onClick={() => swap(exercise)}>
                        {swapping === exercise.id ? 'Trocando...' : 'Trocar'}
                      </button>
                    </div>
                    {open === exercise.id && <About exercise={exercise} item={item} byId={byId} />}
                  </li>
                )
              })}
            </ul>
          </section>
        </div>
        <Week byId={byId} today={setsByMuscle([day], byId)} name={letter(shown)} />
      </main>
      {!account && (
        <footer className="stuck">
          <a className="button" href="/cadastro">
            Salvar minha ficha
          </a>
          <button type="button" className="quiet" onClick={() => go('pergunta-1')}>
            Mudar as respostas
          </button>
        </footer>
      )}
    </>
  )
}

/** Every set of the week, by muscle. The drawing paints what the workout on the screen trains. */
function Week({ byId, today, name }: { byId: Map<number, Exercise>; today: Partial<Record<Muscle, number>>; name: string }) {
  const { draft } = useStore()
  const [asked, setAsked] = useState<Muscle>()
  const week = setsByMuscle(draft!.days, byId)
  return (
    <section className="tint pale muscles">
      <h2>Sua semana por músculo</h2>
      <p>Pintado, o que o treino {name} trabalha. Toca num músculo pra ver o motivo do número.</p>
      <div>
        <Body paint={paintOf(today)} />
        <ul>
          {(Object.keys(MUSCLES) as Muscle[])
            .filter((muscle) => week[muscle])
            .map((muscle) => (
              <li key={muscle}>
                <button type="button" onClick={() => setAsked(muscle)}>
                  <span className={today[muscle] ? 'trained' : undefined}>{MUSCLES[muscle]}</span>
                  <b>{week[muscle]} séries</b>
                  <progress max={20} value={week[muscle]} aria-hidden="true" />
                </button>
              </li>
            ))}
        </ul>
      </div>
      {asked && (
        <Sheet title={`Por que ${week[asked]} séries de ${MUSCLES[asked].toLowerCase()}?`} onClose={() => setAsked(undefined)}>
          <p>{whySets(asked, week[asked]!, draft!.answers)}</p>
          <Studies topics={['sets', 'frequency', ...(asked === 'biceps' || asked === 'triceps' ? ['indirect'] : []), 'one_day']} />
        </Sheet>
      )}
    </section>
  )
}

const SMALL: Muscle[] = ['biceps', 'triceps', 'calves']

/** The same rules of the server's engine, in words. */
function whySets(muscle: Muscle, sets: number, { goal, level, focus }: Answers) {
  const small = SMALL.includes(muscle)
  const full = goal === 'muscle' && level !== 'new'
  const extra = focus.includes(muscle) ? (muscle === 'calves' ? 6 : 4) : 0
  const base = small ? (full ? 6 : 4) : full ? 10 : 6
  const reasons = []
  if (small) reasons.push(`Panturrilha, bíceps e tríceps partem de ${base} séries, porque são músculos menores.`)
  if (muscle === 'biceps') reasons.push('E cada série de costas já conta meia pro bíceps.')
  if (muscle === 'triceps') reasons.push('E cada série de peito já conta meia pro tríceps.')
  if (!small && full) {
    reasons.push(
      sets >= 10
        ? 'O mínimo indicado pra ganhar músculo é 10 por semana. Perto de 18, cada série a mais já rende bem menos.'
        : 'Com poucos dias não cabem 10 séries de tudo sem o treino passar de uma hora.',
    )
  }
  if (!small && !full) {
    reasons.push(
      level === 'new'
        ? 'Quem nunca treinou começa com umas 6 séries por músculo grande. Esse 6 é escolha nossa.'
        : 'Pro seu objetivo a ficha parte de 6 séries. Esse 6 é escolha nossa: as 10 do estudo são pra quem quer ganhar músculo.',
    )
  }
  if (extra) reasons.push(`Como você escolheu essa parte como foco, ela ganha mais ${extra}.`)
  if (sets > base + extra) reasons.push('Ela ainda recebeu séries a mais, pra nenhum dia ficar curto demais.')
  return reasons.join(' ')
}

/** How to do it, why it is in the plan and the study behind each number. */
export function About({ exercise, item, byId }: { exercise: Exercise; item: PlanExercise; byId: Map<number, Exercise> }) {
  const { draft } = useStore()
  const days = draft!.days
  const total = setsByMuscle(days, byId)[exercise.muscle]
  const where = days.flatMap((day, i) => (day.exercises.some((e) => byId.get(e.exercise_id)!.muscle === exercise.muscle) ? [letter(i)] : []))
  const heavy = draft!.answers.goal === 'strength' && exercise.compound
  return (
    <div className="about">
      <Move exercise={exercise} />
      <ol>
        {exercise.how.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <p>
        <b>Por que ele?</b> {exercise.why}{' '}
        {exercise.source_url && (
          <a href={exercise.source_url} target="_blank" rel="noreferrer">
            {exercise.source}
          </a>
        )}
      </p>
      {total && (
        <p>
          <b>Por que {item.sets} séries?</b> Somando {where.length > 1 ? `os treinos ${join(where)}` : 'a semana'}, dá {total} séries de{' '}
          {MUSCLES[exercise.muscle].toLowerCase()}. <Study topic="sets" />
        </p>
      )}
      <p>
        <b>
          Por que de {item.min_reps} a {item.max_reps}?
        </b>{' '}
        {heavy
          ? 'Pra ganhar força, a carga é alta e as repetições são poucas. '
          : exercise.compound
            ? 'É a faixa mais prática pra ganhar músculo. '
            : 'Em exercício que mexe uma articulação só, a gente usa menos peso e mais repetições. É escolha nossa. '}
        {(heavy || exercise.compound) && <Study topic={heavy ? 'sets' : 'reps'} />}
      </p>
    </div>
  )
}

function Study({ topic }: { topic: string }) {
  const study = useStore().catalog?.sources[topic]
  return (
    study && (
      <a href={study.url} target="_blank" rel="noreferrer">
        {study.source}
      </a>
    )
  )
}
