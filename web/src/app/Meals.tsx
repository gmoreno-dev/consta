import { useState, type ReactNode } from 'react'
import { api, type ApiError } from '../api'
import { FOODS, KINDS, SLOTS, br, letter, mealProtein, mealsFor, portionsFor, portionText, proteinTarget, suggestMenu, toggle, toNumber, type Food, type Meal, type Menu, type Slot } from './data'
import { Choice, Sheet, type Notice } from './parts'
import { saveSettings } from './Reminders'
import { getStore, saveLog, todayLog, useStore } from './store'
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

/** The menu they chose, or the suggested one. */
export function useMenu() {
  const { catalog, settings, draft } = useStore()
  const meals = catalog?.meals ?? []
  const menu = settings.meals ?? (meals.length ? suggestMenu(meals, draft!.answers.weight_kg, settings.avoid) : undefined)
  return { meals, menu, meal: (slot: Slot) => meals.find((meal) => meal.id === menu?.[slot].meal) }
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
  saveLog({ protein_g: Math.min(Math.max(0, protein_g - before + (grams ?? 0)), 1000), eaten: grams === undefined ? rest : { ...rest, [slot]: grams } })
}

type Props = { go: (to: string) => void; say: (notice?: Notice) => void; day: number; trained: boolean; onStart: () => void }

