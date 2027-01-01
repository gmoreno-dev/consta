import { useState, useSyncExternalStore } from 'react'
import { Sheet } from './parts'

type Offer = Event & { prompt: () => Promise<unknown>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
// Chrome says only once that the app can be installed, and early. The button that uses it comes later.
let offer: Offer | undefined
const listeners = new Set<() => void>()
function keep(next?: Offer) {
  offer = next
  for (const listen of listeners) listen()
}
if (typeof window !== 'undefined') {
  addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    keep(event as Offer)
  })
  addEventListener('appinstalled', () => keep())
}

export const isIphone = () => /iPhone|iPad/.test(navigator.userAgent)

/** `install` is empty when it is already installed, or when this browser cannot do it. */
export function useInstall() {
  const ready = useSyncExternalStore(
    (listen) => {
      listeners.add(listen)
      return () => listeners.delete(listen)
    },
    () => !!offer,
    () => false,
  )
  const [steps, setSteps] = useState(false)
  const installed = matchMedia('(display-mode: standalone)').matches
  async function prompt() {
    const now = offer!
    keep() // each offer works once
    await now.prompt()
  }
  return {
    install: installed ? undefined : ready ? () => void prompt() : isIphone() ? () => setSteps(true) : undefined,
    sheet: steps && (
      <Sheet title="A Consta na tela do iPhone" onClose={() => setSteps(false)}>
        <IphoneSteps last="Pronto. Ela abre pelo ícone novo, em tela cheia. Pode pedir pra você entrar de novo." />
      </Sheet>
    ),
  }
}

/** Apple has no button for this. */
export function IphoneSteps({ last }: { last: string }) {
  return (
    <ol className="steps-list">
      <li>Abre a Consta no Safari e toca em Compartilhar, o quadrado com a seta pra cima.</li>
      <li>Escolhe Adicionar à Tela de Início.</li>
      <li>{last}</li>
    </ol>
  )
}
