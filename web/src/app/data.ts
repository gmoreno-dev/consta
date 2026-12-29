export type Muscle = 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'quads' | 'hamstrings' | 'calves'
export type Pain = 'neck' | 'shoulder' | 'elbow' | 'wrist' | 'lower_back' | 'hip' | 'knee' | 'ankle'
export type Equipment = 'barbell' | 'dumbbell' | 'cable' | 'machine'
export type Kind = 'full' | 'upper' | 'lower' | 'legs' | 'legs_shoulders' | 'chest_triceps' | 'back_biceps' | 'push' | 'pull'
export type Habit = 'protein' | 'water' | 'sleep'
export type Reason = 'missing' | 'unwanted'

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
export type Draft = { answers: Answers; refused: Record<number, Reason>; cleared: boolean; days: PlanDay[] }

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

/** Number the Brazilian way, with at most two decimals. */
export const br = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
export const join = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} e ${items.at(-1)}`)
export const letter = (n: number) => 'ABCDEF'[n]!
export const toggle = <T>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item])
/** Accepts 72,5 and 72.5. Not a number becomes 0. */
export const toNumber = (text: string) => Number(text.replace(',', '.')) || 0
/** The date on this device's clock, as 2026-12-29. */
export const localDate = (when = new Date()) => when.toLocaleDateString('sv')

/** About 2.7 minutes a set, with 2 minutes of rest. A draft. */
export const minutes = (list: { sets: number }[]) => Math.round((list.reduce((sum, e) => sum + e.sets, 0) * 2.7) / 5) * 5

/** 1.6 g for each kilo (Morton 2018). From 1.4 on, the day already counts: that one is a draft. */
export const proteinTarget = (weight: number) => Math.round(weight * 1.6)
export const proteinDone = (grams: number, weight: number) => grams >= Math.round(weight * 1.4)
/** EFSA 2010. */
export const waterTarget = (sex: Answers['sex']) => (sex === 'male' ? 2500 : 2000)

/** The short version of a workout: one exercise for each muscle. */
export function shorten(list: PlanExercise[], byId: Map<number, Exercise>) {
  const seen = new Set<Muscle>()
  return list.filter(({ exercise_id }) => {
    const { muscle } = byId.get(exercise_id)!
    return !seen.has(muscle) && seen.add(muscle)
  })
}
