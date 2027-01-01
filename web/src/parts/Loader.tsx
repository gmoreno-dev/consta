import { useState } from 'react'

const BAR = 20
const MAX = 200
const COLLAR = 330
const PLATES = [
  { kg: 25, width: 34, height: 226, fill: '#04251B', ink: '#FFFFFF', size: 17 },
  { kg: 20, width: 32, height: 226, fill: '#1F9169', ink: '#04251B', size: 17 },
  { kg: 15, width: 30, height: 190, fill: '#FFFFFF', ink: '#04251B', size: 17 },
  { kg: 10, width: 28, height: 156, fill: '#FFE14A', ink: '#04251B', size: 16 },
  { kg: 5, width: 24, height: 116, fill: '#8CC2AE', ink: '#04251B', size: 16 },
  { kg: 2.5, width: 24, height: 86, fill: '#FFFFFF', ink: '#04251B', size: 13 },
  { kg: 1.25, width: 24, height: 66, fill: '#FFE14A', ink: '#04251B', size: 10 },
]

const br = (kg: number) => String(kg).replace('.', ',')

/** The plates for one side, heaviest first. Every load is a multiple of 2.5 kg, so it always closes. */
function oneSide(load: number) {
  let left = (load - BAR) / 2
  const plates = []
  for (const plate of PLATES) {
    while (left >= plate.kg) {
      plates.push(plate)
      left -= plate.kg
    }
  }
  return plates
}

/** The whole barbell, with the plates of this load on both sides. */
export function BarWith({ load }: { load: number }) {
  let edge = COLLAR // the plates go outwards from the collar
  const drawn = oneSide(load).map((plate) => {
    edge -= plate.width
    const x = edge
    edge -= 3
    return { ...plate, x }
  })
  return (
    <svg aria-hidden="true" viewBox="0 0 1000 250">
      <g key={load} className="jolt" fill="#DCE8E3">
        <rect x="24" y="114" width={COLLAR - 24} height="22" rx="4" />
        <rect x={1000 - COLLAR} y="114" width={COLLAR - 24} height="22" rx="4" />
        <rect x={COLLAR} y="119" width={1000 - COLLAR * 2} height="12" />
        <rect x={COLLAR} y="96" width="15" height="58" rx="4" />
        <rect x={985 - COLLAR} y="96" width="15" height="58" rx="4" />
      </g>
      {drawn.map((plate, i) => (
        <g key={`${i} ${plate.kg}`}>
          {[plate.x, 1000 - plate.x - plate.width].map((x, side) => (
            <g key={side} className={side ? 'from-right' : 'from-left'}>
              <rect x={x} y={125 - plate.height / 2} width={plate.width} height={plate.height} rx="7" fill={plate.fill} />
              <text x={x + plate.width / 2} y="131" textAnchor="middle" fontSize={plate.size} fill={plate.ink}>
                {br(plate.kg)}
              </text>
            </g>
          ))}
        </g>
      ))}
    </svg>
  )
}

export function Loader() {
  const [load, setLoad] = useState(87.5)
  const add = (kg: number) => setLoad(Math.min(MAX, Math.max(BAR, load + kg)))

  const plates = oneSide(load)
  const names = plates.map((plate) => br(plate.kg))
  const last = names.pop()
  const summary = last ? `De cada lado: ${names.length ? `${names.join(', ')} e ` : ''}${last} kg.` : 'Só a barra, sem anilha.'

  return (
    <section id="barra" className="panel loader">
      <h2>Quanto põe de cada lado?</h2>
      <p>Escolhe a carga e a Consta monta a barra. Chega de fazer conta entre uma série e outra.</p>
      <div className="stepper">
        <button type="button" aria-label="Tirar 2,5 kg" onClick={() => add(-2.5)}>
          −
        </button>
        <output>{br(load)} kg</output>
        <button type="button" aria-label="Pôr 2,5 kg" onClick={() => add(2.5)}>
          +
        </button>
      </div>
      <BarWith load={load} />
      <p className="summary">{summary}</p>
      <label>
        Carga total, com a barra de 20
        <input
          type="range"
          min={BAR}
          max={MAX}
          step="2.5"
          value={load}
          aria-valuetext={`${br(load)} kg`}
          onChange={(event) => setLoad(Number(event.target.value))}
        />
      </label>
    </section>
  )
}
