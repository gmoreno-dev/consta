import { useEffect, useRef, useState } from 'react'
import type { DayScene } from '../scene/day'

/** `big` and `small` are what is written on it. */
export type HabitPlate = { key: string; big: string; small: string; on: boolean }

const SHAPES: Record<string, { radius: number; width: number; fill: string }> = {
  workout: { radius: 47, width: 17, fill: '#1f9169' },
  protein: { radius: 45, width: 15, fill: '#f4f8f5' },
  water: { radius: 38, width: 13, fill: '#ffe14a' },
  sleep: { radius: 32, width: 11, fill: '#8cc2ae' },
}

/** One plate for each habit of the day: on the floor until it is done. In 3D where the device can, and a drawing until then. */
export function DayBar({ plates, lift = false }: { plates: HabitPlate[]; lift?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<DayScene>(undefined)
  const [live, setLive] = useState(false)
  const on = plates.map((plate) => plate.on)
  const written = plates.map(({ key, big, small }) => key + big + small).join()

  useEffect(() => {
    let gone = false
    async function start() {
      try {
        const [{ startDay }] = await Promise.all([
          import('../scene/day'),
          document.fonts.load("700 40px 'STIX Two Text'"),
          document.fonts.load("800 40px 'Public Sans'"),
        ])
        if (gone) return
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches
        scene.current = startDay(
          canvas.current!,
          plates.map(({ key, big, small }) => ({ big, small, shape: Object.keys(SHAPES).indexOf(key) })),
          still,
        )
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
  }, [written])
  useEffect(() => scene.current?.set(on), [on.join()])
  useEffect(() => void (live && lift && scene.current?.lift()), [live, lift])

  const waiting = plates.filter((plate) => !plate.on)
  let x = 6
  let edge = 222
  return (
    <div className={`day-bar ${live ? 'live' : ''}`} aria-hidden="true">
      <canvas key={written} ref={canvas} />
      <svg viewBox="0 -14 360 222">
        <g className="steel">
          <rect x="0" y="56" width="214" height="8" />
          <rect x="210" y="52" width="130" height="16" rx="3" />
          <rect x="210" y="38" width="10" height="44" rx="3" />
        </g>
        {plates
          .filter((plate) => plate.on)
          .map(({ key }) => {
            const { radius, width, fill } = SHAPES[key]!
            edge += width + 2
            return <rect key={key} className="seated" x={edge - width - 2} y={60 - radius} width={width} height={radius * 2} rx="4" fill={fill} />
          })}
        {waiting.map(({ key, big, small }) => {
          const { radius, fill } = SHAPES[key]!
          const center = x + radius
          x += radius * 2 + 8
          return (
            <g key={key} className={key} transform={`translate(${center} ${200 - radius})`}>
              <circle r={radius} fill={fill} />
              <circle r={radius * 0.16} className="hole" />
              <text y={-radius * 0.34} fontSize={radius * (big.length > 4 ? 0.42 : 0.5)}>
                {big}
              </text>
              <text y={radius * 0.56} className="small" fontSize={radius * 0.24}>
                {small}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
