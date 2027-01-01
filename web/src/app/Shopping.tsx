import { useEffect, useState } from 'react'
import type { ApiError } from '../api'
import { GROUPS, addDays, br, localDate, partText, sentence, toggle, turnOf, weekday, type Foods, type Menu } from './data'
import { Choice, Sheet } from './parts'
import { askMenu, update, useStore } from './store'

/** How much of each food these days ask for, in portions. */
function needs({ days, options }: Menu, from: number) {
  const sum: Record<string, number> = {}
  for (const day of days.slice(from)) {
    for (const [slot, n] of Object.entries(day)) {
      for (const part of options[slot as keyof typeof options]![n]!.parts) sum[part.food] = (sum[part.food] ?? 0) + part.n
    }
  }
  return sum
}

/** What to ask for at the market: pieces, liters or the weight before cooking. */
function amount(food: string, n: number, foods: Foods) {
  const { counted, grams, raw, group } = foods[food]!
  if (counted) return partText({ food, n }, foods).replace(/ cozidas?/, '')
  const weight = Math.ceil((grams * n * raw) / 50) * 50
  const [small, big] = group === 'milk' ? ['ml', weight < 2000 ? 'litro' : 'litros'] : ['g', 'kg']
  return weight < 1000 ? `${weight} ${small}` : `${br(Math.ceil(weight / 100) / 10)} ${big}`
}

/** From today to Sunday, or the whole week that comes. */
export function Shopping({ onClose }: { onClose: () => void }) {
  const { food, menu, catalog, bought } = useStore()
  const foods = catalog!.foods
  const today = weekday(localDate())
  const [next, setNext] = useState(today > 4) // on the weekend people buy for the week that comes
  const [coming, setComing] = useState<Menu>()
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!next || coming) return
    if (!food!.vary) return setComing(menu!)
    // The same week that Monday will bring: the same answers and the same number always give the same one.
    askMenu(food!, turnOf(addDays(localDate(), 7 - today)))
      .then(setComing)
      .catch((error: ApiError) => setMessage(error.message))
  }, [next])

  const week = next ? coming : menu!
  const amounts = week && needs(week, next ? 0 : today)
  const groups = amounts
    ? Object.entries(GROUPS)
        .map(([group, name]) => ({ name, some: Object.keys(amounts).filter((id) => foods[id]!.group === group) }))
        .filter(({ some }) => some.length)
    : []
  const tick = (id: string) => `${week!.turn}:${id}`
  const has = (id: string) => bought.includes(tick(id))
  const line = (id: string) =>
    foods[id]!.counted ? amount(id, amounts![id]!, foods) : `${sentence(foods[id]!.name)}, ${amount(id, amounts![id]!, foods)}`

  async function share() {
    const missing = groups.map(({ some }) => some.filter((id) => !has(id)).map(line)).filter((some) => some.length)
    const text = `Lista de compras\n\n${missing.map((some) => some.join('\n')).join('\n\n')}`
    try {
      if (navigator.share) return await navigator.share({ text })
      await navigator.clipboard.writeText(text)
      setMessage('Copiei. Agora é só colar onde quiser.')
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setMessage('Não deu pra mandar por aqui.') // closing the share screen is not a problem
    }
  }

  return (
    <Sheet title="Lista de compras" onClose={onClose}>
      <div className="pairs">
        <Choice on={!next} onClick={() => (setNext(false), setMessage(''))}>
          {today === 6 ? 'Só hoje' : 'De hoje a domingo'}
        </Choice>
        <Choice on={next} onClick={() => (setNext(true), setMessage(''))}>
          Semana que vem
        </Choice>
      </div>
      {!week && !message && <p role="status">Montando a lista...</p>}
      {groups.map(({ name, some }) => (
        <fieldset key={name} className="foods">
          <legend>{name}</legend>
          <div className="checks">
            {some.map((id) => (
              <label key={id}>
                <input type="checkbox" checked={has(id)} onChange={() => update({ bought: toggle(bought, tick(id)).slice(-200) })} />
                {line(id)}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      {week && (
        <>
          <button type="button" className="button" onClick={() => void share()}>
            Mandar a lista
          </button>
          <p className="fine">
            Arroz, feijão, massa e carne já tão no peso de antes de cozinhar, pela tabela TACO. Conta o que você já tem em casa, e um pouco mais pra
            osso e casca.
          </p>
        </>
      )}
      <p role="status">{message}</p>
    </Sheet>
  )
}
