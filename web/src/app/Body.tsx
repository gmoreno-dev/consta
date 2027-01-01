import type { Muscle, Pain } from './data'

const OUTLINE =
  'M-0.4 4C8 4 12.5 10 12.5 18C12.5 25 9.5 30 7 33L7.5 40C11 44 19 45.5 26 47.5C33.5 50 37 55 38 63L40 79C42 89 45 99 47 111L51 132C52 139 50 143 47 143C44.5 143 43 139 42.5 135L37.5 115C34.5 105 31.5 97 29.5 87L28 80C27 91 24 101 23 111C23 119 26 127 27.5 137C29 151 28 165 25 179C24 185 25 191 26 199C27 213 23 229 20.5 243L20 254C22 258 24.5 261 23.5 264L9 264C8 257 9 251 9 245C8 231 7 215 8 201C9 191 7 183 6 173L1.5 141L-0.4 141Z'
// One half of each figure: the other one is its reflection.
const SHOULDER = 'M25.5 49.5C32.5 50.5 36.5 56 36.8 63C36 67 33 69.5 30.5 68.5C29 62 27 56.5 23.5 53C23.5 51 24 50 25.5 49.5Z'
const FRONT: [Muscle, string][] = [
  ['chest', 'M1.2 54C8 50.5 16 50.5 22 54C26 60 25.5 68 19.5 72.5C13 76 5 75 1.2 71Z'],
  ['shoulders', SHOULDER],
  ['biceps', 'M30.5 71.5C33.5 71.5 36.5 70 38 71.5C39.5 78 41 85 41 92C39.5 96 36 96 34 92.5C32 86 30.5 79 30.5 71.5Z'],
  ['quads', 'M3.8 144C9 139 19 137 25.5 140.5C27.5 152 26.5 166 23 178C18.5 184 12 184 9 178C6.5 167 5 155 3.8 144Z'],
]
const BACK: [Muscle, string][] = [
  ['back', 'M1.2 43C8 47 15 49 21 51.5C25.5 58 27 68 26.5 78C24.5 92 20.5 102 15 108C9.5 111 4 110 1.2 108Z'],
  ['shoulders', SHOULDER],
  ['triceps', 'M30.5 71.5C33.5 71.5 36.5 70 38 71.5C40 79 42.5 88 42.8 96C41 100 37.5 99.5 35.5 95.5C32.5 87 30.5 79 30.5 71.5Z'],
  ['hamstrings', 'M4.4 152C11 153.5 20 152 27 147C28 158 26.5 169 23.2 179.5C19 183.5 12.5 183.5 9.2 179.5C7 169.5 5.6 161 4.4 152Z'],
  ['calves', 'M10 193C13.5 188.5 20.5 188.5 24 193C26.5 203 24.8 217 21 227C17.5 230 13 229 11 225C9 215 8.6 203 10 193Z'],
]
const LINES = [
  'M0 78V122M4 86C8 88 12 88 15 86M4 98C8 100 12 100 14.5 98M4 110C7 112 11 112 13.5 110M10 188C13 192 19 192 23 188',
  'M0 112V146M3.5 131C8 124 20 123 25.5 131C27 141 20 148.5 11 148.5C6 148 3 142 3.5 131Z',
]

// Where each joint is: which figure, and the place in it.
const JOINTS: Record<Pain, [side: 0 | 1, x: number, y: number]> = {
  neck: [0, 0, 38],
  shoulder: [0, 30, 56],
  elbow: [0, 38, 101],
  wrist: [0, 47, 132],
  lower_back: [1, 0, 116],
  hip: [0, 21, 134],
  knee: [0, 16, 186],
  ankle: [0, 16, 248],
}

type Paint = Partial<Record<Muscle, number>>
type Props = {
  /** From 0 to 1 for each muscle: how strong it is painted. */
  paint?: Paint
  /** Joints that hurt. */
  sore?: Pain[]
}

function Figure({ side, paint = {} }: { side: 0 | 1; paint?: Paint }) {
  return [1, -1].map((flip) => (
    <g key={flip} transform={`scale(${flip} 1)`}>
      <path className="skin" d={OUTLINE} />
      <path className="line" d={LINES[side]} />
      {[FRONT, BACK][side]!.map(([muscle, d]) => (
        <g key={muscle}>
          <path className="muscle" d={d} />
          <path className="paint" d={d} fillOpacity={paint[muscle] ?? 0} />
        </g>
      ))}
    </g>
  ))
}

/** Front and back, with the muscles painted. The list next to it says the same in words. */
export function Body({ paint, sore = [] }: Props) {
  return (
    <svg className="body" viewBox="-54 0 220 268" aria-hidden="true">
      {([0, 1] as const).map((side) => (
        <g key={side} transform={`translate(${side * 112} 0)`}>
          <Figure side={side} paint={paint} />
          {sore.map((joint) => {
            const [where, x, y] = JOINTS[joint]
            return where === side && (x ? [x, -x] : [0]).map((at) => <circle key={joint + at} className="sore" cx={at} cy={y} r="8" />)
          })}
        </g>
      ))}
    </svg>
  )
}

/** Only the side where most of the work is. */
export function OneSide({ paint }: { paint: Paint }) {
  const main = (Object.entries(paint) as [Muscle, number][]).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'chest'
  return (
    <svg className="body" viewBox="-54 0 108 268" aria-hidden="true">
      <Figure side={FRONT.some(([muscle]) => muscle === main) ? 0 : 1} paint={paint} />
    </svg>
  )
}

const ZOOM: Record<Muscle, [side: 0 | 1, box: string]> = {
  chest: [0, '-34 36 68 68'],
  shoulders: [0, '-4 34 56 56'],
  biceps: [0, '4 50 60 60'],
  quads: [0, '-38 126 76 76'],
  back: [1, '-38 38 76 76'],
  triceps: [1, '4 50 60 60'],
  hamstrings: [1, '-38 128 76 76'],
  calves: [1, '-38 176 76 76'],
}

/** A close look at one muscle, to tell the exercises apart at a glance. */
export function Close({ muscle }: { muscle: Muscle }) {
  const [side, box] = ZOOM[muscle]
  return (
    <svg className="body close" viewBox={box} aria-hidden="true">
      <Figure side={side} paint={{ [muscle]: 1 }} />
    </svg>
  )
}
