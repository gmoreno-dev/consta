import { Component, StrictMode, type ComponentType, type ReactNode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { server } from './api'
import { Oops } from './parts/Oops'

/** Something of ours broke. Without this the page would just go blank. */
class Safe extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() {
    return { broken: true }
  }
  render() {
    return this.state.broken ? <Oops /> : this.props.children
  }
}

export function mount(Page: ComponentType) {
  void server() // the free server sleeps without visits: this wakes it up while the person is still reading
  const root = document.getElementById('root')!
  const page = (
    <StrictMode>
      <Safe>
        <Page />
      </Safe>
    </StrictMode>
  )
  // The built pages already come with their HTML. In development the root is empty.
  if (root.hasChildNodes()) hydrateRoot(root, page)
  else createRoot(root).render(page)
}
