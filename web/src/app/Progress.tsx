import { useEffect, useState } from 'react'
import { api, type ApiError } from '../api'
import { br, type Exercise } from './data'
import { useStore } from './store'

type Point = { exercise_id: number; date: string; kg: number; reps: number[] }
const day = (date: string) => new Date(`${date}T12:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '')

export function Progress({ byId }: { byId: Map<number, Exercise> }) {
  const { workout } = useStore()
  const [points, setPoints] = useState<Point[]>()
  const [problem, setProblem] = useState('')
  const [open, setOpen] = useState<number>()
  useEffect(() => {
    api<Point[]>('GET', '/progress')
      .then(setPoints)
      .catch((error: ApiError) => setProblem(error.status ? error.message : 'Seu histórico aparece quando a internet voltar.'))
  }, [workout?.finished])

  const groups = new Map<number, Point[]>()
  for (const point of points ?? []) groups.set(point.exercise_id, [...(groups.get(point.exercise_id) ?? []), point])
  const rows = [...groups.values()].sort((a, b) => b.at(-1)!.date.localeCompare(a.at(-1)!.date))
  const workouts = new Set(points?.map((p) => p.date)).size
  const grown = rows.filter((row) => row.at(-1)!.kg > row[0]!.kg).length

  return (
    <main className="progress enter">
      <h1 tabIndex={-1}>
        {rows.length === 0 ? 'Aqui aparecem suas cargas' : grown === 0 ? 'Suas cargas' : `${grown} ${grown === 1 ? 'exercício ficou mais pesado' : 'exercícios ficaram mais pesados'}`}
      </h1>
      <p className="lead">
        {problem ||
          (!points
            ? 'Buscando seu histórico...'
            : rows.length === 0
              ? 'Faz o primeiro treino e elas entram sozinhas.'
              : `${workouts} ${workouts === 1 ? 'treino anotado' : 'treinos anotados'} no último ano. Toca num exercício pra ver a história dele.`)}
      </p>
      <ul className="exercises">
        {rows.map((row) => {
          const id = row[0]!.exercise_id
          const last = row.at(-1)!
          const more = last.kg - row[0]!.kg
          return (
            <li key={id}>
              <button type="button" className="exercise history" aria-expanded={open === id} onClick={() => setOpen(open === id ? undefined : id)}>
                <span>
                  <b>{byId.get(id)?.name}</b>
                  <small>
                    {last.reps.join(', ')} repetições{more > 0 && `, ${br(more)} kg a mais que no começo`}
                  </small>
                </span>
                <span className="kg">{br(last.kg)} kg</span>
              </button>
              {open === id && <History row={row} />}
            </li>
          )
        })}
      </ul>
    </main>
  )
}

const WIDTH = 320
const HEIGHT = 120

/** The load of each workout. The numbers are also there as text, for who cannot see the line. */
function History({ row }: { row: Point[] }) {
  const shown = row.slice(-12)
  const top = Math.max(...shown.map((p) => p.kg))
  const low = Math.min(...shown.map((p) => p.kg))
  const x = (i: number) => 12 + (shown.length === 1 ? 0 : (i * (WIDTH - 24)) / (shown.length - 1))
  const y = (kg: number) => (top === low ? HEIGHT / 2 : HEIGHT - 16 - ((kg - low) * (HEIGHT - 44)) / (top - low))
  return (
    <div className="chart">
      {shown.length > 1 && (
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
          <polyline points={shown.map((p, i) => `${x(i)},${y(p.kg)}`).join(' ')} />
          {shown.map((p, i) => (
            <circle key={p.date} cx={x(i)} cy={y(p.kg)} r={i === shown.length - 1 ? 6 : 4} className={i === shown.length - 1 ? 'last' : undefined} />
          ))}
          <text x={x(0)} y={y(shown[0]!.kg) - 12}>
            {br(shown[0]!.kg)} kg
          </text>
          <text x={x(shown.length - 1)} y={y(shown.at(-1)!.kg) - 12} textAnchor="end" className="last">
            {br(shown.at(-1)!.kg)} kg
          </text>
        </svg>
      )}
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
              <td>{day(p.date)}</td>
              <td>{br(p.kg)} kg</td>
              <td>{p.reps.join(', ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
