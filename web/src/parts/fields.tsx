import { useEffect, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react'

export type Values = Record<string, string>

/**
 * The browser owns the values, not React: a password manager can fill the form before React is ready,
 * and what is on the screen must be what gets sent.
 */
export function useValues() {
  const form = useRef<HTMLFormElement>(null)
  const [values, setValues] = useState<Values>({})
  const read = () => {
    const now = Object.fromEntries(new FormData(form.current!)) as Values
    setValues(now)
    return now
  }
  useEffect(() => void read(), [])
  return { form, values, read }
}

export const goodEmail = (email = '') => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())
export const emailError = (email = '') =>
  goodEmail(email) ? undefined : email ? 'Confere o e-mail: falta algo, tipo o @ ou o .com.' : 'Escreve seu e-mail.'

/** Puts the cursor on the first field with an error. */
export function focusFirst(form: HTMLFormElement, errors: Record<string, string | undefined>) {
  const name = Object.keys(errors).find((key) => errors[key])
  if (name) (form.elements.namedItem(name) as HTMLElement).focus()
  return name !== undefined
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { name: string; label: string; error?: string; hint?: string; good?: boolean }

export function Field({ name, label, error, hint, good, type = 'text', ...input }: FieldProps) {
  const [shown, setShown] = useState(false)
  const password = type === 'password'
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <div className="field-box">
        <input
          {...input}
          id={name}
          name={name}
          type={shown ? 'text' : type}
          className={good ? 'good' : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${name}-help` : undefined}
        />
        {password && (
          <button type="button" aria-label={shown ? 'Esconder a senha' : 'Mostrar a senha'} onClick={() => setShown(!shown)}>
            {shown ? 'Esconder' : 'Mostrar'}
          </button>
        )}
      </div>
      {(error || hint) && (
        <p id={`${name}-help`} className={error ? 'error' : 'hint'}>
          {error ?? hint}
        </p>
      )}
    </div>
  )
}

export function Check({ name, error, children }: { name: string; error?: string; children: ReactNode }) {
  return (
    <div className="check">
      <label>
        <input
          type="checkbox"
          name={name}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${name}-help` : undefined}
        />
        <span>{children}</span>
      </label>
      {error && (
        <p id={`${name}-help`} className="error">
          {error}
        </p>
      )}
    </div>
  )
}
