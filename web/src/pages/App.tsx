import { useEffect, useMemo, useRef, useState } from 'react'
import { api, mayBeLoggedIn, rememberLogin, type ApiError } from '../api'
import type { Catalog, Exercise } from '../app/data'
import { Toast, type Notice } from '../app/parts'
import { Food, FoodQuestions } from '../app/Food'
import { Plan } from '../app/Plan'
import { Progress } from '../app/Progress'
import { Questions, questionsFor, type Question } from '../app/Questions'
import { Settings } from '../app/Settings'
import { getStore, refresh, update, useStore } from '../app/store'
import { useSwap } from '../app/swap'
import { Today } from '../app/Today'
import { Finished, Train, closePast } from '../app/Train'
import { Logo } from '../parts/Logo'
import { Waking } from '../parts/Waking'

const TABS = [
  ['hoje', 'Hoje', 'M3 12h18M6 7v10M9 5v14M15 5v14M18 7v10'],
  ['ficha', 'Ficha', 'M5 4h14v16H5zM9 9h6M9 13h6M9 17h3'],
  ['comida', 'Comida', 'M7 4v5a2.5 2.5 0 0 0 5 0V4M9.5 4v16M17 20V4c-2.5 1-3 4-3 8h3'],
  ['progresso', 'Progresso', 'M4 19V5M4 19h16M7 15l4-4 3 2 5-6'],
  ['ajustes', 'Ajustes', 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4'],
] as const

const go = (to: string) => void (location.hash = to)

/** The screen lives after the # of the address, so the phone's back button works. */
function useHash() {
  const [hash, setHash] = useState('')
  useEffect(() => {
    const read = () => setHash(location.hash.slice(1))
    read()
    addEventListener('hashchange', read)
    return () => removeEventListener('hashchange', read)
  }, [])
  return hash
}

export default function App() {
  const store = useStore()
  const hash = useHash()
  const [ready, setReady] = useState(false)
  const [problem, setProblem] = useState('')
  const [notice, setNotice] = useState<Notice>()
  const byId = useMemo(() => new Map<number, Exercise>(store.catalog?.exercises.map((e) => [e.id, e])), [store.catalog])
  const swap = useSwap(byId, setNotice)
  const first = useRef(true)

  async function load() {
    setProblem('')
    // Google sends the person back here, already logged in.
    if (location.hash === '#entrou') {
      rememberLogin(true)
      history.replaceState(null, '', '/app')
    }
    const known = !!getStore().account && !!getStore().draft && !!getStore().catalog
    if (known || !mayBeLoggedIn()) setReady(true) // what is in the phone shows up at once
    try {
      await Promise.all([api<Catalog>('GET', '/catalog').then((catalog) => update({ catalog })), refresh()])
      setReady(true)
    } catch (error) {
      const { status, message } = error as ApiError
      if (status === 401) {
        rememberLogin(false)
        if (!getStore().account) return load() // nobody's data here: an old login must not keep a newcomer out
        location.replace('/entrar')
      } else if (!known) setProblem(message)
    }
  }

  useEffect(() => {
    void load()
    if (import.meta.env.PROD) void navigator.serviceWorker?.register('/sw.js').catch(() => {})
    const again = () => document.visibilityState === 'visible' && getStore().account && void refresh().catch(() => {})
    addEventListener('online', again)
    document.addEventListener('visibilitychange', again)
    return () => {
      removeEventListener('online', again)
      document.removeEventListener('visibilitychange', again)
    }
  }, [])

  useEffect(() => {
    if (ready && hash !== 'treino') closePast(byId, setNotice)
  }, [hash, ready])

  // A new screen starts at the top, and screen readers go to its title.
  useEffect(() => {
    if (!ready) return
    if (first.current) return void (first.current = false)
    scrollTo({ top: 0, behavior: 'instant' })
    document.querySelector('h1')?.focus()
  }, [hash, ready])

  const { draft, account, workout } = store
  if (!ready || (draft && !store.catalog)) {
    return (
      <div className="app opening-app">
        <Logo height={40} />
        {problem ? (
          <>
            <p role="alert">{problem}</p>
            <button type="button" className="button" onClick={() => void load()}>
              Tentar de novo
            </button>
          </>
        ) : (
          <p role="status">Abrindo...</p>
        )}
        <Waking />
      </div>
    )
  }

  const toast = (
    <div className="toast-place" role="status">
      {notice && <Toast notice={notice} onClose={() => setNotice(undefined)} />}
    </div>
  )

  const editing = draft && hash.startsWith('mudar-') ? (hash.slice(6) as Question) : undefined
  if (editing && questionsFor(draft!.answers).includes(editing)) {
    return (
      <div className="app">
        <Questions
          key={hash}
          question={editing}
          editing
          go={go}
          back={() => go('ajustes')}
          onDone={(text) => {
            go(text.startsWith('Ficha') ? 'ficha' : 'ajustes')
            setNotice({ text })
          }}
        />
        {toast}
      </div>
    )
  }

  const asked = questionsFor(store.partial)
  const step = Number(hash.match(/^pergunta-(\d)$/)?.[1] ?? 0)
  if (!draft || (!account && step)) {
    // Nobody lands in the middle without having answered what comes before.
    const reached = draft ? asked.length : asked.filter((q) => q !== 'health' && answered(store.partial, q)).length
    const now = Math.min(step || asked.length, reached + 1, asked.length)
    return (
      <div className="app">
        <Questions key={now} question={asked[now - 1]!} editing={false} go={go} back={() => go(`pergunta-${now - 1}`)} onDone={() => go(account ? 'hoje' : 'ficha')} />
        {toast}
      </div>
    )
  }

  if (!account) {
    return (
      <div className="app">
        <Plan byId={byId} swap={swap.open} swapping={swap.busy} go={go} say={setNotice} />
        {swap.sheet}
        {toast}
      </div>
    )
  }

  const tabs = TABS.filter(([name]) => name !== 'comida' || account.food_open)
  const eating = account.food_open && hash.match(/^(comida-([1-8])|comer-(height|activity|aim|care|avoid|likes|meals|vary))$/)
  // Nobody lands in the middle without having answered what comes before.
  const answeredSoFar = Object.keys(store.foodPartial).length + 1
  if (eating && (eating[2] ? Number(eating[2]) <= Math.max(1, answeredSoFar) : store.food)) {
    return (
      <div className="app">
        <FoodQuestions key={hash} question={eating[2] ? Number(eating[2]) : eating[3]!} go={go} say={setNotice} />
        {toast}
      </div>
    )
  }

  if (hash === 'treino' && workout && !workout.finished) {
    return (
      <div className="app">
        <Train byId={byId} swap={swap.open} swapping={swap.busy !== undefined} go={go} say={setNotice} />
        {swap.sheet}
        {toast}
      </div>
    )
  }

  const tab = tabs.find(([name]) => name === hash)?.[0] ?? (hash === 'fim' && workout?.finished ? 'fim' : 'hoje')
  return (
    <div className="app with-tabs">
      {tab === 'hoje' && <Today byId={byId} go={go} say={setNotice} />}
      {tab === 'ficha' && <Plan byId={byId} swap={swap.open} swapping={swap.busy} go={go} say={setNotice} />}
      {tab === 'comida' && <Food go={go} say={setNotice} />}
      {tab === 'progresso' && <Progress byId={byId} go={go} say={setNotice} />}
      {tab === 'ajustes' && <Settings byId={byId} go={go} say={setNotice} />}
      {tab === 'fim' && <Finished byId={byId} go={go} say={setNotice} />}
      <nav aria-label="App">
        <a href="#hoje" className="nav-logo" aria-label="Consta, hoje">
          <Logo height={28} />
        </a>
        {tabs.map(([name, label, path]) => (
          <a key={name} href={`#${name}`} aria-current={tab === name ? 'page' : undefined} onClick={() => setNotice(undefined)}>
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d={path} />
            </svg>
            {label}
          </a>
        ))}
      </nav>
      {swap.sheet}
      {toast}
    </div>
  )
}

function answered(answers: ReturnType<typeof getStore>['partial'], question: Question) {
  if (question === 'pain') return answers.pain_areas !== undefined
  if (question === 'body') return answers.weight_kg !== undefined
  return answers[question as keyof typeof answers] !== undefined
}
