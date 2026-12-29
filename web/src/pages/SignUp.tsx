import { useState, type FormEvent } from 'react'
import { api, ApiError, rememberLogin, type Account } from '../api'
import { AuthPage } from '../parts/AuthPage'
import { Check, emailError, Field, focusFirst, goodEmail, useValues, type Values } from '../parts/fields'

const check = (values: Values) => ({
  name: values.name?.trim() ? undefined : 'Escreve seu nome ou apelido.',
  email: emailError(values.email),
  password: (values.password ?? '').length >= 8 ? undefined : 'A senha precisa de pelo menos 8 caracteres.',
  terms: values.terms ? undefined : 'Precisa marcar pra criar a conta.',
  health: values.health ? undefined : 'Sem essa autorização não dá pra montar a ficha.',
})

export default function SignUp() {
  const { form, values, read } = useValues()
  const [tried, setTried] = useState(false)
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState('')
  const [refused, setRefused] = useState(0)
  const [done, setDone] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const now = read()
    setTried(true)
    if (sending) return
    if (focusFirst(form.current!, check(now))) return setRefused(refused + 1)
    setSending(true)
    setProblem('')
    try {
      await api<Account>('POST', '/users', {
        name: now.name,
        email: now.email,
        password: now.password,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        consent: true, // both boxes are checked, or it would not get here
      })
      rememberLogin(true)
      setDone(true)
      setTimeout(() => location.assign('/conta'), 450) // long enough to see the bar go up
    } catch (error) {
      setProblem((error as ApiError).message)
      setSending(false)
      setRefused(refused + 1)
    }
  }

  const missing = check(values)
  const errors: Partial<typeof missing> = tried ? missing : {}
  const plates = [
    { label: 'Nome', on: !missing.name },
    { label: 'E-mail', on: goodEmail(values.email) },
    { label: 'Senha', on: !missing.password },
    { label: 'Aceites', on: !missing.terms && !missing.health },
  ]

  return (
    <AuthPage plates={plates} refused={refused} done={done} phrase="Todo mundo começa com a barra vazia.">
      <h1>Crie sua conta</h1>
      <p className="lead">Depois vêm sete perguntas e a sua ficha sai.</p>
      <form ref={form} method="post" noValidate onInput={read} onSubmit={submit}>
        <Field name="name" label="Como te chamam" autoComplete="given-name" maxLength={80} error={errors.name} good={plates[0]!.on} />
        <Field name="email" label="E-mail" type="email" autoComplete="email" maxLength={254} error={errors.email} good={plates[1]!.on} />
        <Field
          name="password"
          label="Senha"
          type="password"
          autoComplete="new-password"
          maxLength={128}
          hint="Pelo menos 8 caracteres."
          error={errors.password}
          good={plates[2]!.on}
        />
        <Check name="terms" error={errors.terms}>
          Tenho 18 anos ou mais e aceito os <a href="/termos">termos de uso</a>.
        </Check>
        <Check name="health" error={errors.health}>
          Autorizo usar meus dados de treino e saúde só pra montar minha ficha.
        </Check>
        <div role="alert">{problem && <p className="problem">{problem}</p>}</div>
        <button type="submit" className="button" aria-disabled={sending}>
          {sending ? 'Criando sua conta...' : 'Criar conta'}
        </button>
      </form>
      <p className="other">
        Já tem conta? <a href="/entrar">Entrar</a>
      </p>
    </AuthPage>
  )
}
