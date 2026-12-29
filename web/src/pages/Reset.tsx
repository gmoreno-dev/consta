import { useEffect, useState, type FormEvent } from 'react'
import { api, ApiError, rememberLogin } from '../api'
import { AuthPage } from '../parts/AuthPage'
import { emailError, Field, focusFirst, goodEmail, useValues, type Values } from '../parts/fields'

/** Asks for the e-mail or, coming from the link in it, for the new password. */
export default function Reset() {
  const { form, values, read } = useValues()
  const [token, setToken] = useState('')
  const [tried, setTried] = useState(false)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [problem, setProblem] = useState('')
  const [refused, setRefused] = useState(0)
  const [done, setDone] = useState(false)

  useEffect(() => {
    setToken(location.hash.slice(1))
    history.replaceState(null, '', '/senha') // out of the address, so it does not get shared by accident
  }, [])

  const check = (now: Values): Record<string, string | undefined> =>
    token
      ? { password: (now.password ?? '').length >= 8 ? undefined : 'A senha precisa de pelo menos 8 caracteres.' }
      : { email: emailError(now.email) }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const now = read()
    setTried(true)
    if (sending) return
    if (focusFirst(form.current!, check(now))) return setRefused(refused + 1)
    setSending(true)
    setProblem('')
    try {
      if (token) {
        await api('PUT', '/password-resets', { token, password: now.password })
        rememberLogin(true)
        setDone(true)
        setTimeout(() => location.assign('/app'), 450)
      } else {
        await api('POST', '/password-resets', { email: now.email })
        setSent(true)
      }
    } catch (error) {
      setProblem((error as ApiError).message)
      setRefused(refused + 1)
      if ((error as ApiError).status === 410) setToken('') // the link is over: ask for another
      setSending(false)
    }
  }

  const errors = tried ? check(values) : {}
  const plates = token
    ? [{ label: 'Senha', on: (values.password ?? '').length >= 8 }]
    : [{ label: 'E-mail', on: goodEmail(values.email) }]

  return (
    <AuthPage plates={plates} refused={refused} done={done} phrase="Acontece com todo mundo.">
      <h1>{token ? 'Escolhe uma senha nova' : 'Esqueceu a senha?'}</h1>
      {sent ? (
        <p className="lead" role="status">
          Se existe uma conta com esse e-mail, o link chega em um minuto. Olha no spam também. Ele vale por uma hora.
        </p>
      ) : (
        <>
          <p className="lead">{token ? 'Quem estava dentro com a antiga vai precisar entrar de novo.' : 'A gente manda um link pro seu e-mail.'}</p>
          <form ref={form} method="post" noValidate onInput={read} onSubmit={submit}>
            {token ? (
              <Field
                key="password"
                name="password"
                label="Senha nova"
                type="password"
                autoComplete="new-password"
                maxLength={128}
                hint="Pelo menos 8 caracteres."
                error={errors.password}
                good={plates[0]!.on}
              />
            ) : (
              <Field key="email" name="email" label="E-mail" type="email" autoComplete="email" maxLength={254} error={errors.email} good={plates[0]!.on} />
            )}
            <div role="alert">{problem && <p className="problem">{problem}</p>}</div>
            <button type="submit" className="button" aria-disabled={sending}>
              {sending ? 'Só um instante...' : token ? 'Trocar a senha' : 'Mandar o link'}
            </button>
          </form>
        </>
      )}
      <p className="other">
        Lembrou? <a href="/entrar">Entrar</a>
      </p>
    </AuthPage>
  )
}
