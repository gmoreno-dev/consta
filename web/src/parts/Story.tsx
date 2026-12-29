import { useEffect, useRef, useState } from 'react'
import { Plate } from './Plate'

const NUMBERS = [
  {
    title: '10 séries por músculo na semana.',
    text: 'É a faixa indicada pra ganhar massa. A Consta divide isso nos dias que você tem livre.',
    source: 'Diretriz de treino de força do ACSM, 2026',
    url: 'https://doi.org/10.1249/mss.0000000000003897',
  },
  {
    title: '1,6 g de proteína por quilo.',
    text: 'Pra quem pesa 70 kg, dá 112 g por dia. É uma boa meta. Ficar um pouco abaixo ou acima quase não muda o resultado.',
    source: 'Morton e colegas, British Journal of Sports Medicine, 2018',
    url: 'https://doi.org/10.1136/bjsports-2017-097608',
  },
  {
    title: '2,5 litros de água por dia.',
    text: 'Pra um homem adulto. Pra mulher são 2 litros. E a água que vem na comida já entra na conta.',
    source: 'Autoridade Europeia para a Segurança dos Alimentos, 2010',
    url: 'https://doi.org/10.2903/j.efsa.2010.1459',
  },
  {
    title: '7 horas de sono, ou mais.',
    text: 'É a recomendação dos 18 aos 60 anos. Você toca uma vez de manhã e a noite tá anotada.',
    source: 'Consenso da AASM e da SRS, 2015',
    url: 'https://doi.org/10.5665/sleep.4716',
  },
]

/** The opening: a barbell that comes apart as the page scrolls and shows the study behind each number. */
export function Story() {
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [flat, setFlat] = useState(false)

  useEffect(() => {
    let gone = false
    let stop: (() => void) | undefined
    // The 3D part weighs more than the whole page, so it only comes after everything else is ready to read.
    async function start() {
      try {
        const [{ startStory }] = await Promise.all([
          import('../scene/story'),
          document.fonts.load("700 40px 'STIX Two Text'"),
          document.fonts.load("800 40px 'Public Sans'"),
        ])
        if (gone) return
        stop = startStory(canvas.current!, root.current!, matchMedia('(prefers-reduced-motion: reduce)').matches)
      } catch {}
      if (stop) root.current!.classList.add('live')
      else setFlat(true)
    }
    if (document.readyState === 'complete') start()
    else addEventListener('load', start, { once: true })
    return () => {
      gone = true
      removeEventListener('load', start)
      stop?.()
    }
  }, [])

  const picture = <img src="/barra.webp" alt="" width="1440" height="900" />
  return (
    <div ref={root} className="story">
      <div className="stage" aria-hidden="true">
        {flat ? picture : <canvas ref={canvas} />}
        <noscript>{picture}</noscript>
      </div>

      <section id="topo" className="chapter opening" data-chapter>
        <div className="wrap">
          <div>
            <h1>
              Cada série da sua ficha tem um estudo por trás.
              <a href="#fontes" aria-label="1, ver as fontes" className="mark">
                1
              </a>
            </h1>
            <p>
              A Consta monta seu treino, calcula sua meta de proteína e te lembra de beber água, comer e treinar. E mostra de
              onde tirou cada número.
            </p>
            <div className="actions">
              <a href="/cadastro" className="button">
                Montar minha ficha <Plate />
              </a>
              <span className="hint-scroll">Role pra ver o que tem atrás</span>
            </div>
          </div>
        </div>
      </section>

      {NUMBERS.map((item, i) => (
        <section key={item.title} className="chapter" data-chapter>
          <div className="wrap">
            <div>
              <h2>{item.title}</h2>
              <p>{item.text}</p>
              <a href={item.url} className="behind">
                <span className="mark" aria-hidden="true">
                  {i + 1}
                </span>
                {item.source}
              </a>
            </div>
          </div>
        </section>
      ))}

      <section className="chapter loaded" data-chapter>
        <div className="wrap">
          <div>
            <h2>Junta tudo e a barra tá montada.</h2>
            <p>Na sua ficha, cada número vem assim: com o estudo junto.</p>
            <a href="/cadastro" className="button">
              Montar minha ficha <Plate />
            </a>
          </div>
        </div>
      </section>
    </div>
  )
}
