import { test as base } from '@playwright/test'

export { expect } from '@playwright/test'

/** Fails any test where the page broke in the console: script errors, blocked files, HTML that React did not expect. */
export const test = base.extend<{ quiet: void; threeD: boolean }>({
  // Off unless the test is about it: machines without a graphics card draw it too slowly.
  threeD: [false, { option: true }],

  quiet: [
    async ({ page, threeD }, use) => {
      await page.addInitScript((threeD) => {
        const real = HTMLCanvasElement.prototype.getContext as (kind: string, options?: object) => RenderingContext | null
        HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, options?: object) {
          if (kind !== 'webgl2') return real.call(this, kind, options)
          return threeD ? real.call(this, kind, { ...options, failIfMajorPerformanceCaveat: false }) : null
        } as typeof HTMLCanvasElement.prototype.getContext
      }, threeD)
      const errors: string[] = []
      page.on('pageerror', (error) => {
        // The browser gives up on the fade between two pages when the second one leaves right away. Nothing breaks.
        if (!error.message.startsWith('Transition was aborted')) errors.push(error.message)
      })
      page.on('console', (message) => {
        const text = message.text()
        // A refused login is a normal answer, and the browser always logs it. And Safari complains about what only Chrome uses.
        const normal = text.startsWith('Failed to load resource') || text.includes('"interactive-widget" not recognized')
        if (message.type() === 'error' && !normal) errors.push(text)
      })
      await use()
      if (errors.length) throw new Error(`console:\n${errors.join('\n')}`)
    },
    { auto: true },
  ],
})
