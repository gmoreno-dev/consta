import { useEffect, useRef, type ReactNode } from 'react'

type ChoiceProps = { on?: boolean; onClick: () => void; children: ReactNode; className?: string }

/** A button that stays chosen. */
export function Choice({ on = false, onClick, children, className = '' }: ChoiceProps) {
  return (
    <button type="button" className={`choice ${className}`} aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  )
}

/** Comes up from the bottom, over the screen. Esc, the back of it or the button close it. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current!.showModal(), [])
  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-label={title}
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
    >
      <div>
        <h2>{title}</h2>
        {children}
        <button type="button" className="quiet" onClick={() => dialog.current!.close()}>
          Fechar
        </button>
      </div>
    </dialog>
  )
}

/** An answer that can change: what it is, and a tap to change it. */
export function Line({ name, value, action = 'Mudar', onClick }: { name: string; value: string; action?: string; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick}>
        <span>
          <small>{name}</small>
          <b>{value}</b>
        </span>
        <i>{action}</i>
      </button>
    </li>
  )
}

export type Notice = { text: string; undo?: () => void; more?: { label: string; run: () => void } }

export function Toast({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onClose, notice.undo ? 12_000 : 6_000)
    return () => clearTimeout(timer)
  }, [notice])
  return (
    <div className="toast">
      <div>
        <span>{notice.text}</span>
        {notice.undo && (
          <button
            type="button"
            onClick={() => {
              notice.undo!()
              onClose()
            }}
          >
            Desfazer
          </button>
        )}
      </div>
      {notice.more && (
        <button type="button" className="button" onClick={notice.more.run}>
          {notice.more.label}
        </button>
      )}
    </div>
  )
}
