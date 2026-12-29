import { useState, type ReactNode } from 'react'
import { Sheet } from './parts'
import { useStore } from './store'

type Props = {
  /** What the button shows: the number itself. */
  children: ReactNode
  question: string
  /** Why this number is right for this person. The studies come after it. */
  answer?: ReactNode
  topics: string[]
}

/** A number that explains itself: one tap opens the reason and the study. */
export function Why({ children, question, answer, topics }: Props) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="why" aria-label={question} onClick={() => setOpen(true)}>
        {children}
        <span className="mark" aria-hidden="true">
          ?
        </span>
      </button>
      {open && (
        <Sheet title={question} onClose={() => setOpen(false)}>
          {answer && <p>{answer}</p>}
          <Studies topics={topics} />
        </Sheet>
      )}
    </>
  )
}

export function Studies({ topics }: { topics: string[] }) {
  const sources = useStore().catalog?.sources
  return (
    <ul className="studies">
      {topics.map((topic) => {
        const study = sources?.[topic]
        return (
          study && (
            <li key={topic}>
              {study.text}{' '}
              <a href={study.url} target="_blank" rel="noreferrer">
                {study.source}
              </a>
            </li>
          )
        )
      })}
    </ul>
  )
}
