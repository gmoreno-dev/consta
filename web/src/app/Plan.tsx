import { useState } from 'react'
import { KINDS, letter, minutes, type Exercise } from './data'
import { savePlan, useStore } from './store'

type Props = { byId: Map<number, Exercise>; swap: (exercise: Exercise) => void; swapping?: number; go: (to: string) => void }

export function Plan({ byId, swap, swapping, go }: Props) {
  const { draft, next, account } = useStore()
  const [shown, setShown] = useState(account ? next % draft!.days.length : 0)
  const [open, setOpen] = useState<number>()
  const day = draft!.days[shown] ?? draft!.days[0]!
  const locked = draft!.answers.health_alert && !draft!.cleared

  return (
    <>
      <main className="enter">
        <h1 tabIndex={-1}>{account ? 'Sua ficha' : 'Sua ficha tá pronta.'}</h1>
        <p className="lead">
          {account
            ? 'Toca no exercício pra ver como faz e por que ele tá aqui.'
            : 'Não gostou de algum exercício, ou não tem na sua academia? Toca em trocar.'}
        </p>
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
        <div className="letters" role="group" aria-label="Treinos">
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
        <h2>
          Treino {letter(shown)}: {KINDS[day.kind]}
          <small>uns {minutes(day.exercises)} min</small>
        </h2>
        <ul className="exercises">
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
                    <b>{exercise.name}</b>
                    <small>
                      {item.sets} séries de {item.min_reps} a {item.max_reps}
                    </small>
                  </button>
                  <button type="button" className="outlined" aria-label={`Trocar ${exercise.name}`} onClick={() => swap(exercise)}>
                    {swapping === exercise.id ? 'Trocando...' : 'Trocar'}
                  </button>
                </div>
                {open === exercise.id && <About exercise={exercise} />}
              </li>
            )
          })}
        </ul>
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

/** How to do it, why it is in the plan and the study behind it. */
export function About({ exercise }: { exercise: Exercise }) {
  return (
    <div className="about">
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
    </div>
  )
}
