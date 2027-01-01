import { useEffect, useState } from 'react'
import { api, type ApiError } from '../api'
import type { Draft, PlanDay } from './data'
import { useInstall } from './Install'
import type { Notice } from './parts'
import { getStore, savePlan, update, useStore } from './store'

type Fresh = { days: PlanDay[]; rules: number }
const preview = ({ answers, refused }: Draft) => api<Fresh>('POST', '/plans/preview', { answers, refused })
const total = (days: PlanDay[]) => days.flatMap((day) => day.exercises).reduce((sum, e) => sum + e.sets, 0)
const LEVEL_UP = 24 // workouts. A draft: about two months for who trains three times a week

/** When the plan can get better: the rules changed, or a beginner is not one anymore. Nothing changes without a tap. */
export function PlanNews({ say }: { say: (notice?: Notice) => void }) {
  const { draft, catalog, workouts, dismissed } = useStore()
  const [better, setBetter] = useState<Fresh>()
  const old = !!catalog && (draft!.rules ?? 1) < catalog.rules

  useEffect(() => {
    if (!old) return setBetter(undefined)
    preview(draft!)
      .then((fresh) => {
        const same = JSON.stringify(fresh.days) === JSON.stringify(getStore().draft!.days)
        if (same)
          savePlan({ ...getStore().draft!, rules: fresh.rules }) // made by the old rules, but already as good
        else setBetter(fresh)
      })
      .catch(() => {}) // without internet it asks another day
  }, [old])

  const news = `rules-${catalog?.rules}`
  if (better && !dismissed.includes(news)) {
    const [before, after] = [total(draft!.days), total(better.days)]
    return (
      <Card
        title="Sua ficha pode melhorar"
        text={`As regras da Consta melhoraram depois que ela foi feita. ${
          before === after ? `Continuam ${after} séries por semana, mais bem divididas.` : `Ela iria de ${before} pra ${after} séries por semana.`
        } Suas cargas continuam.`}
        action="Refazer a ficha"
        run={() => {
          const undo = draft!
          savePlan({ ...draft!, ...better })
          say({ text: 'Ficha refeita. Suas cargas continuam.', undo: () => savePlan(undo) })
        }}
        close={() => update({ dismissed: [...dismissed, news] })}
      />
    )
  }
  if (draft!.answers.level === 'new' && workouts >= LEVEL_UP && !dismissed.includes('level')) {
    return (
      <Card
        title="Você não é mais iniciante"
        text={`Já são ${workouts} treinos. Dá pra passar pra ficha de quem já treina, com mais séries. O momento certo é escolha nossa, sem estudo por trás.`}
        action="Quero mais séries"
        run={async () => {
          const undo = draft!
          const answers = { ...draft!.answers, level: 'trained' as const }
          try {
            savePlan({ ...draft!, answers, ...(await preview({ ...draft!, answers })) })
            say({ text: 'Ficha nova. Suas cargas continuam.', undo: () => savePlan(undo) })
          } catch (error) {
            say({ text: (error as ApiError).message })
          }
        }}
        close={() => update({ dismissed: [...dismissed, 'level'] })}
      />
    )
  }
  return null
}

/** After the first workout, when it is clear that they will come back. */
export function InstallCard() {
  const { workouts, dismissed } = useStore()
  const { install, sheet } = useInstall()
  if (!install || !workouts || dismissed.includes('install')) return sheet || null
  return (
    <>
      <Card
        title="Deixa a Consta na sua tela"
        text="Ela abre como um aplicativo, em tela cheia, e funciona sem internet na academia."
        action="Instalar"
        run={install}
        close={() => update({ dismissed: [...dismissed, 'install'] })}
        closeText="Agora não"
      />
      {sheet}
    </>
  )
}

type CardProps = { title: string; text: string; action: string; run: () => void; close: () => void; closeText?: string }
function Card({ title, text, action, run, close, closeText = 'Deixar como tá' }: CardProps) {
  return (
    <section className="paper-box news">
      <h2>{title}</h2>
      <p>{text}</p>
      <div className="row">
        <button type="button" className="dark" onClick={run}>
          {action}
        </button>
        <button type="button" className="quiet" onClick={close}>
          {closeText}
        </button>
      </div>
    </section>
  )
}
