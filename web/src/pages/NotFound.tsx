import { BarEnd } from '../parts/BarEnd'
import { Logo } from '../parts/Logo'
import { Plate } from '../parts/Plate'

export default function NotFound() {
  return (
    <main className="wrap lost">
      <a href="/" aria-label="Consta, início">
        <Logo height={34} />
      </a>
      <BarEnd plates={0} className="on-dark" />
      <h1>Essa página não consta.</h1>
      <p>O endereço mudou ou veio com alguma letra trocada.</p>
      <a href="/" className="button">
        Ir pro início <Plate />
      </a>
      <p>
        Ou vai direto <a href="/app">pra sua ficha</a>.
      </p>
    </main>
  )
}
