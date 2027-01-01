import { useState } from 'react'
import { api, type ApiError } from '../api'
import { Art } from './Art'
import { Dish } from './Dish'
import {
  AVOIDS,
  GROUPS,
  allowed,
  br,
  join,
  lean,
  localDate,
  sentence,
  toNumber,
  toggle,
  total,
  turnOf,
  usual,
  weekday,
  type Avoid,
  type FoodAnswers,
  type Group,
  type Meal,
  type Slot,
} from './data'
import { MealRow, MealSheet, useDay } from './Meals'
import { Choice, Line, type Notice } from './parts'
import { Bar, Plates } from './Questions'
import { saveSettings } from './Reminders'
import { Shopping } from './Shopping'
import { askMenu, saveFood, update, useStore } from './store'
import { Studies, Why } from './why'

type Say = (notice?: Notice) => void
type Question = 'height' | 'activity' | 'aim' | 'care' | 'avoid' | 'likes' | 'meals' | 'vary'
const TEXT: Record<Question, [title: string, help: string]> = {
  height: ['Qual é a sua altura?', 'Com ela dá pra calcular quanto você gasta por dia.'],
  activity: ['Fora do treino, como é o seu dia?', 'Quem passa o dia em pé gasta bem mais.'],
  aim: ['O que você quer na balança?', 'Isso muda o tamanho das porções.'],
  care: ['Algum desses é o seu caso?', 'Nesses casos a comida precisa de um nutricionista.'],
  avoid: ['Tem algo que você não pode comer?', 'O que você marcar nunca aparece.'],
  likes: ['O que você come de boa?', 'Toca no que você gosta. O resto não aparece.'],
  meals: ['Quantas vezes por dia dá pra comer?', 'Escolhe o que cabe no seu dia. O que conta é o total.'],
  vary: ['Você enjoa fácil?', 'Dá pra mudar depois.'],
}
const QUESTIONS = Object.keys(TEXT) as Question[]
type Option<T> = [value: T, title: string, text: string, art?: string]
const ACTIVITIES: Option<FoodAnswers['activity']>[] = [
  ['sitting', 'Sentado a maior parte', 'Escritório, estudo ou direção', 'chair'],
  ['moving', 'Em pé ou andando', 'Loja, cozinha ou sala de aula', 'shoe'],
  ['heavy', 'Trabalho pesado', 'Obra, carga ou roça', 'crate'],
]
const AIMS: Option<FoodAnswers['aim']>[] = [
  ['gain', 'Subir no ritmo certo', 'Uns 10% acima do que você gasta', 'up'],
  ['gain_fast', 'Subir mais rápido', 'Uns 20% acima. Vem mais gordura junto', 'up-fast'],
  ['keep', 'Ficar no mesmo peso', 'Come o que gasta', 'flat'],
  ['lose', 'Baixar devagar', 'Pra perder gordura e segurar o músculo', 'down'],
]
const MEALS: Option<number>[] = [
  [3, 'vezes', 'Café, almoço e jantar, mais caprichados'],
  [4, 'vezes', 'Com um lanche à tarde'],
  [5, 'vezes', 'Com um lanche de manhã e um à tarde'],
  [6, 'vezes', 'Umas 3 horas entre uma e outra'],
]
const VARY: Option<boolean>[] = [
  [true, 'Enjoo, quero variar', 'Sete dias diferentes, e outra semana toda segunda', 'many'],
  [false, 'Prefiro repetir', 'Dois dias que se revezam. É mais fácil de comprar e fazer', 'two'],
]
const CARE = [
  'Diabetes',
  'Doença nos rins, no fígado ou no coração',
  'Fiz cirurgia bariátrica',
  'Tenho ou já tive transtorno alimentar',
  'Sigo uma dieta passada por médico ou nutricionista',
]
// A person who never touched the hours gets the ones that fit how many meals there are.
const HOURS: Record<number, Partial<Record<Slot, number>>> = {
  3: { breakfast: 7, lunch: 12, dinner: 20 },
  4: { breakfast: 7, lunch: 12, snack: 16, dinner: 20 },
  5: { breakfast: 7, morning: 10, lunch: 13, snack: 16, dinner: 20 },
  6: { breakfast: 7, morning: 10, lunch: 13, snack: 16, dinner: 19, supper: 21 },
}