/** The day in order: what to eat, when to train and when to stop. */
export function DayLine({ go, say, day, trained, onStart }: Props) {
  const store = useStore()
  const { draft, settings } = store
  const log = todayLog(store)
  const { menu, meal } = useMenu()
  const [open, setOpen] = useState<Slot>()
  const [typing, setTyping] = useState(false)
  const target = proteinTarget(draft!.answers.weight_kg)
  const kilos = br(draft!.answers.weight_kg)
  const { hours, remind_hour } = settings

  const rows: { hour: number; key: string; row: ReactNode }[] = (Object.keys(SLOTS) as Slot[]).flatMap((slot) => {
    const chosen = meal(slot)
    if (!chosen || !menu) return []
    const grams = mealProtein(chosen, menu[slot].portions)
    const done = log.eaten[slot] !== undefined
    return {
      hour: hours[slot],
      key: slot,
      row: (
        <>
          <button type="button" className="what" onClick={() => setOpen(slot)}>
            <b>{SLOTS[slot]}</b>
            <small>
              {chosen.name}, {log.eaten[slot] ?? grams} g
            </small>
          </button>
          <button type="button" className="check" aria-pressed={done} aria-label={`Comi: ${SLOTS[slot].toLowerCase()}`} onClick={() => mark(slot, done ? undefined : grams)}>
            Comi
          </button>
        </>
      ),
    }
  })
  if (remind_hour !== null && (log.due || trained)) {
    rows.push({
      hour: remind_hour,
      key: 'workout',
      row: (
        <>
          <button type="button" className="what" onClick={trained ? () => go('progresso') : onStart}>
            <b>Treino {letter(day)}</b>
            <small>{KINDS[draft!.days[day]!.kind]}</small>
          </button>
          {trained && <span className="check on">Feito</span>}
        </>
      ),
    })
  }
  if (!settings.hidden.includes('sleep')) {
    rows.push({
      hour: hours.sleep,
      key: 'sleep',
      row: (
        <div className="what">
          <b>Dormir</b>
          <small>Hora de ir desligando</small>
        </div>
      ),
    })
  }
  rows.sort((a, b) => a.hour - b.hour)

  return (
    <section>
      <h3>
        Seu dia
        <small aria-live="polite">
          {log.protein_g} de{' '}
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
      <ol className="day-line">
        {rows.map(({ hour, key, row }) => (
          <li key={key} className={key}>
            <span className="hour">{hour}h</span>
            {row}
          </li>
        ))}
      </ol>
      <h4>Comeu outra coisa?</h4>
      <div className="chips">
        {log.protein_g === 0 && log.protein_yesterday_g > 0 && (
          <button type="button" className="chip light" onClick={() => eat(log.protein_yesterday_g, `Copiei o dia de ontem: ${log.protein_yesterday_g} g.`, say)}>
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
      {open && <MealSheet slot={open} onClose={() => setOpen(undefined)} />}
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

/** One meal: how much, another one in its place, and when. */
function MealSheet({ slot, onClose }: { slot: Slot; onClose: () => void }) {
  const store = useStore()
  const { settings, draft } = store
  const { meals, menu, meal } = useMenu()
  const [choosing, setChoosing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const chosen = meal(slot)!
  const { portions } = menu![slot]
  const weight = draft!.answers.weight_kg
  const done = todayLog(store).eaten[slot] !== undefined

  function set(next: Meal, portions = portionsFor(next, weight)) {
    saveSettings({ meals: { ...menu!, [slot]: { meal: next.id, portions } } })
    if (done) mark(slot, mealProtein(next, portions)) // already eaten: the day follows the new number
    setChoosing(false)
    setProblem('')
  }

  async function another() {
    if (busy) return
    setBusy(true)
    setProblem('')
    const keep = Object.values(menu!).map((pick) => pick.meal)
    try {
      const { meal: id } = await api<{ meal: number }>('POST', '/meals/swap', { slot, meal: chosen.id, keep, avoid: settings.avoid })
      set(meals.find((m) => m.id === id)!)
    } catch (error) {
      const { status, message } = error as ApiError
      setProblem(status === 0 ? 'Sem internet não dá pra pedir outra. Toca em “Deixa eu escolher”.' : message)
    }
    setBusy(false)
  }

  if (choosing) {
    return (
      <Sheet title={`O que vai no ${SLOTS[slot].toLowerCase()}?`} onClose={onClose}>
        <div className="stack">
          {mealsFor(meals, slot, settings.avoid).map((option) => {
            const count = portionsFor(option, weight)
            return (
              <button key={option.id} type="button" onClick={() => set(option)}>
                <b>{option.name}</b>
                <small>
                  {portionText(option, count)}, {mealProtein(option, count)} g
                </small>
              </button>
            )
          })}
        </div>
      </Sheet>
    )
  }
  return (
    <Sheet title={SLOTS[slot]} onClose={onClose}>
      <p className="meal-name">{chosen.name}</p>
      <div className="load">
        <button type="button" aria-label="Uma porção a menos" disabled={portions <= 1} onClick={() => set(chosen, portions - 1)}>
          −
        </button>
        <div>
          <b>{mealProtein(chosen, portions)} g</b>
          <small aria-live="polite">{portionText(chosen, portions)}</small>
        </div>
        <button type="button" aria-label="Uma porção a mais" disabled={portions >= chosen.most} onClick={() => set(chosen, portions + 1)}>
          +
        </button>
      </div>
      <button
        type="button"
        className="button"
        onClick={() => {
          mark(slot, done ? undefined : mealProtein(chosen, portions))
          onClose()
        }}
      >
        {done ? 'Desmarcar' : 'Comi'}
      </button>
      <div className="pairs">
        <button type="button" className="outlined" onClick={() => void another()}>
          {busy ? 'Escolhendo...' : 'Não quero essa'}
        </button>
        <button type="button" className="outlined" onClick={() => setChoosing(true)}>
          Deixa eu escolher
        </button>
      </div>
      <p className="warning" role="alert">
        {problem}
      </p>
      <Studies topics={['meals']} />
      <p className="fine">
        É uma ideia pra somar proteína, com números da tabela TACO, da Unicamp. Não é dieta: pra isso, ou se você tem alergia ou
        alguma doença, procura um nutricionista.
      </p>
    </Sheet>
  )
}

/** What never shows up in the meals. */
export function AvoidSheet({ onClose }: { onClose: () => void }) {
  const { settings, catalog, draft } = useStore()
  function change(food: Food) {
    const avoid = toggle(settings.avoid, food)
    const chosen: Menu | null = settings.meals && suggestMenu(catalog!.meals, draft!.answers.weight_kg, avoid, settings.meals)
    saveSettings({ avoid, meals: chosen })
  }
  return (
    <Sheet title="O que você não come?" onClose={onClose}>
      <p>As sugestões de refeição mudam na hora.</p>
      <div className="pairs">
        {(Object.entries(FOODS) as [Food, string][]).map(([food, name]) => (
          <Choice key={food} on={settings.avoid.includes(food)} onClick={() => change(food)}>
            {name}
          </Choice>
        ))}
      </div>
    </Sheet>
  )
}
