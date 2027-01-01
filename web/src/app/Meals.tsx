import { useState, type ReactNode } from 'react'
import type { ApiError } from '../api'
import { KINDS, SLOTS, br, letter, localDate, partText, proteinTarget, sentence, toNumber, total, usual, weekday, type Meal, type Slot } from './data'
import { Dish } from './Dish'
import { Sheet, type Notice } from './parts'
import { askMenu, getStore, saveFood, saveLog, todayLog, useStore } from './store'
import { Studies, Why } from './why'

// Grams of protein in what people really eat: a 100 g fillet, 2 boiled eggs, a ladle of beans, a 200 ml glass.
// From TACO (Unicamp, 4th edition), rounded, and the usual label for whey.
const EXTRAS = [
  ['Frango ou carne', 30],
  ['2 ovos', 13],
  ['Feijão', 7],
  ['Leite', 6],
  ['Whey', 24],
] as const

/** What goes at each time of this day. 0 is Monday. */
export function useDay(day: number) {
  const { menu, account } = useStore()
  return Object.entries((account!.food_open && menu?.days[day]) || {}).map(([slot, n]) => ({
    slot: slot as Slot,
    n,
    meal: menu!.options[slot as Slot]![n]!,
  }))
}

function eat(grams: number, text: string, say: Props['say']) {
  const before = todayLog(getStore()).protein_g
  saveLog({ protein_g: Math.min(before + grams, 1000) })
  say({ text, undo: () => saveLog({ protein_g: before }) })
}

/** Marks a meal as done, or takes it back. */
function mark(slot: Slot, grams: number | undefined) {
  const { protein_g, eaten } = todayLog(getStore())
  const { [slot]: before = 0, ...rest } = eaten
  saveLog({
    protein_g: Math.min(Math.max(0, protein_g - before + (grams ?? 0)), 1000),
    eaten: grams === undefined ? rest : { ...rest, [slot]: grams },
  })
}

