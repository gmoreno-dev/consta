import { useEffect, useState, type FormEvent } from 'react'
import { api, ApiError, mayBeLoggedIn, rememberLogin, type Account } from '../api'
import { AuthPage } from '../parts/AuthPage'
import { emailError, Field, focusFirst, goodEmail, useValues, type Values } from '../parts/fields'

const check = (values: Values) => ({
  email: emailError(values.email),
  password: values.password ? undefined : 'Escreve sua senha.',
})

export default function Login() {
  const { form, values, read } = useValues()
  const [tried, setTried] = useState(false)
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState('')
  const [refused, setRefused] = useState(0)
  const [done, setDone] = useState(false)

  useEffect(() => {
    if (!mayBeLoggedIn()) return
    api('GET', '/me')
      .then(() => location.replace('/conta'))
      .catch((error: ApiError) => error.status === 401 && rememberLogin(false))
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    const now = read()
    setTried(true)
    if (sending) return
    if (focusFirst(form.current!, check(now))) return setRefused(refused + 1)
    setSending(true)
    setProblem('')
    try {
      await api<Account>('POST', '/sessions', { email: now.email, password: now.password })
      rememberLogin(true)
      setDone(true)
      setTimeout(() => location.assign('/conta'), 450) // long enough to see the bar go up
    } catch (error) {
      setProblem((error as ApiError).message)
      setSending(false)
      setRefused(refused + 1)
    }
  }

  const errors: Partial<ReturnType<typeof check>> = tried ? check(values) : {}
  const plates = [
    { label: 'E-mail', on: goodEmail(values.email) },
    { label: 'Senha', on: !!values.password },
  ]

  return (
    <AuthPage plates={plates} refused={refused} done={done} phrase="Quem volta, consta.">
      <h1>Entre na sua conta</h1>
      <p className="lead">Bora ver o que consta pra hoje.</p>
      <form ref={form} method="post" noValidate onInput={read} onSubmit={submit}>
        <Field name="email" label="E-mail" type="email" autoComplete="email" maxLength={254} error={errors.email} good={plates[0]!.on} />
        <Field
          name="password"
          label="Senha"
          type="password"
          autoComplete="current-password"
          maxLength={128}
          error={errors.password}
          good={plates[1]!.on}
        />
        <div role="alert">{problem && <p className="problem">{problem}</p>}</div>
        <button type="submit" className="button" aria-disabled={sending}>
          {sending ? 'Entrando...' : 'Entrar'}
        </button>
      </form>
      <p className="other">
        Ainda não tem conta? <a href="/cadastro">Criar conta</a>
      </p>
    </AuthPage>
  )
}
