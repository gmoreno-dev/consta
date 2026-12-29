import type { ReactNode } from 'react'
import { Logo } from './Logo'

export type Plate = { label: string; on: boolean }

const SHAPES = [
  { x: 366, y: 36, width: 64, height: 448, fill: '#FFFFFF' },
  { x: 304, y: 68, width: 56, height: 384, fill: '#FFE14A' },
  { x: 252, y: 122, width: 46, height: 276, fill: '#1F9169' },
  { x: 210, y: 166, width: 36, height: 188, fill: '#8CC2AE' },
]

/** The form on one side and, on the other, a barbell that gets a plate for each field done right. */
export function AuthPage({ plates, phrase, children }: { plates: Plate[]; phrase: string; children: ReactNode }) {
  const on = plates.filter((plate) => plate.on).length
  const status =
    on === plates.length
      ? 'Barra montada.'
      : on === 0
        ? 'Cada campo certo põe uma anilha.'
        : `${on} de ${plates.length} anilhas na barra.`

  return (
    <div className="auth">
      <main>
        <a href="/" className="auth-logo" aria-label="Consta, voltar pro início">
          <Logo height={34} />
        </a>
        <div className="auth-form">{children}</div>
      </main>
      <aside aria-hidden="true">
        <svg viewBox="150 20 490 480" preserveAspectRatio="xMaxYMid meet">
          <g fill="#DCE8E3">
            <rect x="180" y="246" width="260" height="28" rx="5" />
            <rect x="430" y="252" width="230" height="16" />
            <rect x="434" y="216" width="20" height="88" rx="5" />
          </g>
          {plates.map((plate, i) => {
            const shape = SHAPES[i]!
            return (
              <g key={plate.label}>
                <rect
                  className="plate-outline"
                  x={shape.x + 1}
                  y={shape.y + 1}
                  width={shape.width - 2}
                  height={shape.height - 2}
                  rx="10"
                />
                <g className={plate.on ? 'plate on' : 'plate'}>
                  <rect {...shape} rx="10" />
                  <text
                    transform={`translate(${shape.x + shape.width / 2 + 7} 260) rotate(-90)`}
                    textAnchor="middle"
                    fontSize={shape.width < 40 ? 17 : 20}
                  >
                    {plate.label}
                  </text>
                </g>
              </g>
            )
          })}
        </svg>
        <div>
          <p className="phrase">{phrase}</p>
          <p>{status}</p>
        </div>
      </aside>
    </div>
  )
}
