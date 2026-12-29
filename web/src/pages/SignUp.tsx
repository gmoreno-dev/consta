import { useEffect, useState, type FormEvent } from 'react'
import { api, ApiError, mayBeLoggedIn, rememberLogin } from '../api'
import { AuthPage } from '../parts/AuthPage'
import { emailError, Field, focusFirst, goodEmail, GoogleButton, useValues, type Values } from '../parts/fields'

const check = (values: Values) => ({
  email: emailError(values.email),
  password: (values.password ?? '').length >= 8 ? undefined : 'A senha precisa de pelo menos 8 caracteres.',
})

/** Comes after the plan: this only gives it a place to live. */
export default function SignUp() {
  const { form, values, read } = useValues()
  const [tried, setTried] = useState(false)
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState('')
  const [refused, setRefused] = useState(0)
  const [done, setDone] = useState(false)

  useEffect(() => {
    if (mayBeLoggedIn()) location.replace('/app')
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
      await api('POST', '/users', { email: now.email, password: now.password })
      rememberLogin(true)
      setDone(true)
      setTimeout(() => location.assign('/app'), 450) // long enough to see the bar go up
    } catch (error) {
      setProblem((error as ApiError).message)
      setSending(false)
      setRefused(refused + 1)
    }
  }

  const missing = check(values)
  const errors: Partial<typeof missing> = tried ? missing : {}
  const plates = [
    { label: 'E-mail', on: goodEmail(values.email) },
    { label: 'Senha', on: !missing.password },
  ]

  return (
    <AuthPage plates={plates} refused={refused} done={done} phrase="Todo mundo começa com a barra vazia.">
      <h1>Onde a gente guarda sua ficha?</h1>
      <p className="lead">Aí ela abre em qualquer celular ou PC.</p>
      <GoogleButton />
      <form ref={form} method="post" noValidate onInput={read} onSubmit={submit}>
        <Field name="email" label="E-mail" type="email" autoComplete="email" maxLength={254} error={errors.email} good={plates[0]!.on} />
        <Field
          name="password"
          label="Senha"
          type="password"
          autoComplete="new-password"
          maxLength={128}
          hint="Pelo menos 8 caracteres."
          error={errors.password}
          good={plates[1]!.on}
        />
        <div role="alert">{problem && <p className="problem">{problem}</p>}</div>
        <button type="submit" className="button" aria-disabled={sending}>
          {sending ? 'Salvando...' : 'Salvar'}
        </button>
      </form>
      <p className="other">
        Ao salvar, você aceita os <a href="/termos">termos de uso</a> e autoriza guardar o que respondeu sobre dor e saúde, só pra montar sua ficha.
      </p>
      <p className="other">
        Já tem conta? <a href="/entrar">Entrar</a>
      </p>
    </AuthPage>
  )
}
