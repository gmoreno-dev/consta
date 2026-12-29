import { StrictMode, type ComponentType } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'

export function mount(Page: ComponentType) {
  const root = document.getElementById('root')!
  const page = (
    <StrictMode>
      <Page />
    </StrictMode>
  )
  // The built pages already come with their HTML. In development the root is empty.
  if (root.hasChildNodes()) hydrateRoot(root, page)
  else createRoot(root).render(page)
}
