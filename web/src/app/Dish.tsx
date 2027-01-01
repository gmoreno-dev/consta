import type { Foods, Group, Meal } from './data'

const COLORS: Record<Group, string> = {
  carb: '#f5e3b3',
  bean: '#6b3a22',
  main: '#b4623c',
  veg: '#4ba457',
  fruit: '#f2913d',
  bread: '#d99a4e',
  milk: '#dbe7f3',
  filling: '#ffd45e',
  fat: '#a7ab3a',
}
// The ones that nobody would recognize by the color of the group.
const OWN: Record<string, string> = {
  arroz: '#fbf6e8',
  arroz_integral: '#c99d63',
  feijao_preto: '#2b1a17',
  lentilha: '#8c6a2f',
  frango: '#e0b37c',
  frango_desfiado: '#ecd9ae',
  iogurte: '#f7f4ec',
  queijo_minas: '#fbf8ee',
  cuscuz: '#ffd45e',
  tofu: '#efe9d8',
  ovo: '#ffcf3f',
  camarao: '#f0866a',
  salmao: '#f0866a',
  peixe: '#e6d3b8',
  tomate: '#dc4632',
  cenoura: '#ee7a26',
  beterraba: '#8e2450',
  abobora: '#ee8a2b',
  couve_flor: '#efe9d8',
  repolho: '#a9c96a',
  banana: '#ffd94f',
  morango: '#d9334a',
  maca: '#c8323f',
  uva: '#6d3a7d',
  melancia: '#e5484d',
  manga: '#f7a823',
  abacaxi: '#f6cf3c',
  abacate: '#86a845',
  tapioca: '#fbf6e8',
  whey: '#c9a27a',
  aveia: '#dcc08f',
}

type Props = { meals: Meal[]; foods: Foods }

/** What goes in the plate. A bit of salad weighs little next to the rice, so the slices are softened to let it be seen. */
export function Dish({ meals, foods }: Props) {
  const own = meals.length === 1
  const drink = own && meals[0]!.name.startsWith('Vitamina')
  let milk = false
  const grams = new Map<string, number>() // a whole day goes by kind of food, or the slices would be too thin
  for (const { food, n } of meals.flatMap((meal) => meal.parts)) {
    if (foods[food]!.group === 'milk' && !drink) {
      milk = true // in its own glass, beside the plate
      continue
    }
    const key = own ? food : foods[food]!.group
    grams.set(key, (grams.get(key) ?? 0) + foods[food]!.grams * n)
  }
  const parts = [...grams].map(([food, weight]) => ({ food, size: weight ** 0.6 }))
  const all = parts.reduce((sum, part) => sum + part.size, 0)
  const fill = (food: string) => (own ? (OWN[food] ?? COLORS[foods[food]!.group]) : COLORS[food as Group])
  let at = 0
  if (drink) {
    return (
      <svg className="dish" viewBox="0 0 100 100" aria-hidden="true">
        <path className="rim" d="M26 12H74L67 90Q66.5 94 62 94H38Q33.5 94 33 90Z" />
        {parts.map(({ food, size }, i) => {
          const height = (size / all) * 66
          at += height
          return <rect key={food + i} x="34" y={90 - at} width="32" height={Math.max(0, height - 1.5)} rx="3" fill={fill(food)} />
        })}
      </svg>
    )
  }
  return (
    <svg className="dish" viewBox="0 0 100 100" aria-hidden="true">
      <circle className="rim" cx="50" cy="50" r="49" />
      <circle className="well" cx="50" cy="50" r="38.5" />
      {parts.map(({ food, size }, i) => {
        const share = size / all
        const from = at
        at += share
        // A ring as thick as its own radius looks like a slice of pie.
        return (
          <circle
            key={food + i}
            cx="50"
            cy="50"
            r="17"
            fill="none"
            stroke={fill(food)}
            strokeWidth="34"
            pathLength="100"
            strokeDasharray={`${Math.max(0.5, share * 100 - 2)} 100`}
            transform={`rotate(${from * 360 - 90} 50 50)`}
          />
        )
      })}
      {milk && (
        <g className="milk">
          <path className="rim" d="M68 56H98L95 94Q94.5 99 90 99H76Q71.5 99 71 94Z" />
          <path fill={COLORS.milk} d="M72 66H94L92 92Q91.7 95 89 95H77Q74.3 95 74 92Z" />
        </g>
      )}
    </svg>
  )
}
