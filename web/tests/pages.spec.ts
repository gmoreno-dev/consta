import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './test'

const PAGES = ['/', '/entrar', '/cadastro', '/senha', '/termos', '/app', '/404']
const SLOW = { timeout: 20_000 } // the 3D takes long to appear without a graphics card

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
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    expect(page.url()).not.toContain('senha-boa')
  })
})

test('the sample explains each number without moving the page', async ({ page }) => {
  await page.goto('/')
  const note = page.locator('.note')
  await page.evaluate(() => document.fonts.ready)
  const heightOf = () => note.evaluate((element: HTMLElement) => element.offsetHeight) // before any transform
  const height = await heightOf()
  for (const [name, question] of [
    ['Crucifixo com halteres', 'Por que peito de novo no treino D?'],
    ['Tríceps na polia acima da cabeça', 'Por que acima da cabeça?'],
    ['Tríceps na polia 3 séries', 'Por que só 3 séries?'],
    ['Proteína', 'Por que 112 g?'],
    ['Água', 'Por que 2,5 litros?'],
    ['Supino reto', 'Por que 4 séries?'],
  ] as const) {
    const row = page.getByRole('button', { name })
    await row.click()
    await expect(row).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('heading', { name: question })).toBeVisible()
    await expect(note.getByRole('heading')).toHaveCount(1) // the other notes stay out of the way of screen readers
    expect(await heightOf()).toBe(height)
  }
})

test('the sample is what the app really gives', async ({ page, request }) => {
  type Row = { name: string; min_reps: number; max_reps: number }
  const answers = { goal: 'muscle', level: 'trained', days: 5, place: 'gym', age: 25, weight_kg: 70, health_alert: false }
  const [first] = (await (await request.post('/api/plans/preview', { data: { answers } })).json()).days
  const byId = new Map<number, Row>((await (await request.get('/api/catalog')).json()).exercises.map((e: Row & { id: number }) => [e.id, e]))
  const real = first.exercises.map(({ exercise_id, sets }: { exercise_id: number; sets: number }) => {
    const { name, min_reps, max_reps } = byId.get(exercise_id)!
    return `${name}${sets} séries de ${min_reps} a ${max_reps}`
  })
  await page.goto('/')
  expect((await page.locator('.card-name').allTextContents()).slice(0, -2)).toEqual(real) // the last two are the protein and the water
})

test('a shared link shows a picture', async ({ page, request }) => {
  await page.goto('/')
  const picture = await page.locator('meta[property="og:image"]').getAttribute('content')
  expect((await request.get(picture!)).headers()['content-type']).toBe('image/jpeg')
})

/** Scrolls until this share of the chapter has gone past the top of the screen. */
async function scrollTo(page: Page, chapter: number, share: number) {
  await page.locator('[data-chapter]').nth(chapter).evaluate((element, share) => {
    const { top, height } = element.getBoundingClientRect()
    scrollBy({ top: top + height * share, behavior: 'instant' })
  }, share)
}

test.describe('with 3D', () => {
  test.use({ threeD: true })

  test('each plate turns around and shows its study', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('.story')).toHaveClass(/live/, SLOW)
    for (const [chapter, study] of [
      [1, 'Diretriz de treino de força do ACSM, 2026'],
      [4, 'Consenso da AASM e da SRS, 2015'],
    ] as const) {
      await scrollTo(page, chapter, 0.05)
      const section = page.locator('[data-chapter]').nth(chapter)
      await expect(section).toHaveClass(/here/, SLOW)
      await expect(section).not.toHaveClass(/turned/)
      await scrollTo(page, chapter, 0.35)
      await expect(section).toHaveClass(/here turned/, SLOW)
      await expect(section.getByRole('link', { name: study })).toBeInViewport()
    }
  })

  test('the plates of the form', async ({ page }) => {
    await page.goto('/entrar')
    await expect(page.locator('aside')).toHaveClass('live', SLOW)
    await page.getByLabel('E-mail').fill('teste@consta.app')
    await expect(page.locator('aside')).toHaveAttribute('data-plates', '1')
  })
})

test('a device without 3D gets a picture instead', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.stage img')).toBeVisible()
  await page.goto('/entrar')
  await page.getByLabel('E-mail').fill('teste@consta.app')
  await expect(page.locator('aside .plate.on')).toHaveCount(1)
})

test('the phone goes through the day', async ({ page }) => {
  await page.goto('/')
  const items = page.locator('.day li')
  for (const [i, time] of ['10:00', '12:00', '18:00', '22:00'].entries()) {
    await items.nth(i).evaluate((item) => {
      const line = innerHeight * (innerWidth < 900 ? 0.72 : 0.5)
      const { top, height } = item.getBoundingClientRect()
      scrollBy({ top: top + height / 2 - line, behavior: 'instant' })
    })
    await expect(items.nth(i)).toHaveClass('now')
    await expect(page.locator('.clock span:not([class])')).toHaveText(time)
    await expect(page.locator('.notice.arrived')).toHaveCount(i + 1)
  }
})

test.describe('for people who asked for less movement', () => {
  test.use({ threeD: true, contextOptions: { reducedMotion: 'reduce' } })

  test('nothing slides, and everything still works', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('.story')).toHaveClass(/live/, SLOW)
    await scrollTo(page, 2, 0.35)
    await expect(page.locator('[data-chapter]').nth(2)).toHaveClass(/here turned/)
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
  })
})

test('the barbell is loaded right', async ({ page }) => {
  await page.goto('/')
  const side = page.locator('.summary')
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
