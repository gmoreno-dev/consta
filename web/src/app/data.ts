export type Muscle = 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'quads' | 'hamstrings' | 'calves'
export type Pain = 'neck' | 'shoulder' | 'elbow' | 'wrist' | 'lower_back' | 'hip' | 'knee' | 'ankle'
export type Equipment = 'barbell' | 'dumbbell' | 'cable' | 'machine'
export type Kind = 'full' | 'upper' | 'lower' | 'legs' | 'legs_shoulders' | 'chest_triceps' | 'back_biceps' | 'push' | 'pull'
export type Habit = 'protein' | 'water' | 'sleep'
export type Reason = 'missing' | 'unwanted'
export type Slot = 'breakfast' | 'morning' | 'lunch' | 'snack' | 'dinner' | 'supper'
export type Avoid = 'lactose' | 'milk' | 'gluten' | 'egg' | 'fish' | 'shrimp' | 'peanut' | 'nuts' | 'soy' | 'vegetarian' | 'vegan'
export type Group = 'carb' | 'bean' | 'main' | 'veg' | 'fruit' | 'bread' | 'milk' | 'filling' | 'fat'
/** The numbers are of one portion. */
export type Food = {
  name: string
  group: Group
  kcal: number
  protein: number
  one: string
  many: string
  grams: number
  contains: string[]
  most: number
  step: number
  instead: Avoid[]
  raw: number // how much to buy for each gram on the plate
  counted: boolean // bought by the piece
}
export type Foods = Record<string, Food>
export type Meal = { key: string; name: string; main: string; parts: { food: string; n: number }[] }
/** A week, Monday first. Each day says which one of the options goes at each time. */
export type Menu = {
  keep: number
  kcal: number
  protein: number
  turn: number
  short: { kcal: number; protein: number } | null
  options: Partial<Record<Slot, Meal[]>>
  days: Partial<Record<Slot, number>>[]
}
export type FoodAnswers = {
  height_cm: number
  activity: 'sitting' | 'moving' | 'heavy'
  aim: 'gain' | 'gain_fast' | 'keep' | 'lose'
  care: boolean // needs a nutritionist, so there are no numbers
  avoid: Avoid[]
  likes: string[] | null // null: eats everything
  meals: number
  full_fast: boolean
  vary: boolean
  loved: string[]
  extra: number
  since: string | null
  hide_kcal: boolean
}
/** What the scale says about the target. `change` is in kcal, and 0 means that it is right. */
export type FoodCheck = { week_kg: number; low_kg: number; high_kg: number; change: number }
export type Source = { text: string; source: string; url: string }
/** What is the same for everyone. */
export type Catalog = { exercises: Exercise[]; sources: Record<string, Source>; foods: Foods; rules: number }

export type Exercise = {
  id: number
  name: string
  muscle: Muscle
  equipment: Equipment
  places: string[]
  compound: boolean
  step_kg: number
  pain_areas: Pain[]
  movement: string
  priority: number
  why: string
  source: string | null
  source_url: string | null
  how: string[]
}
export type Answers = {
  goal: 'muscle' | 'strength' | 'health'
  level: 'new' | 'returning' | 'trained'
  days: number
  place: 'gym' | 'home_dumbbells'
  focus: Muscle[]
  missing_equipment: Equipment[]
  sex: 'male' | 'female' | null
  age: number
  weight_kg: number
  pain_areas: Pain[]
  health_alert: boolean
}
export type PlanExercise = { exercise_id: number; sets: number; min_reps: number; max_reps: number }
export type PlanDay = { kind: Kind; exercises: PlanExercise[] }
export type Draft = { answers: Answers; refused: Record<number, Reason>; cleared: boolean; days: PlanDay[]; rules?: number }

export const MUSCLES: Record<Muscle, string> = {
  chest: 'Peito',
  back: 'Costas',
  shoulders: 'Ombros',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  quads: 'Frente da coxa',
  hamstrings: 'Atrás da coxa',
  calves: 'Panturrilha',
}
export const PAINS: Record<Pain, string> = {
  neck: 'Pescoço',
  shoulder: 'Ombro',
  elbow: 'Cotovelo',
  wrist: 'Punho',
  lower_back: 'Lombar',
  hip: 'Quadril',
  knee: 'Joelho',
  ankle: 'Tornozelo',
}
export const KINDS: Record<Kind, string> = {
  full: 'corpo todo',
  upper: 'parte de cima',
  lower: 'pernas',
  legs: 'pernas',
  legs_shoulders: 'pernas e ombros',
  chest_triceps: 'peito e tríceps',
  back_biceps: 'costas e bíceps',
  push: 'peito, ombros e tríceps',
  pull: 'costas e bíceps',
}
export const GEAR: Record<Equipment, { name: string; none: string }> = {
  barbell: { name: 'barra', none: 'nenhuma' },
  dumbbell: { name: 'halter', none: 'nenhum' },
  cable: { name: 'polia', none: 'nenhuma' },
  machine: { name: 'máquina', none: 'nenhuma' },
}
export const HABITS: Record<Habit, string> = { protein: 'Proteína', water: 'Água', sleep: 'Sono' }
export const SLOTS: Record<Slot, string> = {
  breakfast: 'Café da manhã',
  morning: 'Lanche da manhã',
  lunch: 'Almoço',
  snack: 'Lanche da tarde',
  dinner: 'Jantar',
  supper: 'Ceia',
}
export const GROUPS: Record<Group, string> = {
  main: 'Carnes, ovo e tofu',
  carb: 'Arroz, massa e raízes',
  bean: 'Feijão e lentilha',
  bread: 'Pão, tapioca e aveia',
  filling: 'Queijo, iogurte e whey',
  milk: 'Leite',
  fruit: 'Frutas',
  veg: 'Verduras e legumes',
  fat: 'Azeite, manteiga e amendoim',
}
/** How to say it, and what it takes out of the plate. */
export const AVOIDS: Record<Avoid, [name: string, out: string]> = {
  lactose: ['Lactose', 'lactose'],
  milk: ['Leite, por alergia', 'milk'],
  gluten: ['Glúten', 'gluten'],
  egg: ['Ovo', 'egg'],
  fish: ['Peixe', 'fish'],
  shrimp: ['Camarão', 'shrimp'],
  peanut: ['Amendoim', 'peanut'],
  nuts: ['Castanhas', 'nuts'],
  soy: ['Soja', 'soy'],
  vegetarian: ['Carne nenhuma', 'meat'],
  vegan: ['Nada de origem animal', 'animal'],
}

