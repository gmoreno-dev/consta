import { useState } from 'react'
import { KINDS, br, letter, localDate, minutes, proteinDone, proteinTarget, shorten, toNumber, waterTarget, type Exercise, type Habit } from './data'
import { Choice, Sheet, type Notice } from './parts'
import { getStore, saveLog, saveWorkout, todayLog, update, useStore } from './store'
import { NotifyCard } from './Reminders'

const BOTTLE = 500
// Grams of protein in what people really eat: a 100 g fillet, 2 boiled eggs, a ladle of beans, a 200 ml glass.
// From TACO (Unicamp, 4th edition), rounded, and the usual label for whey.
const FOODS = [
  ['Frango ou carne', 30],
  ['2 ovos', 13],
  ['Feijão', 7],
  ['Leite', 6],
  ['Whey', 24],
] as const

type Props = { byId: Map<number, Exercise>; go: (to: string) => void; say: (notice?: Notice) => void }

export function Today({ byId, go, say }: Props) {
  const store = useStore()
  const { draft, settings } = store
  const [typing, setTyping] = useState(false)
  const { answers, days, cleared } = draft!
  const log = todayLog(store)
  const workout = store.workout?.date === localDate() ? store.workout : undefined
  const trained = !!workout?.finished
  const started = !!workout && !trained && Object.values(workout.done).flat().length > 0
  const next = store.next % days.length
  const day = started ? workout.day : next
  const list = days[day]!.exercises
  const locked = answers.health_alert && !cleared

  const target = { protein: proteinTarget(answers.weight_kg), water: waterTarget(answers.sex) }
  const plates = [
    { key: 'workout', label: 'Treino', missing: 'o treino', on: trained || !log.due },
    { key: 'protein', label: 'Proteína', missing: 'a proteína', on: proteinDone(log.protein_g, answers.weight_kg) },
    { key: 'water', label: 'Água', missing: 'a água', on: log.water_ml >= target.water },
    { key: 'sleep', label: 'Sono', missing: 'o sono', on: log.slept_enough === true },
  ].filter(({ key }) => !settings.hidden.includes(key as Habit))
  const left = plates.filter((plate) => !plate.on)
  const title =
    left.length === 0
      ? 'Barra fechada. Hoje consta tudo.'
      : left.length === 1
        ? `Falta só ${left[0]!.missing} pra fechar a barra`
        : `Faltam ${['', '', 'duas', 'três', 'quatro'][left.length]} anilhas pra fechar a barra`

  function start(short = false) {
    if (locked) return go('ficha')
    if (!started) {
      const chosen = short ? shorten(list, byId) : list
      update({
        workout: { date: localDate(), day, list: chosen, at: 0, done: {}, kg: {}, found: [], finished: false, restUntil: 0 },
      })
    }
    go('treino')
  }

  function eat(grams: number, text: string) {
    const before = log.protein_g
    saveLog({ protein_g: Math.min(before + grams, 1000) })
    say({ text, undo: () => saveLog({ protein_g: before }) })
  }

  return (
    <main className="today enter">
      <div className="today-top">
        <h1 tabIndex={-1} aria-live="polite">
          {title}
        </h1>
        <Bar plates={plates} />
        <section className="next">
          <p>{started ? 'Você parou no meio' : trained ? 'Hoje já consta. O próximo é' : log.due ? 'Seu treino de hoje' : 'Hoje é descanso. Se quiser adiantar'}</p>
          <h2>
            Treino {letter(day)}: {KINDS[days[day]!.kind]}
            {!trained && !started && <small>uns {minutes(list)} min</small>}
          </h2>
          {trained ? (
            <button type="button" className="button done" onClick={() => go('progresso')}>
              Ver suas cargas
            </button>
          ) : (
            <button type="button" className="button" onClick={() => start()}>
              {locked ? 'Ver o que falta' : started ? 'Continuar' : 'Começar'}
            </button>
          )}
          {!trained && !locked && !started && (
            <button type="button" className="quiet" onClick={() => start(true)}>
              Tô com pouco tempo: uns {minutes(shorten(list, byId))} min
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
        <NotifyCard say={say} />
      </div>

      <div className="habits">
        {!settings.hidden.includes('water') && (
          <section>
            <h3>
              Água
              <small aria-live="polite">
                {br(log.water_ml / 1000)} de {br(target.water / 1000)} litros
              </small>
            </h3>
            <div className="bottles">
              {Array.from({ length: target.water / BOTTLE }, (_, i) => {
                const full = (i + 1) * BOTTLE
                return (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={log.water_ml >= full}
                    aria-label={`${i + 1}ª garrafa de 500 ml`}
                    onClick={() => saveLog({ water_ml: log.water_ml === full ? full - BOTTLE : full })}
                  />
                )
              })}
            </div>
            <p>Um toque por garrafa de 500 ml.</p>
          </section>
        )}
        {!settings.hidden.includes('protein') && (
          <section>
            <h3>
              Proteína
              <small aria-live="polite">
                {log.protein_g} de {target.protein} g
              </small>
            </h3>
            <progress max={target.protein} value={Math.min(log.protein_g, target.protein)} aria-label="Proteína de hoje" />
            <div className="chips">
              {log.protein_g === 0 && log.protein_yesterday_g > 0 && (
                <button type="button" className="chip light" onClick={() => eat(log.protein_yesterday_g, `Copiei o dia de ontem: ${log.protein_yesterday_g} g.`)}>
                  Igual a ontem
                </button>
              )}
              {FOODS.map(([name, grams]) => (
                <button key={name} type="button" className="chip" onClick={() => eat(grams, `Mais ${grams} g de proteína.`)}>
                  {name} +{grams} g
                </button>
              ))}
              <button type="button" className="chip" onClick={() => setTyping(true)}>
                Digitar
              </button>
            </div>
          </section>
        )}
        {!settings.hidden.includes('sleep') && (
          <section className="sleep">
            <h3>Dormiu 7 horas ou mais?</h3>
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
      </div>

      {typing && (
        <Sheet title="Quanta proteína?" onClose={() => setTyping(false)}>
          <p>O número tá na embalagem, em gramas. Uma porção de carne do tamanho da sua mão tem uns 30.</p>
          <form
            className="numbers"
            onSubmit={(event) => {
              event.preventDefault()
              const grams = Math.round(toNumber(String(new FormData(event.currentTarget).get('grams'))))
              setTyping(false)
              if (grams > 0 && grams <= 500) eat(grams, `Mais ${grams} g de proteína.`)
            }}
          >
            <label>
              Gramas
              <input name="grams" inputMode="numeric" autoComplete="off" maxLength={3} autoFocus />
            </label>
            <button type="submit" className="button">
              Somar
            </button>
          </form>
        </Sheet>
      )}
    </main>
  )
}

const SHAPES: Record<string, { x: number; width: number; height: number; fill: string }> = {
  workout: { x: 248, width: 44, height: 200, fill: '#2ba57a' },
  protein: { x: 204, width: 40, height: 170, fill: '#fff' },
  water: { x: 164, width: 36, height: 140, fill: '#ffe14a' },
  sleep: { x: 126, width: 34, height: 112, fill: '#8cc2ae' },
}

/** One plate for each habit of the day. */
function Bar({ plates }: { plates: { key: string; label: string; on: boolean }[] }) {
  return (
    <svg className="bar" viewBox="60 0 330 220" aria-hidden="true">
      <g className="steel">
        <rect x="60" y="100" width="240" height="20" rx="4" />
        <rect x="290" y="104" width="110" height="12" />
        <rect x="294" y="84" width="12" height="52" rx="4" />
      </g>
      {plates.map(({ key, label, on }) => {
        const { x, width, height, fill } = SHAPES[key]!
        const box = { x, width, height, y: 110 - height / 2, rx: 7 }
        const text = (
          <text transform={`translate(${x + width / 2 + 5} 110) rotate(-90)`} textAnchor="middle" fontSize="16">
            {label}
          </text>
        )
        return (
          <g key={key}>
            <g className="empty">
              <rect {...box} x={x + 1} y={box.y + 1} width={width - 2} height={height - 2} />
              {text}
            </g>
            <g className={on ? 'plate on' : 'plate'}>
              <rect {...box} fill={fill} />
              {text}
            </g>
          </g>
        )
      })}
    </svg>
  )
}