type QuestionProps = { question: number | string; go: (to: string) => void; say: Say }

/** The food, made with the person: eight questions, most of them one tap. A name instead of a number changes only that one. */
export function FoodQuestions({ question: at, go, say }: QuestionProps) {
  const store = useStore()
  const editing = typeof at === 'string'
  const step = editing ? QUESTIONS.indexOf(at as Question) : at - 1
  const question = QUESTIONS[step]!
  const known: Partial<FoodAnswers> = editing ? store.food! : store.foodPartial
  const { foods } = store.catalog!
  const { answers } = store.draft!
  const [height, setHeight] = useState(String(known.height_cm ?? ''))
  const [care, setCare] = useState<string[]>([])
  const [avoid, setAvoid] = useState<Avoid[]>(known.avoid ?? [])
  const [likes, setLikes] = useState<string[]>(known.likes ?? [])
  const [fullFast, setFullFast] = useState(known.full_fast ?? false)
  const [warning, setWarning] = useState('')
  const [busy, setBusy] = useState(false)
  const [title, help] = TEXT[question]
  const can = allowed(foods, known.avoid ?? [])

  async function answer(change: Partial<FoodAnswers>) {
    if (busy) return
    const now = { ...known, ...change }
    if (!editing) update({ foodPartial: now })
    if (!editing && step + 1 < QUESTIONS.length && !now.care) return go(`comida-${step + 2}`)

    const defaults = {
      height_cm: 170,
      activity: 'sitting',
      aim: 'keep',
      care: false,
      avoid: [],
      likes: null,
      meals: 4,
      full_fast: false,
      vary: true,
    } as const
    const full: FoodAnswers = {
      ...defaults,
      loved: [],
      hide_kcal: false,
      extra: 0,
      since: null,
      ...store.food,
      ...now,
      avoid: now.avoid ?? [],
      likes: now.likes ?? null,
    }
    if (['height', 'activity', 'aim'].includes(question)) Object.assign(full, { extra: 0, since: localDate() }) // another target: the scale starts over
    // What cannot be eaten anymore leaves the list of likes too.
    if (full.likes) full.likes = full.likes.filter((id) => allowed(foods, full.avoid).includes(id))
    setBusy(true)
    setWarning('')
    try {
      const menu = full.care ? null : await askMenu(full, turnOf(localDate()))
      const { hidden, hours } = store.settings
      saveFood(full, menu)
      if (full.care)
        saveSettings({ hidden: [...new Set([...hidden, 'protein' as const])] }) // not even that number
      else if (store.food?.care) saveSettings({ hidden: hidden.filter((habit) => habit !== 'protein') })
      if (menu && !store.menu && Object.values(HOURS).some((some) => same(some, hours))) saveSettings({ hours: { ...hours, ...HOURS[full.meals] } })
      go('comida')
      if (editing) say({ text: 'Pronto, a semana se refez.' })
    } catch (error) {
      setWarning((error as ApiError).message)
      setBusy(false)
    }
  }

  function answerHeight() {
    const typed = toNumber(height)
    const cm = Math.round(typed < 3 ? typed * 100 : typed) // 1,76 or 176
    if (cm < 120 || cm > 230) return setWarning('Confere a altura, em centímetros.')
    void answer({ height_cm: cm })
  }

  const list = <K extends keyof FoodAnswers>(key: K, options: Option<FoodAnswers[K]>[], more?: Partial<FoodAnswers>) => (
    <div className={`stack pick-${key}`}>
      {options.map(([value, name, text, art]) => (
        <Choice key={name + text} on={known[key] === value} onClick={() => void answer({ ...more, [key]: value })} className="wide">
          {typeof value === 'number' && <span className="big">{value}</span>}
          <span>
            <b>{name}</b>
            <small>{text}</small>
          </span>
          {art && <Art name={art} />}
        </Choice>
      ))}
    </div>
  )
  const light = !!known.height_cm && lean(known.height_cm, answers.weight_kg)
  const poor = likes.length > 0 && !likes.some((id) => ['fruit', 'veg'].includes(foods[id]!.group))
  const noFat = known.aim?.startsWith('gain') && likes.length > 0 && !likes.some((id) => foods[id]!.group === 'fat')
  const button: Partial<Record<Question, [label: string, run: () => void]>> = {
    height: ['Continuar', answerHeight],
    care: [care.length ? 'Continuar' : 'Nenhum desses', () => void answer({ care: care.length > 0 })],
    avoid: [avoid.length ? 'Continuar' : 'Posso comer de tudo', () => void answer({ avoid })],
    likes: [
      likes.length ? `Só ${likes.length === 1 ? 'essa comida' : `essas ${likes.length} comidas`}` : 'Como de tudo',
      () => void answer({ likes: likes.length ? likes : null }),
    ],
  }
  const [label, run] = button[question] ?? []

  return (
    <div className="questions-page">
      <header>
        <button type="button" className="quiet" onClick={() => go(editing || step === 0 ? 'comida' : `comida-${step}`)}>
          Voltar
        </button>
        <Bar step={editing ? QUESTIONS.length : step} total={QUESTIONS.length} />
        <span className="count">{editing ? '' : `${step + 1} de ${QUESTIONS.length}`}</span>
      </header>
      <main key={question} className="enter">
        <h1 tabIndex={-1}>{title}</h1>
        <p className="lead">{help}</p>
        <div className={`building for-${question}`} aria-hidden="true">
          {question === 'likes' && likes.length ? (
            <Dish meals={[{ key: '', name: '', main: '', parts: likes.map((food) => ({ food, n: 1 })) }]} foods={foods} />
          ) : (
            <Plates on={editing ? QUESTIONS.length : step} total={QUESTIONS.length} />
          )}
        </div>
        {question === 'height' && (
          <form
            id="height"
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              answerHeight()
            }}
          >
            <div className="numbers">
              <label>
                Altura, em cm
                <input
                  name="height"
                  inputMode="decimal"
                  autoComplete="off"
                  maxLength={4}
                  placeholder="170"
                  value={height}
                  onChange={(e) => (setHeight(e.target.value), setWarning(''))}
                />
              </label>
            </div>
          </form>
        )}
        {question === 'activity' && list('activity', ACTIVITIES)}
        {question === 'aim' && (
          <>
            {list('aim', light ? AIMS.filter(([aim]) => aim !== 'lose') : AIMS)}
            {light && <p className="tip">Pro seu tamanho, o app não ajuda a baixar o peso.</p>}
            <Studies topics={['surplus', 'surplus_fat']} />
          </>
        )}
        {question === 'care' && (
          <div className="checks">
            {[...CARE, ...(answers.sex === 'male' ? [] : ['Tô grávida ou amamentando'])].map((name) => (
              <label key={name}>
                <input type="checkbox" checked={care.includes(name)} onChange={() => setCare(toggle(care, name))} />
                {name}
              </label>
            ))}
          </div>
        )}
        {question === 'avoid' && (
          <div className="pairs">
            {(Object.entries(AVOIDS) as [Avoid, [string, string]][]).map(([value, [name]]) => (
              <Choice key={value} on={avoid.includes(value)} onClick={() => setAvoid(toggle(avoid, value))}>
                {name}
              </Choice>
            ))}
          </div>
        )}
        {question === 'likes' && (
          <>
            <Words
              onRead={({ likes: yes, dislikes: no, only }) => {
                const base = only ? [] : likes.length ? likes : no.length || !yes.length ? usual(foods, known.avoid ?? []) : []
                setLikes([...new Set([...base.filter((id) => !no.includes(id)), ...yes])].filter((id) => can.includes(id)))
              }}
            />
            {(Object.entries(GROUPS) as [Group, string][]).map(([group, name]) => {
              const some = can.filter((id) => foods[id]!.group === group)
              return (
                some.length > 0 && (
                  <fieldset key={group} className="foods">
                    <legend>{name}</legend>
                    <div className="chips">
                      {some.map((id) => (
                        <button
                          key={id}
                          type="button"
                          className="chip"
                          aria-pressed={likes.includes(id)}
                          onClick={() => (setLikes(toggle(likes, id)), setWarning(''))}
                        >
                          {sentence(foods[id]!.name)}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                )
              )
            })}
          </>
        )}
        {question === 'meals' && (
          <>
            <label className="switch">
              <span>Fico cheio rápido: me dá menos volume e mais vitamina</span>
              <input type="checkbox" role="switch" checked={fullFast} onChange={(event) => setFullFast(event.target.checked)} />
            </label>
            {list('meals', MEALS, { full_fast: fullFast })}
            <Studies topics={fullFast ? ['liquids', 'frequency_meals'] : ['frequency_meals']} />
          </>
        )}
        {question === 'vary' && (
          <>
            {list('vary', VARY)}
            <Studies topics={['variety']} />
          </>
        )}
        <p className="warning" role="alert">
          {warning}
        </p>
        {busy && !label && <p role="status">Montando sua semana...</p>}
      </main>
      {label && (
        <footer>
          {question === 'likes' && poor && <p>Sem nenhuma fruta ou verdura a semana fica pobre em fibra e vitamina. Tem uma que você encara?</p>}
          {question === 'likes' && !poor && noFat && <p>Azeite, amendoim ou castanha ajudam a subir de peso sem encher tanto o prato.</p>}
          {(question === 'care' || question === 'avoid') && (
            <p>Isso é dado de saúde. Ao continuar, você autoriza a Consta a usar só pra montar sua comida.</p>
          )}
          <button
            type={question === 'height' ? 'submit' : 'button'}
            form={question === 'height' ? 'height' : undefined}
            className="button"
            aria-disabled={busy}
            onClick={question === 'height' ? undefined : run}
          >
            {busy ? 'Montando sua semana...' : label}
          </button>
        </footer>
      )}
    </div>
  )
}

const same = (some: Partial<Record<Slot, number>>, hours: Record<string, number>) =>
  Object.entries(some).every(([slot, hour]) => hours[slot] === hour)

type Read = { likes: string[]; dislikes: string[]; only: boolean }

/** For who finds it easier to write. The AI only marks foods of the list, and the person sees what it marked. */
function Words({ onRead }: { onRead: (read: Read) => void }) {
  const [busy, setBusy] = useState(false)
  const [answer, setAnswer] = useState('')
  return (
    <form
      className="words"
      onSubmit={async (event) => {
        event.preventDefault()
        const text = String(new FormData(event.currentTarget).get('text')).trim()
        if (busy || text.length < 3) return
        setBusy(true)
        setAnswer('')
        try {
          onRead(await api<Read>('POST', '/food/taste', { text }))
          setAnswer('Marquei o que entendi. Confere aí embaixo.')
        } catch (error) {
          setAnswer((error as ApiError).message)
        }
        setBusy(false)
      }}
    >
      <label>
        Se preferir, escreve do seu jeito e a IA marca
        <textarea name="text" rows={2} maxLength={300} placeholder="Odeio peixe, de verdura só como brócolis e amo ovo" />
      </label>
      <button type="submit" className="outlined">
        {busy ? 'Lendo...' : 'Marcar pra mim'}
      </button>
      <p role="status">{answer}</p>
    </form>
  )
}

const SAMPLE: Meal = {
  key: '',
  name: '',
  main: '',
  parts: ['arroz', 'feijao', 'bife', 'tomate', 'alface'].map((food, i) => ({ food, n: i ? 1 : 3 })),
}

export function Food({ go, say }: { go: (to: string) => void; say: Say }) {
  const { food, menu, catalog } = useStore()
  if (food?.care) {
    return (
      <main className="food enter">
        <h1 tabIndex={-1}>Sua comida</h1>
        <div className="paper-box">
          <h2>Quem monta a sua é um nutricionista</h2>
          <p>
            Pelo que você marcou, uma conta pronta pode te fazer mal. Por isso o app não mostra metas nem cardápio. No SUS, o caminho é a UBS perto de
            você.
          </p>
          <button type="button" className="dark" onClick={() => go('comer-care')}>
            Marquei errado
          </button>
        </div>
      </main>
    )
  }
  if (!food || !menu) {
    return (
      <main className="food enter">
        <h1 tabIndex={-1}>Sua comida, do seu jeito</h1>
        <section className="tint pale pitch">
          <Dish meals={[SAMPLE]} foods={catalog!.foods} />
          <p>Você marca o que come de boa, e o app monta a semana só com isso, no tamanho do seu objetivo.</p>
          <button type="button" className="button" onClick={() => go('comida-1')}>
            Montar minha comida
          </button>
        </section>
        <Studies topics={['real_food', 'surplus', 'frequency_meals']} />
      </main>
    )
  }
  return <Week go={go} say={say} />
}

const DAYS = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo']

function Week({ go, say }: { go: (to: string) => void; say: Say }) {
  const { food: maybe, menu: some, catalog, settings, draft } = useStore()
  const [food, menu, foods] = [maybe!, some!, catalog!.foods]
  const now = weekday(localDate())
  const [day, setDay] = useState(now)
  const [open, setOpen] = useState<Slot>()
  const [shopping, setShopping] = useState(false)
  const [busy, setBusy] = useState(false)
  const meals = useDay(day).sort((a, b) => settings.hours[a.slot] - settings.hours[b.slot])
  const sums = meals.map(({ meal }) => total(meal, foods))
  const sum = (what: 'kcal' | 'protein') => sums.reduce((all, one) => all + one[what], 0)

  async function another() {
    if (busy) return
    setBusy(true)
    try {
      const week = Math.floor(menu.turn / 10) * 10
      saveFood(food, await askMenu(food, week + ((menu.turn - week + 1) % 10)))
      say({ text: 'Outra semana, com as mesmas metas.', undo: () => saveFood(food, menu) })
    } catch (error) {
      say({ text: (error as ApiError).message })
    }
    setBusy(false)
  }

  const light = food.aim === 'lose' && lean(food.height_cm, draft!.answers.weight_kg)
  const change = light
    ? 'Pro seu tamanho, o app não ajuda a baixar mais.'
    : food.aim === 'keep'
      ? 'E é o que você quer.'
      : food.aim === 'lose'
        ? 'Pra baixar devagar, a meta fica abaixo disso, com no máximo 500 kcal a menos.'
        : `Pra subir, a meta fica uns ${food.aim === 'gain' ? 10 : 20}% acima disso.`
  const value: Record<Question, [name: string, value: string]> = {
    height: ['Altura', `${food.height_cm} cm`],
    activity: ['Seu dia', ACTIVITIES.find(([a]) => a === food.activity)![1]],
    aim: ['Na balança', AIMS.find(([a]) => a === food.aim)![1]],
    care: ['Saúde', 'Nenhum alerta'],
    avoid: ['Não pode comer', food.avoid.length ? join(food.avoid.map((a) => AVOIDS[a][0])) : 'Pode de tudo'],
    likes: ['O que você come', food.likes ? `${food.likes.length} comidas` : 'De tudo'],
    meals: ['Refeições por dia', `${food.meals}${food.full_fast ? ', com menos volume' : ''}`],
    vary: ['Variedade', food.vary ? 'Semana nova toda segunda' : 'Dois dias que se revezam'],
  }
  return (
    <main className="food enter">
      <div>
        <h1 tabIndex={-1}>Sua comida</h1>
        <section className="tint pale target">
          {!food.hide_kcal && (
            <p>
              <Why
                question={`Por que ${br(menu.kcal)} kcal por dia?`}
                answer={`Pra ficar no mesmo peso, a conta dá umas ${br(menu.keep)} kcal por dia. ${change} ${
                  food.extra
                    ? `Depois a balança pediu ${br(Math.abs(food.extra))} kcal ${food.extra > 0 ? 'a mais' : 'a menos'}.`
                    : 'A conta erra, então quem acerta ela é a balança.'
                }`}
                topics={[
                  'energy',
                  'energy_brazil',
                  food.aim === 'lose' ? 'deficit' : 'surplus',
                  ...(food.aim === 'gain_fast' ? ['surplus_fat'] : []),
                  'metabolism',
                ]}
              >
                <b>{br(menu.kcal)}</b> kcal por dia
              </Why>
            </p>
          )}
          <p>
            <Why
              question={`Por que ${menu.protein} g de proteína?`}
              answer={`São 1,6 g por quilo, e você pesa ${br(draft!.answers.weight_kg)} kg.`}
              topics={['protein', 'meals', ...(food.avoid.includes('vegan') || food.avoid.includes('vegetarian') ? ['plants'] : [])]}
            >
              <b>{menu.protein}</b> g de proteína
            </Why>
          </p>
          <Dish meals={meals.map(({ meal }) => meal)} foods={foods} />
          <Scale go={go} say={say} />
        </section>
        {menu.short && (
          <div className="paper-box">
            <h2>Falta comida na sua lista</h2>
            <p>
              {food.hide_kcal
                ? 'Com o que você marcou não dá pra bater a sua meta. Marca mais algumas.'
                : `Com o que você marcou dá ${br(menu.short.kcal)} kcal e ${menu.short.protein} g de proteína por dia, e a sua meta é ${br(menu.kcal)} kcal e ${menu.protein} g. Marca mais algumas.`}
            </p>
            <button type="button" className="dark" onClick={() => go('comer-likes')}>
              Marcar mais comidas
            </button>
          </div>
        )}
        <div className="letters rack days" role="group" aria-label="Dia da semana">
          {DAYS.map((name, i) => {
            const short = name.slice(0, 3)
            return (
              <button
                key={name}
                type="button"
                aria-pressed={i === day}
                aria-label={`${short}, ${name}${i === now ? ', hoje' : ''}`}
                onClick={() => setDay(i)}
              >
                {short}
              </button>
            )
          })}
        </div>
        <h2>
          {sentence(DAYS[day]!)}
          <small>
            {!food.hide_kcal && `${br(sum('kcal'))} kcal e `}
            {sum('protein')} g de proteína
          </small>
        </h2>
        <ol key={day} className="day-line arriving">
          {meals.map(({ slot, meal }) => (
            <li key={slot} className={slot}>
              <span className="hour">{settings.hours[slot]}h</span>
              <MealRow slot={slot} meal={meal} today={day === now} onOpen={() => setOpen(slot)} />
            </li>
          ))}
        </ol>
        <div className="pairs">
          <button type="button" className="outlined" onClick={() => setShopping(true)}>
            Lista de compras
          </button>
          <button type="button" className="outlined" onClick={() => void another()}>
            {busy ? 'Montando...' : 'Quero outra semana'}
          </button>
        </div>
      </div>
      <section className="tint dark">
        <h2>Suas respostas</h2>
        <ul className="lines">
          {QUESTIONS.map((question) => (
            <Line key={question} name={value[question][0]} value={value[question][1]} onClick={() => go(`comer-${question}`)} />
          ))}
        </ul>
        <label className="switch">
          <span>Mostrar as calorias</span>
          <input
            type="checkbox"
            role="switch"
            checked={!food.hide_kcal}
            onChange={(event) => saveFood({ ...food, hide_kcal: !event.target.checked }, menu)}
          />
        </label>
        <Studies topics={food.avoid.includes('vegan') ? ['b12', 'real_food'] : ['real_food']} />
        {food.avoid.length > 0 && (
          <p className="fine">
            Pão, macarrão e outras comidas de pacote podem levar leite, ovo, soja ou glúten. Se você tem alergia, lê o rótulo sempre.
          </p>
        )}
        <p className="fine">
          São ideias pra você montar suas refeições, com números da tabela TACO, da Unicamp. O tamanho das porções é aproximado. Não é uma dieta
          passada por nutricionista: pra isso, ou se você sentir algo estranho, procura um.
        </p>
      </section>
      {open && <MealSheet day={day} slot={open} onClose={() => setOpen(undefined)} say={say} />}
      {shopping && <Shopping onClose={() => setShopping(false)} />}
    </main>
  )
}

const grams = (kg: number) => `${br(Math.abs(Math.round(kg * 1000)))} g`

/** What the weight says about the food: the only way to know how much this body really spends. */
function Scale({ go, say }: { go: (to: string) => void; say: Say }) {
  const { food, menu, food_check: found } = useStore()
  const [busy, setBusy] = useState(false)
  if (!found) {
    return (
      <p className="scale">
        Se pesa uma vez por semana. É a balança que mostra como é o seu metabolismo, e o app acerta a meta por ela.{' '}
        <button type="button" className="link" onClick={() => go('progresso')}>
          Anotar meu peso
        </button>
      </p>
    )
  }
  const moved =
    Math.abs(found.week_kg) < 0.05 ? 'Seu peso tá parado' : `Seu peso ${found.week_kg > 0 ? 'subiu' : 'desceu'} ${grams(found.week_kg)} por semana`
  const target =
    found.low_kg < 0 && found.high_kg > 0
      ? 'ficar mais ou menos parado'
      : `${found.high_kg < 0 ? 'descer' : 'subir'} de ${grams(Math.min(Math.abs(found.low_kg), Math.abs(found.high_kg)))} a ${grams(Math.max(Math.abs(found.low_kg), Math.abs(found.high_kg)))}`
  if (!found.change)
    return (
      <p className="scale">
        {moved}, e o alvo é {target}. Tá no ritmo, segue assim.
      </p>
    )

  async function fix() {
    if (busy) return
    setBusy(true)
    try {
      const next = { ...food!, extra: Math.max(-900, Math.min(1500, food!.extra + found!.change)), since: localDate() }
      const week = await askMenu(next, menu!.turn)
      saveFood(next, week)
      update({ food_check: null })
      say({
        text: food!.hide_kcal ? 'Porções acertadas.' : `Meta nova: ${br(week.kcal)} kcal por dia.`,
        undo: () => (saveFood(food!, menu!), update({ food_check: found })),
      })
    } catch (error) {
      say({ text: (error as ApiError).message })
    }
    setBusy(false)
  }
  const more = found.change > 0
  return (
    <div className="paper-box">
      <h2>{more ? 'Bora comer um pouco mais?' : 'Bora comer um pouco menos?'}</h2>
      <p>
        {moved}, e o alvo é {target}. {food!.hide_kcal ? '' : `São ${Math.abs(found.change)} kcal a ${more ? 'mais' : 'menos'} por dia. `}O tamanho
        desse passo é escolha nossa.
      </p>
      <div className="row">
        <button type="button" className="dark" onClick={() => void fix()}>
          {busy ? 'Acertando...' : 'Acertar a meta'}
        </button>
        <button
          type="button"
          className="quiet"
          onClick={() => {
            saveFood({ ...food!, since: localDate() }, menu!)
            update({ food_check: null })
          }}
        >
          Deixar como tá
        </button>
      </div>
    </div>
  )
}
