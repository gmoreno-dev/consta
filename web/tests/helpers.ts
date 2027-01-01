import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'

export const PASSWORD = 'uma-senha-boa'
export const newEmail = () => `teste-${crypto.randomUUID()}@consta.app`
export const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name })

type Choices = { level?: string; days?: string; place?: string; pain?: string; health?: string }

/** Answers everything the short way. Returns how many taps it took. */
export async function answer(page: Page, { level = 'Treino direto', days = '4 vezes', place = 'Academia completa', pain, health }: Choices = {}) {
  let taps = 0
  const tap = async (name: string | RegExp) => {
    await button(page, name).click()
    taps++
  }
  if (!page.url().includes('/app')) await page.goto('/app')
  await tap('Ganhar músculo')
  await tap('Tudo por igual')
  await tap(level)
  await tap(days)
  await tap(place)
  await tap('Homem')
  await page.getByLabel('Idade').fill('25')
  await page.getByLabel('Peso, em kg').fill('70')
  taps += 2
  await tap('Continuar')
  if (pain) await tap(pain)
  await tap(pain ? 'Continuar' : 'Nada dói')
  if (health) await page.getByLabel(health).check()
  await tap(health ? 'Continuar' : 'Nenhum desses')
  await page.getByRole('heading', { name: 'Sua ficha tá pronta.' }).waitFor()
  return taps
}

export async function saveAccount(page: Page, email = newEmail()) {
  await page.goto('/cadastro')
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(PASSWORD)
  await button(page, 'Salvar').click()
  await page.waitForURL('**/app')
  await page.getByRole('navigation', { name: 'App' }).waitFor()
  return email
}

/** The eight questions about food, for who is already logged in. Ends in the week. */
export async function makeFood(page: Page, { avoid = [], likes = [] }: { avoid?: string[]; likes?: string[] } = {}) {
  const tap = (name: string | RegExp) => page.getByRole('button', { name, exact: true }).click()
  await page.goto('/app#comida-1')
  await page.getByLabel('Altura').fill('176')
  await tap('Continuar')
  await button(page, 'Sentado a maior parte').click()
  await button(page, 'Subir no ritmo certo').click()
  await tap('Nenhum desses')
  for (const name of avoid) await tap(name)
  await tap(avoid.length ? 'Continuar' : 'Posso comer de tudo')
  for (const name of likes) await tap(name)
  await tap(likes.length ? /^Só essas/ : 'Como de tudo')
  await button(page, '4 vezes').click()
  await button(page, 'Enjoo, quero variar').click()
  await page.getByRole('heading', { name: 'Sua comida', exact: true }).waitFor()
  await expect(async () => expect((await saved(page)).menu).toBeTruthy()).toPass()
}

/** The server of the tests has none of its optional parts on. */
export const withParts = (page: Page, parts: { google?: boolean; mail?: boolean }) =>
  page.route('**/api/health', (route) => route.fulfill({ json: { ok: true, google: false, mail: false, ...parts } }))

export async function logIn(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
}

export const openTab = (page: Page, name: string) => page.getByRole('navigation', { name: 'App' }).getByRole('link', { name, exact: true }).click()

export async function deleteAccount(page: Page) {
  await page.goto('/app#ajustes')
  await page.getByText('Apagar minha conta').click()
  await page.getByLabel('Sua senha').fill(PASSWORD)
  await button(page, 'Apagar tudo').click()
  await page.waitForURL('/')
}

/** Straight to the API, with the login of the page. */
export const server = (page: Page, method: string, path: string, body?: object) =>
  page.evaluate(
    async ({ method, path, body }) => {
      const answer = await fetch(`/api${path}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) })
      if (!answer.ok) throw new Error(`${method} ${path}: ${answer.status} ${await answer.text()}`)
      return answer.status === 204 ? undefined : answer.json()
    },
    { method, path, body },
  )

/** What the server knows. */
export const saved = (page: Page) => server(page, 'GET', '/me')

/** Contrast, names and roles, and no sideways scroll, on a small phone too. */
export async function checkScreen(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' }) // half-faded text has no contrast
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  const size = page.viewportSize()!
  for (const width of [320, size.width]) {
    await page.setViewportSize({ width, height: size.height })
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}px wide`).toBeLessThanOrEqual(width)
  }
}
