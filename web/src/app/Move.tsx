import { useState } from 'react'
import type { Exercise } from './data'
import { MOVES, frame } from './moves'

const STEPS = 10
// There and back, slower on the way in and out, with a short stop at each end.
const WAY = Array.from({ length: STEPS + 1 }, (_, i) => (1 - Math.cos((Math.PI * i) / STEPS)) / 2)
const LOOP = [0, 0, ...WAY, 1, 1, ...[...WAY].reverse(), 0]
const VIEWS = { front: 'Visto de frente', top: 'Visto de cima', lying: 'Visto do lado dos pés' }

/** The exercise moving, in a simple drawing. The steps below it say the rest. */
export function Move({ exercise }: { exercise: Exercise }) {
  const [still, setStill] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const move = MOVES[exercise.name]
  if (!move) return null
  const frames = LOOP.map((t) => frame(move, exercise.muscle, t))
  const end = frame(move, exercise.muscle, 1)
  // Who lies down takes less room than who stands with the arms up.
  const top = Math.min(...frames.flat().flatMap(({ d }) => [...d.matchAll(/[ML]\S+ ([-\d.]+)/g)].map((match) => Number(match[1])))) - 26
  return (
    <div className="move">
      <svg viewBox={`0 ${top} 240 ${182 - top}`} role="img" aria-label={`Desenho de como fazer: ${exercise.name}`}>
        {move.view !== 'top' && <path className="still" d="M20 177.5H220" />}
        {frames[0]!.map(({ is, d }, i) => {
          const values = frames.map((shapes) => shapes[i]!.d)
          return (
            <path key={i} className={is} d={d}>
              {!still && values.some((value) => value !== d) && (
                <animate attributeName="d" values={values.join(';')} dur="3.6s" repeatCount="indefinite" />
              )}
            </path>
          )
        })}
        {still && end.map(({ is, d }, i) => d !== frames[0]![i]!.d && <path key={i} className={`${is} later`} d={d} />)}
      </svg>
      <p>
        <span>{move.view ? VIEWS[move.view] : 'Visto de lado'}</span>
        <button type="button" className="link" onClick={() => setStill(!still)}>
          {still ? 'Ver em movimento' : 'Parar o desenho'}
        </button>
      </p>
    </div>
  )
}