/** The meals of a day, one under the other. `today`: they can be marked. */
export function MealRow({ slot, meal, today, onOpen }: { slot: Slot; meal: Meal; today: boolean; onOpen: () => void }) {
  const store = useStore()
  const { kcal, protein } = total(meal, store.catalog!.foods)
  const eaten = today ? todayLog(store).eaten[slot] : undefined
  return (
    <>
      <button type="button" className="what" onClick={onOpen}>
        <Dish meals={[meal]} foods={store.catalog!.foods} />
        <span>
          {SLOTS[slot]}
          <b>{meal.name}</b>
          <small>
            {!store.food!.hide_kcal && `${br(kcal)} kcal e `}
            {eaten ?? protein} g de proteína
          </small>
        </span>
      </button>
      {today && (
        <button
          type="button"
          className="check"
          aria-pressed={eaten !== undefined}
          aria-label={`Comi: ${SLOTS[slot].toLowerCase()}`}
          onClick={() => mark(slot, eaten === undefined ? protein : undefined)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12.5 10 17.5 19 7" />
          </svg>
          Comi
        </button>
      )}
    </>
  )
}

type Props = { go: (to: string) => void; say: (notice?: Notice) => void; day: number; trained: boolean; onStart: () => void }

/** The day in order: what to eat, when to train and when to stop. */
export function DayLine({ go, say, day, trained, onStart }: Props) {
  const store = useStore()
  const { draft, settings, account } = store
  const menu = account!.food_open ? store.menu : undefined
  const log = todayLog(store)
  const [open, setOpen] = useState<Slot>()
  const [typing, setTyping] = useState(false)
  const target = proteinTarget(draft!.answers.weight_kg)
  const kilos = br(draft!.answers.weight_kg)
  const { hours, remind_hour } = settings
  const today = weekday(localDate())

  const rows: { hour: number; key: string; row: ReactNode }[] = useDay(today).map(({ slot, meal }) => ({
    hour: hours[slot],
    key: slot,
    row: <MealRow slot={slot} meal={meal} today onOpen={() => setOpen(slot)} />,
  }))
  if (remind_hour !== null && (log.due || trained)) {
    rows.push({
      hour: remind_hour,
      key: 'workout',
      row: (
        <>
          <button type="button" className="what" onClick={trained ? () => go('progresso') : onStart}>
            <span className="disc">{letter(day)}</span>
            <span>
              Treino {letter(day)}
              <b>{sentence(KINDS[draft!.days[day]!.kind])}</b>
            </span>
          </button>
          {trained && <span className="check on">Feito</span>}
        </>
      ),
    })
  }
  if (menu && !settings.hidden.includes('sleep')) {
    rows.push({
      hour: hours.sleep,
      key: 'sleep',
      row: (
        <div className="what">
          <span className="disc">7 h</span>
          <span>
            Dormir
            <b>Hora de ir desligando</b>
          </span>
        </div>
      ),
    })
  }
  rows.sort((a, b) => a.hour - b.hour)
  const hour = new Date().getHours()
  const upNext = rows.find((row) => row.hour >= hour && log.eaten[row.key as Slot] === undefined)?.key

  return (
    <section className="tint pale my-day">
      <h3>
        {rows.length ? 'Seu dia' : 'Proteína'}
        <small aria-live="polite">
          <b>{log.protein_g}</b> de{' '}
          <Why
            question={`Por que ${target} g de proteína?`}
            answer={`São 1,6 g por quilo, e você pesa ${kilos} kg. No app, o dia já conta a partir de 1,4 g por quilo, e esse 1,4 é escolha nossa.`}
            topics={['protein', 'meals']}
          >
            {target} g
          </Why>
        </small>
      </h3>
      <progress max={target} value={Math.min(log.protein_g, target)} aria-label="Proteína de hoje" />
      {rows.length > 0 && (
        <ol className="day-line">
          {rows.map(({ hour, key, row }) => (
            <li key={key} className={key === upNext ? `${key} up-next` : key}>
              <span className="hour">{hour}h</span>
              {row}
            </li>
          ))}
        </ol>
      )}
      {!menu && account!.food_open && (
        <div className="invite">
          <h4>O que você vai comer hoje?</h4>
          <p>Marca o que você come de boa, e o app monta a semana só com isso.</p>
          <button type="button" className="dark" onClick={() => go('comida-1')}>
            Montar minha comida
          </button>
        </div>
      )}
      <h4>{menu ? 'Comeu outra coisa?' : 'O que você comeu?'}</h4>
      <div className="chips">
        {log.protein_g === 0 && log.protein_yesterday_g > 0 && (
          <button
            type="button"
            className="chip light"
            onClick={() => eat(log.protein_yesterday_g, `Copiei o dia de ontem: ${log.protein_yesterday_g} g.`, say)}
          >
            Igual a ontem
          </button>
        )}
        {EXTRAS.map(([name, grams]) => (
          <button key={name} type="button" className="chip" onClick={() => eat(grams, `Mais ${grams} g de proteína.`, say)}>
            {name} +{grams} g
          </button>
        ))}
        <button type="button" className="chip" onClick={() => setTyping(true)}>
          Digitar
        </button>
      </div>
      {open && <MealSheet day={today} slot={open} onClose={() => setOpen(undefined)} say={say} />}
      {typing && (
        <Sheet title="Quanta proteína?" onClose={() => setTyping(false)}>
          <p>O número tá na embalagem, em gramas. Uma porção de carne do tamanho da sua mão tem uns 30.</p>
          <form
            className="numbers"
            onSubmit={(event) => {
              event.preventDefault()
              const grams = Math.round(toNumber(String(new FormData(event.currentTarget).get('grams'))))
              setTyping(false)
              if (grams > 0 && grams <= 500) eat(grams, `Mais ${grams} g de proteína.`, say)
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
    </section>
  )
}

/** One meal of one day: how much of each thing, another one in its place, and what never shows up again. */
export function MealSheet({ day, slot, onClose, say }: { day: number; slot: Slot; onClose: () => void; say: Props['say'] }) {
  const store = useStore()
  const { foods } = store.catalog!
  const food = store.food!
  const menu = store.menu!
  const [choosing, setChoosing] = useState(false)
  const [gone, setGone] = useState<{ id: string; undo: () => void }>() // said here, because a message of the page would stay under the sheet
  const options = menu.options[slot]!
  const n = menu.days[day]![slot]!
  const meal = options[n]!
  const { kcal, protein } = total(meal, foods)
  const today = day === weekday(localDate())
  const done = today && todayLog(store).eaten[slot] !== undefined
  const loved = food.loved.includes(meal.key)

  function pick(index: number, meals = options) {
    saveFood(food, { ...menu, options: { ...menu.options, [slot]: meals }, days: menu.days.map((d, i) => (i === day ? { ...d, [slot]: index } : d)) })
    if (done) mark(slot, total(meals[index]!, foods).protein) // already eaten: the day follows the new number
    setChoosing(false)
    setGone(undefined)
  }

  function another() {
    const after = [...options.keys()].map((i) => (n + 1 + i) % options.length).filter((i) => i !== n)
    pick(after.find((i) => options[i]!.main !== meal.main) ?? after[0] ?? n)
  }

  function portions(id: string, count: number) {
    const parts = count ? meal.parts.map((part) => (part.food === id ? { ...part, n: count } : part)) : meal.parts.filter((part) => part.food !== id)
    pick(
      n,
      options.map((option) => (option === meal ? { ...meal, parts } : option)),
    )
    if (!count) setGone({ id, undo: () => pick(n, options) })
  }

  async function never(id: string) {
    onClose()
    const { food, menu } = getStore()
    const likes = (food!.likes ?? usual(foods, food!.avoid)).filter((other) => other !== id)
    try {
      const next = { ...food!, likes }
      saveFood(next, await askMenu(next, menu!.turn))
      say({ text: `Pronto, a semana se refez sem ${foods[id]!.name}.`, undo: () => saveFood(food!, menu!) })
    } catch (error) {
      say({ text: (error as ApiError).message })
    }
  }

  if (choosing) {
    return (
      <Sheet key="choose" title={`${SLOTS[slot]}: o que você quer?`} onClose={onClose}>
        <div className="stack">
          {options.map((option, i) => {
            const sum = total(option, foods)
            return (
              <button key={option.key} type="button" aria-pressed={i === n} onClick={() => pick(i)}>
                <Dish meals={[option]} foods={foods} />
                <span>
                  <b>{option.name}</b>
                  <small>
                    {!food.hide_kcal && `${br(sum.kcal)} kcal e `}
                    {sum.protein} g de proteína
                  </small>
                </span>
              </button>
            )
          })}
        </div>
      </Sheet>
    )
  }
  return (
    <Sheet title={SLOTS[slot]} onClose={onClose}>
      <Dish meals={[meal]} foods={foods} />
      <p className="meal-name">{meal.name}</p>
      <p aria-live="polite">
        {!food.hide_kcal && `${br(kcal)} kcal e `}
        {protein} g de proteína
      </p>
      <ul className="parts">
        {meal.parts.map((part) => {
          const { name, most, step, grams } = foods[part.food]!
          return (
            <li key={part.food}>
              <button
                type="button"
                aria-label={`Menos ${name}`}
                disabled={meal.parts.length === 1 && part.n <= step}
                onClick={() => portions(part.food, part.n - step)}
              >
                −
              </button>
              <span>
                {partText(part, foods)}
                <small>{name.startsWith('leite') ? `${part.n * grams} ml` : `${part.n * grams} g`}</small>
              </span>
              <button type="button" aria-label={`Mais ${name}`} disabled={part.n + step > most} onClick={() => portions(part.food, part.n + step)}>
                +
              </button>
            </li>
          )
        })}
      </ul>
      <div role="status">
        {gone && (
          <div className="gone">
            <p>Tirei {foods[gone.id]!.name} dessa refeição.</p>
            <button type="button" className="outlined" onClick={gone.undo}>
              Desfazer
            </button>
            <button type="button" className="outlined" onClick={() => void never(gone.id)}>
              Nunca mais quero {foods[gone.id]!.name}
            </button>
          </div>
        )}
      </div>
      {today && (
        <button
          type="button"
          className="button"
          onClick={() => {
            mark(slot, done ? undefined : protein)
            onClose()
          }}
        >
          {done ? 'Desmarcar' : 'Comi'}
        </button>
      )}
      <div className="pairs">
        <button type="button" className="outlined" onClick={another} disabled={options.length < 2}>
          Não quero essa
        </button>
        <button type="button" className="outlined" onClick={() => setChoosing(true)} disabled={options.length < 2}>
          Deixa eu escolher
        </button>
      </div>
      <label className="switch">
        <span>Adoro, quero ver mais vezes</span>
        <input
          type="checkbox"
          role="switch"
          checked={loved}
          onChange={() => {
            const others = food.loved.filter((key) => key !== meal.key)
            saveFood({ ...food, loved: loved ? others : [...others, meal.key].slice(-40) }, menu)
          }}
        />
      </label>
      <Studies topics={['meals']} />
    </Sheet>
  )
}
