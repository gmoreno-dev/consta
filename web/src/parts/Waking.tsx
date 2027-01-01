import { useSlow } from '../api'

/** Whoever finds the server sleeping deserves to know why it takes so long. */
export function Waking() {
  const slow = useSlow()
  return (
    <p role="status" className="waking">
      {slow && 'Tá demorando mais que o normal. Se o servidor tava dormindo, ele acorda em até um minuto.'}
    </p>
  )
}
