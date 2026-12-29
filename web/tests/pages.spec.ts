import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './test'

const PAGES = ['/', '/entrar', '/cadastro', '/termos']

for (const path of PAGES) {
  test(`${path} is accessible, fits the screen and stays home`, async ({ page, baseURL }) => {
    const elsewhere: string[] = []
    page.on('request', (request) => request.url().startsWith(baseURL!) || elsewhere.push(request.url()))
    const answer = await page.goto(path, { waitUntil: 'networkidle' })

    expect(answer!.headers()['content-security-policy']).toContain("default-src 'none'")
    expect(elsewhere).toEqual([]) // no font, script or tracker from anyone else
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}px wide`).toBeLessThanOrEqual(width)
    }
  })

  test(`${path} has no broken link`, async ({ page, request }) => {
    await page.goto(path)
    const links = await page.locator('a').evaluateAll((all) => all.map((a) => a.getAttribute('href')!))
    for (const link of new Set(links.filter((href) => !href.startsWith('https://')))) {
      if (link.startsWith('#')) await expect(page.locator(link)).toHaveCount(1)
      else expect((await request.get(link)).status(), link).toBe(200)
    }
  })
}

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('the landing page can still be read', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Cada série da sua ficha')
    await page.getByText('A IA pode inventar alguma coisa?').click()
    await expect(page.getByText('Ela só escolhe dentro de uma lista')).toBeVisible()
  })

  test('the password never ends up in the address', async ({ page }) => {
    await page.goto('/entrar')
    await page.getByLabel('Senha', { exact: true }).fill('senha-boa-123')
    await page.getByRole('button', { name: 'Entrar' }).click()
    expect(page.url()).not.toContain('senha-boa')
  })
})

test('the sample explains each number without moving the page', async ({ page }) => {
  await page.goto('/')
  const note = page.locator('.note')
  await page.evaluate(() => document.fonts.ready)
  const height = (await note.boundingBox())!.height
  for (const [name, question] of [
    ['Crucifixo na polia', 'Por que peito de novo na quinta?'],
    ['Proteína', 'Por que 112 g?'],
    ['Água', 'Por que 2,5 litros?'],
    ['Supino reto', 'Por que 3 séries?'],
  ] as const) {
    const row = page.getByRole('button', { name })
    await row.click()
    await expect(row).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('heading', { name: question })).toBeVisible()
    await expect(note.getByRole('heading')).toHaveCount(1) // the other notes stay out of the way of screen readers
    expect((await note.boundingBox())!.height).toBe(height)
  }
})

test('the barbell is loaded right', async ({ page }) => {
  await page.goto('/')
  const side = page.locator('.loader-bar p')
  const slider = page.getByRole('slider')
  await expect(side).toHaveText('De cada lado: 25, 5, 2,5 e 1,25 kg.')
  await page.getByRole('button', { name: 'Pôr 2,5 kg' }).click()
  await expect(side).toHaveText('De cada lado: 25 e 10 kg.')
  await slider.fill('20')
  await page.getByRole('button', { name: 'Tirar 2,5 kg' }).click()
  await expect(side).toHaveText('Só a barra, sem anilha.')
  for (let load = 22.5; load <= 200; load += 2.5) {
    await slider.fill(String(load))
    const plates = (await side.textContent())!.match(/\d+(,\d+)?/g)!.map((kg) => Number(kg.replace(',', '.')))
    expect(20 + 2 * plates.reduce((sum, kg) => sum + kg, 0)).toBe(load)
  }
})
