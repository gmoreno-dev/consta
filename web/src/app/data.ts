export type Muscle = 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'quads' | 'hamstrings' | 'calves'
export type Pain = 'neck' | 'shoulder' | 'elbow' | 'wrist' | 'lower_back' | 'hip' | 'knee' | 'ankle'
export type Equipment = 'barbell' | 'dumbbell' | 'cable' | 'machine'
export type Kind = 'full' | 'upper' | 'lower' | 'legs' | 'legs_shoulders' | 'chest_triceps' | 'back_biceps' | 'push' | 'pull'
export type Habit = 'protein' | 'water' | 'sleep'
export type Reason = 'missing' | 'unwanted'
export type Slot = 'breakfast' | 'lunch' | 'snack' | 'dinner'
export type Food = 'beef' | 'chicken' | 'pork' | 'fish' | 'egg' | 'dairy' | 'whey'
/** The protein is `base` plus `each` for every portion. */
export type Meal = { id: number; name: string; slots: Slot[]; kinds: Food[]; base: number; one: string; many: string; each: number; most: number }
export type MealPick = { meal: number; portions: number }
export type Menu = Record<Slot, MealPick>
export type Source = { text: string; source: string; url: string }
/** What is the same for everyone. */
export type Catalog = { exercises: Exercise[]; sources: Record<string, Source>; meals: Meal[]; rules: number }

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
export const SLOTS: Record<Slot, string> = { breakfast: 'Café da manhã', lunch: 'Almoço', snack: 'Lanche', dinner: 'Jantar' }
export const FOODS: Record<Food, string> = {
  beef: 'Carne de boi',
  chicken: 'Frango',
  pork: 'Porco',
  fish: 'Peixe',
  egg: 'Ovo',
  dairy: 'Leite e queijo',
  whey: 'Whey',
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
export const longDate = (date: string) => new Date(`${date}T12:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).replace('-feira', '')

/** The rest and some 40 seconds of work for each set. A draft. */
export const minutes = (list: { sets: number }[], rest: number) => Math.round((list.reduce((sum, e) => sum + e.sets, 0) * (0.7 + rest / 60)) / 5) * 5

/** 1.6 g for each kilo (Morton 2018). From 1.4 on, the day already counts: that one is a draft. */
export const proteinTarget = (weight: number) => Math.round(weight * 1.6)
export const proteinDone = (grams: number, weight: number) => grams >= Math.round(weight * 1.4)
/** EFSA 2010. */
export const waterTarget = (sex: Answers['sex']) => (sex === 'male' ? 2500 : 2000)
/** Moderate minutes a week (WHO 2020). Hard ones count twice. */
export const CARDIO_TARGET = 150

export const mealProtein = (meal: Meal, portions: number) => Math.round(meal.base + meal.each * portions)
export const portionText = (meal: Meal, portions: number) => `${portions} ${portions === 1 ? meal.one : meal.many}`
/** A quarter of the protein of the day in each meal (Schoenfeld and Aragon 2018), in whole portions. */
export const portionsFor = (meal: Meal, weight: number) =>
  Math.min(meal.most, Math.max(1, Math.round((proteinTarget(weight) / 4 - meal.base) / meal.each)))
export const mealsFor = (meals: Meal[], slot: Slot, avoid: Food[]) =>
  meals.filter((meal) => meal.slots.includes(slot) && !meal.kinds.some((kind) => avoid.includes(kind)))
/** The usual meals: the first of each list that is not in the day yet. What is already chosen and still fits stays. */
export function suggestMenu(meals: Meal[], weight: number, avoid: Food[], chosen?: Menu | null): Menu {
  const used = new Set<number>()
  return Object.fromEntries(
    (Object.keys(SLOTS) as Slot[]).map((slot) => {
      const free = mealsFor(meals, slot, avoid)
      const kept = chosen && free.find((meal) => meal.id === chosen[slot].meal)
      const meal = kept || (free.find((meal) => !used.has(meal.id)) ?? free[0]!)
      used.add(meal.id)
      return [slot, kept ? chosen[slot] : { meal: meal.id, portions: portionsFor(meal, weight) }]
    }),
  ) as Menu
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
