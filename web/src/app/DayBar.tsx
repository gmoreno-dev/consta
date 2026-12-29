import { useEffect, useRef, useState } from 'react'
import type { FormScene } from '../scene/form'

export type HabitPlate = { key: string; label: string; small: string; on: boolean }

const SHAPES: Record<string, { x: number; width: number; height: number; fill: string }> = {
  workout: { x: 248, width: 44, height: 200, fill: '#2ba57a' },
  protein: { x: 204, width: 40, height: 170, fill: '#fff' },
  water: { x: 164, width: 36, height: 140, fill: '#ffe14a' },
  sleep: { x: 126, width: 34, height: 112, fill: '#8cc2ae' },
}

/** One plate for each habit of the day. In 3D where the device can, and a drawing until then. */
export function DayBar({ plates, lift = false }: { plates: HabitPlate[]; lift?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<FormScene>(undefined)
  const [live, setLive] = useState(false)
  const on = plates.map((plate) => plate.on)
  const kinds = plates.map((plate) => plate.key).join()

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
        const faces = plates.map(({ key, label, small }) => ({ big: label, small, shape: Object.keys(SHAPES).indexOf(key) }))
        scene.current = startForm(canvas.current!, faces, still, 'app')
        scene.current?.set(on)
        setLive(!!scene.current)
      } catch {} // no signal to get the scene, or no 3D: the drawing stays
    }
    void start()
    return () => {
      gone = true
      scene.current?.stop()
      scene.current = undefined
      setLive(false)
    }
  }, [kinds])
  useEffect(() => scene.current?.set(on), [on.join()])
  useEffect(() => void (live && lift && scene.current?.lift()), [live, lift])

  return (
    <div className={`day-bar ${live ? 'live' : ''}`} aria-hidden="true">
      <canvas key={kinds} ref={canvas} />
      <svg className="bar" viewBox="60 0 330 220">
        <g className="steel">
          <rect x="60" y="100" width="240" height="20" rx="4" />
          <rect x="290" y="104" width="110" height="12" />
          <rect x="294" y="84" width="12" height="52" rx="4" />
        </g>
        {plates.map(({ key, label, on }) => {
          const { x, width, height, fill } = SHAPES[key]!
          const box = { x, width, height, y: 110 - height / 2, rx: 7 }
          const text = (
            <text transform={`translate(${x + width / 2 + 5} 110) rotate(-90)`} textAnchor="middle" fontSize="16">
              {label}
            </text>
          )
          return (
            <g key={key}>
              <g className="empty">
                <rect {...box} x={x + 1} y={box.y + 1} width={width - 2} height={height - 2} />
                {text}
              </g>
              <g className={on ? 'plate on' : 'plate'}>
                <rect {...box} fill={fill} />
                {text}
              </g>
            </g>
          )
        })}
      </svg>
      <ul>
        {plates.map(({ key, label, on }) => (
          <li key={key} className={on ? `on ${key}-on` : undefined}>
            {label}
          </li>
        ))}
      </ul>
    </div>
  )
}
