import { useEffect, useRef, useState } from 'react'
import { Plate } from './Plate'

const DAY = [
  { time: '7:00', title: 'Água', text: 'Primeiro copo do dia, antes do café.' },
  { time: '12:30', title: 'Almoço', text: 'Faltam 80 g de proteína até a noite.' },
  { time: '18:00', title: 'Treino', text: 'Peito e tríceps. Ainda não consta nada hoje.' },
  { time: '23:00', title: 'Sono', text: 'Hora de dormir. Amanhã tem costas.' },
]

/** A phone that goes through the day while the list next to it scrolls. */
export function Day() {
  const list = useRef<HTMLOListElement>(null)
  const [now, setNow] = useState(0)

  useEffect(() => {
    // The phone shows the item crossing this line. On a narrow screen the phone covers the top half.
    const line = matchMedia('(max-width: 899px)').matches ? 72 : 50
    const middle = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setNow([...list.current!.children].indexOf(entry.target))
      },
      { rootMargin: `-${line}% 0px -${100 - line}% 0px` },
    )
    for (const item of list.current!.children) middle.observe(item)
    return () => middle.disconnect()
  }, [])

  return (
    <section id="lembretes" className="wrap day">
      <div className="day-text">
        <h2>Você treina. Ela lembra do resto.</h2>
        <p>Os avisos chegam no celular, nos horários que você escolher.</p>
        <ol ref={list}>
          {DAY.map((item, i) => (
            <li key={item.time} className={i === now ? 'now' : undefined}>
              <span className="time">{item.time}</span>
              <div>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div className="phone-place" aria-hidden="true">
        <div className={`phone sky-${now}`}>
          <div className="clock">
            {DAY.map((item, i) => (
              <span key={item.time} className={i === now ? undefined : i < now ? 'past' : 'next'}>
                {item.time}
              </span>
            ))}
          </div>
          <div className="notices">
            {DAY.map((item, i) => (
              <div key={item.time} className={`notice ${i <= now ? 'arrived' : ''}`}>
                <div>
                  <Plate />
                  <div>
                    <b>{item.title}</b>
                    <span>{item.text}</span>
                  </div>
                </div>
              </div>
            )).reverse()}
          </div>
        </div>
      </div>
    </section>
  )
}
