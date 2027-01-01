import { Logo } from './Logo'
import { Plate } from './Plate'

/** When the page breaks. What was written down is in the phone, so the first thing to try loses nothing. */
export function Oops() {
  return (
    <main className="wrap lost">
      <Logo height={34} />
      <h1>A barra caiu aqui do nosso lado.</h1>
      <p role="alert">O que você anotou continua guardado. Abre de novo que costuma resolver.</p>
      <button type="button" className="button" onClick={() => location.reload()}>
        Abrir de novo <Plate />
      </button>
      <details>
        <summary>Continua assim?</summary>
        <p>Dá pra limpar só esse aparelho e entrar de novo. O que já foi salvo na sua conta volta. O que você anotou sem internet se perde.</p>
        <button
          type="button"
          className="outlined"
          onClick={() => {
            try {
              localStorage.clear()
            } catch {}
            location.assign('/entrar')
          }}
        >
          Limpar e entrar de novo
        </button>
      </details>
    </main>
  )
}
