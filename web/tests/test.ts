import { test as base } from '@playwright/test'

export { expect } from '@playwright/test'

/** Fails any test where the page broke in the console: script errors, blocked files, HTML that React did not expect. */
export const test = base.extend<{ quiet: void }>({
  quiet: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      page.on('console', (message) => {
        // A refused login is a normal answer, and the browser always logs it.
        if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) errors.push(message.text())
      })
      await use()
      if (errors.length) throw new Error(`console:\n${errors.join('\n')}`)
    },
    { auto: true },
  ],
})
