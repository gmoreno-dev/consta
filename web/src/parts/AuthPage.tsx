import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { FormScene } from '../scene/form'
import { Logo } from './Logo'
import { Waking } from './Waking'

export type Plate = { label: string; on: boolean }

const SHAPES = [
  { x: 366, y: 36, width: 64, height: 448, fill: '#FFFFFF' },
  { x: 304, y: 68, width: 56, height: 384, fill: '#FFE14A' },
  { x: 252, y: 122, width: 46, height: 276, fill: '#1F9169' },
  { x: 210, y: 166, width: 36, height: 188, fill: '#8CC2AE' },
]

type Props = {
  plates: Plate[]
  phrase: string
  /** Goes up by one each time something is refused, and the bar shakes. */
  refused: number
  /** The bar goes up. */
  done: boolean
  children: ReactNode
}

/** The form on one side and, on the other, a barbell that gets a plate for each field done right. */
export function AuthPage({ plates, phrase, refused, done, children }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<FormScene>(undefined)
  const [kind, setKind] = useState<'waiting' | 'live' | 'flat'>('waiting')
  const on = plates.map((plate) => plate.on)
  const count = on.filter(Boolean).length
  const status =
    count === plates.length
      ? 'Barra montada.'
      : count === 0
        ? 'Cada campo certo põe uma anilha.'
        : `${count} de ${plates.length} anilhas na barra.`

  useEffect(() => {
    let gone = false
    async function start() {
      try {
        const [{ startForm }] = await Promise.all([
          import('../scene/form'),
          document.fonts.load("700 40px 'STIX Two Text'"),
          document.fonts.load("800 40px 'Public Sans'"),
        ])
        if (gone) return
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches
        scene.current = startForm(canvas.current!, plates.map(({ label }, shape) => ({ big: label, small: 'consta', shape })), still)
      } catch {}
      setKind(scene.current ? 'live' : 'flat')
    }
    start()
    return () => {
      gone = true
      scene.current?.stop()
    }
  }, [])
  useEffect(() => scene.current?.set(on), [kind, ...on])
  useEffect(() => void (refused && scene.current?.refuse()), [refused])
  useEffect(() => void (done && scene.current?.lift()), [done])

  return (
    <div className="auth">
      <main>
        <a href="/" className="auth-logo" aria-label="Consta, voltar pro início">
          <Logo height={34} />
        </a>
        <div className="auth-form">
          {children}
          <Waking />
        </div>
      </main>
      <aside aria-hidden="true" className={kind} data-plates={count}>
        {kind === 'flat' ? <FlatBar plates={plates} /> : <canvas ref={canvas} />}
        <div>
          <p className="phrase">{phrase}</p>
          <p>{status}</p>
        </div>
      </aside>
    </div>
  )
}

/** For devices without 3D. */
function FlatBar({ plates }: { plates: Plate[] }) {
  return (
    <svg viewBox="150 20 490 480" preserveAspectRatio="xMaxYMid meet">
      <g fill="#DCE8E3">
        <rect x="180" y="246" width="260" height="28" rx="5" />
        <rect x="430" y="252" width="230" height="16" />
        <rect x="434" y="216" width="20" height="88" rx="5" />
      </g>
      {plates.map((plate, i) => {
        const shape = SHAPES[i]!
        return (
          <g key={plate.label} className={plate.on ? 'plate on' : 'plate'}>
            <rect {...shape} rx="10" />
            <text
              transform={`translate(${shape.x + shape.width / 2 + 7} 260) rotate(-90)`}
              textAnchor="middle"
              fontSize={shape.width < 40 ? 17 : 20}
            >
              {plate.label}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
