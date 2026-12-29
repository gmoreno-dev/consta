import type { Page } from '@playwright/test'

export const PASSWORD = 'uma-senha-boa'
export const newEmail = () => `teste-${crypto.randomUUID()}@consta.app`
export const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name })

type Choices = { days?: string; place?: string; pain?: string; health?: string }

/** Answers everything the short way. Returns how many taps it took. */
export async function answer(page: Page, { days = '4 vezes', place = 'Academia completa', pain, health }: Choices = {}) {
  let taps = 0
  const tap = async (name: string | RegExp) => {
    await button(page, name).click()
    taps++
  }
  if (!page.url().includes('/app')) await page.goto('/app')
  await tap('Ganhar músculo')
  await tap('Tudo por igual')
  await tap('Treino direto')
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

/** What the server knows, read with the same login. */
export const saved = (page: Page) => page.evaluate(() => fetch('/api/me').then((answer) => answer.json()))