/** Number the Brazilian way, with at most two decimals. */
export const br = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
export const join = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} e ${items.at(-1)}`)
export const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
export const letter = (n: number) => 'ABCDEF'[n]!
export const toggle = <T>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item])
/** Accepts 72,5 and 72.5. Not a number becomes 0. */
export const toNumber = (text: string) => Number(text.replace(',', '.')) || 0
/** The date on this device's clock, as 2026-12-29. */
export const localDate = (when = new Date()) => when.toLocaleDateString('sv')
/** This date some days later, or before with a negative number. */
export const addDays = (date: string, days: number) => {
  const when = new Date(`${date}T12:00`) // noon: no change of clocks moves it to another day
  when.setDate(when.getDate() + days)
  return localDate(when)
}

/** segunda, 28 de dezembro */
export const longDate = (date: string) =>
  new Date(`${date}T12:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).replace('-feira', '')

/** The rest and some 40 seconds of work for each set. A draft. */
export const minutes = (list: { sets: number }[], rest: number) => Math.round((list.reduce((sum, e) => sum + e.sets, 0) * (0.7 + rest / 60)) / 5) * 5

/** 1.6 g for each kilo (Morton 2018). From 1.4 on, the day already counts: that one is a draft. */
export const proteinTarget = (weight: number) => Math.round(weight * 1.6)
export const proteinDone = (grams: number, weight: number) => grams >= Math.round(weight * 1.4)
/** EFSA 2010. */
export const waterTarget = (sex: Answers['sex']) => (sex === 'male' ? 2500 : 2000)
/** Moderate minutes a week (WHO 2020). Hard ones count twice. */
export const CARDIO_TARGET = 150

export const total = (meal: Meal, foods: Foods) => {
  const sum = (what: 'kcal' | 'protein') => Math.round(meal.parts.reduce((all, { food, n }) => all + (foods[food]?.[what] ?? 0) * n, 0))
  return { kcal: sum('kcal'), protein: sum('protein') }
}
export const partText = ({ food, n }: Meal['parts'][number], foods: Foods) => `${n} ${n === 1 ? foods[food]!.one : foods[food]!.many}`
/** What this person can eat, after what they told to avoid. */
export const allowed = (foods: Foods, avoid: Avoid[]) =>
  Object.keys(foods).filter((id) => !avoid.some((a) => foods[id]!.contains.includes(AVOIDS[a][1])))
/** The usual foods, for who eats everything: soy milk only shows up for who cannot have the other one. */
export const usual = (foods: Foods, avoid: Avoid[]) =>
  allowed(foods, avoid).filter((id) => !foods[id]!.instead.length || foods[id]!.instead.some((a) => avoid.includes(a)))
/** 0 is Monday. */
export const weekday = (date: string) => (new Date(`${date}T12:00`).getDay() + 6) % 7
/** Changes every Monday. Up to ten different weeks fit in the same one, for who asks for another. */
export const turnOf = (date: string) => Math.floor((Date.parse(date) / 864e5 + 3) / 7) * 10
export const lean = (height: number, weight: number) => weight / (height / 100) ** 2 < 22 // the same as in the API

/** From the sets of a workout to how strong each muscle is painted. */
export function paintOf(sets: Partial<Record<Muscle, number>>) {
  const most = Math.max(...Object.values(sets))
  return Object.fromEntries(Object.entries(sets).map(([muscle, count]) => [muscle, 0.45 + (0.55 * count) / most])) as Partial<Record<Muscle, number>>
}

/** Sets of each muscle in these days. */
export function setsByMuscle(days: { exercises: { exercise_id: number; sets: number }[] }[], byId: Map<number, Exercise>) {
  const sum: Partial<Record<Muscle, number>> = {}
  for (const { exercise_id, sets } of days.flatMap((day) => day.exercises)) {
    const { muscle } = byId.get(exercise_id)!
    sum[muscle] = (sum[muscle] ?? 0) + sets
  }
  return sum
}

/** The short version of a workout: one exercise for each muscle, and four at most. A draft. */
export function shorten(list: PlanExercise[], byId: Map<number, Exercise>) {
  const seen = new Set<Muscle>()
  return list
    .filter(({ exercise_id }) => {
      const { muscle } = byId.get(exercise_id)!
      return !seen.has(muscle) && seen.add(muscle)
    })
    .slice(0, 4)
}
