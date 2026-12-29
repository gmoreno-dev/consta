import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, ApiError, rememberLogin, type Account as Me } from '../api'
import { Field } from '../parts/fields'
import { Logo } from '../parts/Logo'

function leave(to: string) {
  rememberLogin(false)
  location.replace(to)
}

export default function Account() {
  const [me, setMe] = useState<Me>()
  const [problem, setProblem] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [busy, setBusy] = useState(false)
  const password = useRef<HTMLFormElement>(null)

  useEffect(() => {
    api<Me>('GET', '/me')
      .then(setMe)
      .catch((error: ApiError) => (error.status === 401 ? leave('/entrar') : setProblem(error.message)))
  }, [])

  async function logOut() {
    try {
      await api('DELETE', '/sessions')
      leave('/')
    } catch (error) {
      setProblem((error as ApiError).message)
    }
  }

  async function deleteAccount(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const typed = String(new FormData(password.current!).get('password'))
    if (!typed) return setDeleteError('Escreve sua senha pra confirmar.')
    setBusy(true)
    setDeleteError('')
    try {
      await api('POST', '/me/delete', { password: typed })
      leave('/')
    } catch (error) {
      setDeleteError((error as ApiError).message)
      setBusy(false)
    }
  }

  return (
    <div className="wrap account">
      <header>
        <a href="/" aria-label="Consta, início">
          <Logo height={34} />
        </a>
        {me && (
          <button type="button" className="outlined" onClick={logOut}>
            Sair
          </button>
        )}
      </header>
      <main>
        <div role="alert">{problem && <p className="problem">{problem}</p>}</div>
        {!me && !problem && <p role="status">Abrindo sua conta...</p>}
        {me && (
          <>
            <h1>Oi, {me.name}.</h1>
            <p className="lead">Sua conta tá pronta. As perguntas que montam sua ficha chegam na próxima parte da Consta.</p>
            <section>
              <h2>Seus dados</h2>
              <p>Sua conta usa o e-mail {me.email}.</p>
              <a href="/api/me/export" download="consta-meus-dados.json">
                Baixar tudo que a Consta sabe de mim
              </a>
            </section>
            <details>
              <summary>Apagar minha conta</summary>
              <p>Apaga na hora sua conta, suas fichas e seus treinos. Não dá pra desfazer.</p>
              <form ref={password} method="post" noValidate onSubmit={deleteAccount}>
                <Field name="password" label="Sua senha" type="password" autoComplete="current-password" maxLength={128} error={deleteError || undefined} />
                <button type="submit" className="danger" aria-disabled={busy}>
                  {busy ? 'Apagando...' : 'Apagar tudo'}
                </button>
              </form>
            </details>
          </>
        )}
      </main>
    </div>
  )
}
