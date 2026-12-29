import { useState } from 'react'
import { api, type ApiError } from '../api'
import { GEAR, type Draft, type Exercise, type PlanExercise, type Reason } from './data'
import { Sheet, type Notice } from './parts'
import { getStore, savePlan, type Workout } from './store'

type Answer = Pick<Draft, 'refused' | 'days'> & { missing_equipment: Draft['answers']['missing_equipment']; changes: { old: number; new: number }[] }
type Tap = { reason: Reason; all_equipment?: boolean; new_exercise_id?: number }

/** The swap of an exercise, in the plan or in the middle of a workout: what to show and what to do. */
export function useSwap(byId: Map<number, Exercise>, say: (notice?: Notice) => void) {
  const [target, setTarget] = useState<Exercise>()
  const [choosing, setChoosing] = useState(false)
  const [busy, setBusy] = useState<number>()

  function close() {
    setTarget(undefined)
    setChoosing(false)
  }

  async function run(exercise: Exercise, tap: Tap, back?: () => void) {
    if (busy) return
    close()
    setBusy(exercise.id)
    const { draft, workout } = getStore()
    const { answers, refused, days, cleared } = draft!
    const undo = back ?? (() => savePlan(draft!, { workout }))
    try {
      const answer = await api<Answer>('POST', '/plans/swap', { answers, refused, days, exercise_id: exercise.id, ...tap })
      savePlan(
        { answers: { ...answers, missing_equipment: answer.missing_equipment }, refused: answer.refused, cleared, days: answer.days },
        { workout: getStore().workout && inWorkout(getStore().workout!, answer) },
      )
      const name = (id: number) => byId.get(id)!.name.toLowerCase()
      const [first] = answer.changes
      const gear = GEAR[exercise.equipment]
      const others = answer.days.flatMap((day) => day.exercises).find((e) => byId.get(e.exercise_id)!.equipment === exercise.equipment)
      say({
        text: tap.all_equipment
          ? `Pronto, troquei ${answer.changes.length === 1 ? 'mais um exercício' : `mais ${answer.changes.length} exercícios`} de ${gear.name}.`
          : `Saiu ${name(first!.old)}, entrou ${name(first!.new)}.`,
        undo,
        // Each machine is its own, but a gym without one cable has no cables at all.
        more:
          tap.reason === 'missing' && !tap.all_equipment && exercise.equipment !== 'machine' && answers.place === 'gym' && others
            ? {
                label: `Não tem ${gear.name} ${gear.none} lá. Tirar tudo`,
                run: () => void run(byId.get(others.exercise_id)!, { reason: 'missing', all_equipment: true }, undo),
              }
            : undefined,
      })
    } catch (error) {
      const { status, message } = error as ApiError
      say({ text: status === 0 ? 'Sem internet não dá pra trocar agora. Pula esse e troca depois.' : message })
    }
    setBusy(undefined)
  }

  const sheet = target && (
    <Sheet title={`${choosing ? 'No lugar de' : 'Trocar'} ${target.name.toLowerCase()}`} onClose={close}>
      <div className="stack">
        {choosing ? (
          alternatives(target, byId).map((exercise) => (
            <button key={exercise.id} type="button" onClick={() => void run(target, { reason: 'unwanted', new_exercise_id: exercise.id })}>
              <b>{exercise.name}</b>
              <small>{exercise.why}</small>
            </button>
          ))
        ) : (
          <>
            <button type="button" onClick={() => void run(target, { reason: 'missing' })}>
              <b>Não tem na minha academia</b>
              <small>Entra outro no lugar, na semana toda.</small>
            </button>
            <button type="button" onClick={() => void run(target, { reason: 'unwanted' })}>
              <b>Não quero fazer esse</b>
              <small>Ele não aparece mais nas suas fichas.</small>
            </button>
            <button type="button" onClick={() => setChoosing(true)}>
              <b>Deixa eu escolher</b>
              <small>Mostra os outros do mesmo músculo.</small>
            </button>
          </>
        )}
      </div>
    </Sheet>
  )
  return { sheet, busy, open: setTarget }
}

/** The others for the same muscle, the most alike first and the refused ones last. The server checks the choice. */
function alternatives(old: Exercise, byId: Map<number, Exercise>) {
  const { answers, refused } = getStore().draft!
  const order = (e: Exercise) =>
    (refused[e.id] || answers.missing_equipment.includes(e.equipment) ? 1000 : 0) + (e.movement === old.movement ? 0 : 100) + e.priority
  return [...byId.values()]
    .filter((e) => e.muscle === old.muscle && e.id !== old.id && e.places.includes(answers.place))
    .filter((e) => !e.pain_areas.some((pain) => answers.pain_areas.includes(pain)))
    .sort((a, b) => order(a) - order(b))
}

/** The same swaps in the workout of today. The new one gets the sets that were left. */
function inWorkout(workout: Workout, { changes, days }: Answer): Workout {
  let { list, at } = workout
  for (const change of changes) {
    const i = list.findIndex((e) => e.exercise_id === change.old)
    if (i < 0) continue
    const left = Math.max(1, list[i]!.sets - (workout.done[change.old]?.length ?? 0))
    const planned = days.flatMap((day) => day.exercises).find((e) => e.exercise_id === change.new)!
    const twin = list.findIndex((e) => e.exercise_id === change.new)
    if (twin >= 0) {
      const sets = Math.min(list[twin]!.sets + left, 10)
      list = list.map((e, n) => (n === twin ? { ...e, sets } : e)).filter((_, n) => n !== i)
      if (at > i) at--
    } else {
      const item: PlanExercise = { ...planned, sets: left }
      list = list.map((e, n) => (n === i ? item : e))
    }
  }
  return { ...workout, list, at: Math.min(at, list.length - 1) }
}
