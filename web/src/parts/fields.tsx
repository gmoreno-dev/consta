import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react'
import { api, mayBeLoggedIn, rememberLogin, useServer, type ApiError } from '../api'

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

/** What both pages do when they open: tell when Google did not work, and let in whoever is still logged in. */
export function useArrival(say: (problem: string) => void) {
  useEffect(() => {
    if (location.hash === '#google') {
      say('Não deu pra entrar com o Google agora. Tenta de novo, ou usa e-mail e senha.')
      history.replaceState(null, '', location.pathname)
    }
    if (!mayBeLoggedIn()) return
    api('GET', '/me')
      .then(() => location.replace('/app'))
      .catch((error: ApiError) => error.status === 401 && rememberLogin(false))
  }, [])
}

/**
 * A plain link: the whole trip to Google happens on the server, and nothing of theirs runs here.
 * `newcomer`: if it does not work out, the person comes back to the sign up, not to the login.
 */
export function GoogleButton({ newcomer = false }: { newcomer?: boolean }) {
  if (!useServer('google')) return null
  return (
    <>
      <a href={newcomer ? '/api/google?newcomer=true' : '/api/google'} className="button google">
        Continuar com o Google
      </a>
      <p className="or">ou com e-mail</p>
    </>
  )
}
