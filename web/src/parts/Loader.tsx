import { useState } from 'react'

const BAR = 20
const MAX = 200
const PLATES = [
  { kg: 25, width: 34, height: 226, fill: '#04251B', ink: '#FFFFFF', size: 17 },
  { kg: 20, width: 32, height: 226, fill: '#1F9169', ink: '#04251B', size: 17 },
  { kg: 15, width: 30, height: 190, fill: '#FFFFFF', ink: '#04251B', size: 17 },
  { kg: 10, width: 28, height: 156, fill: '#FFE14A', ink: '#04251B', size: 16 },
  { kg: 5, width: 24, height: 116, fill: '#8CC2AE', ink: '#04251B', size: 16 },
  { kg: 2.5, width: 22, height: 86, fill: '#FFFFFF', ink: '#04251B', size: 11 },
  { kg: 1.25, width: 20, height: 66, fill: '#FFE14A', ink: '#04251B', size: 9 },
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

export function Loader() {
  const [load, setLoad] = useState(87.5)
  const add = (kg: number) => setLoad(Math.min(MAX, Math.max(BAR, load + kg)))

  const plates = oneSide(load)
  const names = plates.map((plate) => br(plate.kg))
  const last = names.pop()
  const summary = last ? `De cada lado: ${names.length ? `${names.join(', ')} e ` : ''}${last} kg.` : 'Só a barra, sem anilha.'

  let edge = 200 // the plates go outwards from the collar
  const drawn = plates.map((plate) => {
    edge -= plate.width
    const x = edge
    edge -= 3
    return { ...plate, x }
  })

  return (
    <section id="barra" className="loader">
      <div className="wrap split">
        <div className="loader-controls">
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
        </div>
        <div className="loader-bar">
          <svg aria-hidden="true" viewBox="0 0 640 230">
            <g fill="#DCE8E3">
              <rect x="0" y="105" width="218" height="20" rx="4" />
              <rect x="422" y="105" width="218" height="20" rx="4" />
              <rect x="200" y="109" width="240" height="12" />
              <rect x="204" y="88" width="14" height="54" rx="4" />
              <rect x="422" y="88" width="14" height="54" rx="4" />
            </g>
            {drawn.map((plate, i) =>
              [plate.x, 640 - plate.x - plate.width].map((x) => (
                <g key={`${i} ${x}`}>
                  <rect x={x} y={115 - plate.height / 2} width={plate.width} height={plate.height} rx="7" fill={plate.fill} />
                  <text x={x + plate.width / 2} y="121" textAnchor="middle" fontSize={plate.size} fill={plate.ink}>
                    {br(plate.kg)}
                  </text>
                </g>
              )),
            )}
          </svg>
          <p>{summary}</p>
        </div>
      </div>
    </section>
  )
}
